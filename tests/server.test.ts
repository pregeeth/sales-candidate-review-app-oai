import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { PDFDocument } from 'pdf-lib'
import { createApp, initializeAdmin } from '../server/app.ts'
import { questions, writtenPrompts, rubricVersion } from '../shared/rubric.ts'
import type { ApplicationInput, Detail, Summary } from '../shared/types.ts'

const username = 'test-reviewer'
const password = randomBytes(24).toString('hex')
const application: ApplicationInput = {
  name: 'Sample Applicant',
  email: 'sample@example.com',
  phone: '',
  consent: true,
  answers: Object.fromEntries(
    questions.map((q) => [q.id, q.options.findIndex((opt) => opt.points === q.weight)]),
  ),
  written: Object.fromEntries(writtenPrompts.map((q) => [q.id, 'Fictional work sample'])),
}

function dbFixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'storybridge-api-'))
  const dbPath = join(dir, 'test.sqlite')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dbPath
}

async function serverFixture(t: TestContext, dbPath: string, demo?: { username: string; password: string }) {
  const app = createApp({ dbPath, demo })
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  async function close() {
    if (!server.listening) return
    await new Promise<void>((resolve) => server.close(() => resolve()))
    app.closeDb()
  }
  t.after(close)
  const api = (path: string, cookie = '') => fetch(origin + '/api/' + path, { headers: { cookie } })
  const post = (path: string, body: unknown, cookie = '', from = origin) =>
    fetch(origin + '/api/' + path, {
      method: 'POST',
      headers: { cookie, origin: from, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  const submit = (data: unknown, pdf?: Blob) => {
    const form = new FormData()
    form.set('data', JSON.stringify(data))
    if (pdf) form.set('resume', pdf, 'resume.pdf')
    return fetch(origin + '/api/applications', { method: 'POST', headers: { origin }, body: form })
  }
  const login = async () => {
    const response = await post('login', { username, password })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { username })
    const setCookie = response.headers.get('set-cookie') || ''
    assert.match(setCookie, /HttpOnly/)
    assert.match(setCookie, /SameSite=Strict/)
    return setCookie.split(';')[0]
  }
  return { api, post, submit, login, close }
}

async function resume(script = false) {
  const document = await PDFDocument.create()
  document.addPage().drawText('Sample resume')
  if (script) document.addJavaScript('test', '/* inert fixture */')
  return new Blob([Uint8Array.from(await document.save())], { type: 'application/pdf' })
}

test('only a reference is public, with private scoring, PDFs, decisions and append-only review history', async (t) => {
  const dbPath = dbFixture(t)
  await initializeAdmin(dbPath, username, password)
  const { api, post, login, submit } = await serverFixture(t, dbPath)
  assert.equal(statSync(dbPath).mode & 0o777, 0o600)
  assert.deepEqual(await (await api('session')).json(), { username: null, demo: null })
  const questionnaire = await (await api('questions')).json()
  assert.equal(questionnaire.rubricVersion, rubricVersion)
  assert.deepEqual(Object.keys(questionnaire.questions[0].options[0]), ['label'])
  assert.equal(questionnaire.questions[0].verify, undefined)
  assert.equal(questionnaire.questions[0].weight, undefined)
  assert.equal((await api('rubric')).status, 401)
  const file = await resume()
  const accepted = await submit(
    { ...application, score: 0, tier: 'N', reviews: [{}], decision: 'Interview' },
    file,
  )
  assert.equal(accepted.status, 201)
  const receipt = await accepted.json()
  assert.deepEqual(Object.keys(receipt), ['reference'])
  const cookie = await login()
  assert.equal((await (await api('rubric', cookie)).json()).rubricVersion, rubricVersion)
  const list = await (await api('applications', cookie)).json()
  assert.equal(list.applications.length, 1)
  const summary = list.applications[0]
  assert.equal(summary.reference, receipt.reference)
  assert.equal(summary.decision, 'Pending')
  assert.equal(summary.tier, 'A')
  assert.equal(summary.score, 100)
  assert.equal(summary.revision, 0)
  assert.equal(summary.written, undefined)
  const path = 'applications/' + summary.id
  for (const endpoint of ['applications', path, path + '/resume']) {
    assert.equal((await api(endpoint)).status, 401)
  }
  const response = await api(path, cookie)
  assert.match(response.headers.get('cache-control') || '', /no-store/)
  const detail: Detail = await response.json()
  assert.deepEqual(detail.written, application.written)
  assert.deepEqual(detail.questionnaire, { questions, writtenPrompts })
  assert.equal(detail.rubricVersion, rubricVersion)
  assert.deepEqual(detail.reviews, [])
  const pdf = await api(path + '/resume', cookie)
  assert.equal(pdf.headers.get('content-type'), 'application/pdf')
  assert.match(pdf.headers.get('content-disposition') || '', /^attachment;/)
  assert.deepEqual(await pdf.arrayBuffer(), await file.arrayBuffer())
  const review = {
    tier: 'B',
    decision: 'Hold',
    note: 'Request a second work sample.',
    revision: 0,
    reviewer: 'forged',
  }
  assert.equal((await post(path + '/reviews', review)).status, 401)
  assert.equal((await post(path + '/reviews', review, cookie, 'https://example.org')).status, 403)
  assert.equal((await post(path + '/reviews', { ...review, note: '  ' }, cookie)).status, 400)
  assert.equal((await post(path + '/reviews', { ...review, tier: 'D' }, cookie)).status, 400)
  assert.equal((await post(path + '/reviews', review, cookie)).status, 200)
  assert.equal((await post(path + '/reviews', review, cookie)).status, 409)
  const final = await post(
    path + '/reviews',
    { ...review, tier: 'A', decision: 'Interview', revision: 1 },
    cookie,
  )
  const updated: Detail = await final.json()
  assert.equal(updated.revision, 2)
  assert.equal(updated.decision, 'Interview')
  assert.deepEqual(updated.assessment, detail.assessment)
  assert.deepEqual(updated.questionnaire, detail.questionnaire)
  assert.deepEqual(
    updated.reviews.map((r) => [r.revision, r.tier, r.decision, r.reviewer]),
    [
      [2, 'A', 'Interview', username],
      [1, 'B', 'Hold', username],
    ],
  )
  assert.equal((await post('logout', {}, cookie)).status, 204)
  assert.equal((await api(path, cookie)).status, 401)
})

test('credentials are salted, session tokens opaque, login throttled and password resets revoke sessions', async (t) => {
  const dbPath = dbFixture(t)
  const { post, login, api } = await serverFixture(t, dbPath)
  await assert.rejects(initializeAdmin(dbPath, username, 'short'))
  await initializeAdmin(dbPath, username, password)
  await assert.rejects(initializeAdmin(dbPath, username, password), /exists/)
  assert.equal((await post('login', { username, password }, '', 'https://example.org')).status, 403)
  assert.equal((await post('login', { username, password: 'incorrect' })).status, 401)
  const cookie = await login()
  assert.equal((await (await api('session', cookie)).json()).username, username)
  const db = new DatabaseSync(dbPath)
  try {
    const hash = db.prepare('SELECT passwordHash FROM admins').get()?.passwordHash
    assert.match(String(hash), /^scrypt-v1\$[\da-f]{32}\$[\da-f]{128}$/)
    assert.notEqual(db.prepare('SELECT digest FROM sessions').get()?.digest, cookie.split('=')[1])
    await initializeAdmin(dbPath, username, password, true)
    assert.notEqual(db.prepare('SELECT passwordHash FROM admins').get()?.passwordHash, hash)
    assert.equal((await api('applications', cookie)).status, 401)
    const renewed = await login()
    db.exec('UPDATE sessions SET expires = 0')
    assert.equal((await api('applications', renewed)).status, 401)
  } finally {
    db.close()
  }
  for (let i = 0; i < 7; i++) assert.equal((await post('login', {})).status, 400)
  assert.equal((await post('login', {})).status, 429)
})

test('priority survives a restart, ignores identity and keeps low scores available for human review', async (t) => {
  const dbPath = dbFixture(t)
  await initializeAdmin(dbPath, username, password)
  const { submit, close } = await serverFixture(t, dbPath)
  const file = await resume()
  const lowest = Object.fromEntries(
    questions.map((q) => [q.id, q.options.findIndex((opt) => opt.points === 0)]),
  )
  const lower = await submit({ ...application, answers: lowest }, file)
  assert.equal(lower.status, 201)
  const middle = await submit(
    { ...application, answers: { ...application.answers, closing: lowest.closing } },
    file,
  )
  assert.equal(middle.status, 201)
  assert.equal((await submit(application, file)).status, 201)
  const other = {
    ...application,
    name: 'Second Example',
    email: 'another@example.org',
    phone: '+1 555 010 8899',
  }
  assert.equal((await submit(other, file)).status, 201)
  await close()

  // Re-open the same file through a separate server instance and read back the records.
  const { api, login, post } = await serverFixture(t, dbPath)
  const cookie = await login()
  const list = async (): Promise<Summary[]> => (await (await api('applications', cookie)).json()).applications
  const summaries = await list()
  assert.deepEqual(
    summaries.map((s) => [s.tier, s.score, s.decision]),
    [
      ['A', 100, 'Pending'],
      ['A', 100, 'Pending'],
      ['B', 84, 'Pending'],
      ['N', 0, 'Pending'],
    ],
  )
  const response = await post(
    'applications/' + summaries[3].id + '/reviews',
    {
      tier: 'A',
      decision: 'Interview',
      note: 'Verify relevant equivalent work during a structured interview.',
      revision: 0,
    },
    cookie,
  )
  assert.equal(response.status, 200)
  const reviewed = (await list())[2]
  assert.equal(reviewed.id, summaries[3].id)
  assert.equal(reviewed.tier, 'A')
  assert.equal(reviewed.suggestedTier, 'N')
  assert.equal(reviewed.decision, 'Interview')
})

test('simultaneous submissions and lost-response retries share one receipt, conflicting reuse discloses no details', async (t) => {
  const dbPath = dbFixture(t)
  const first = await serverFixture(t, dbPath)
  const draft = {
    ...application,
    submissionId: randomUUID(),
    rubricVersion,
    written: { ...application.written, [writtenPrompts[0].id]: '如何衡量进展？' },
  }
  const file = await resume()
  const responses = await Promise.all([first.submit(draft, file), first.submit(draft, file)])
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 201])
  const receipt = await responses[0].json()
  assert.deepEqual(Object.keys(receipt), ['reference'])
  assert.deepEqual(await responses[1].json(), receipt)
  await first.close()

  const { submit } = await serverFixture(t, dbPath)
  const retry = await submit(draft, file)
  assert.equal(retry.status, 200)
  assert.deepEqual(await retry.json(), receipt)
  const changedFile = new Blob([file, '\n'], { type: 'application/pdf' })
  for (const result of [
    await submit({ ...draft, email: 'other@example.org' }, file),
    await submit({ ...draft, answers: { ...draft.answers, closing: 0 } }, file),
    await submit(draft, changedFile),
  ]) {
    assert.equal(result.status, 409)
    assert.deepEqual(await result.json(), {
      error: 'This draft has already been submitted. Contact the hiring team to make corrections.',
    })
  }
  const db = new DatabaseSync(dbPath)
  try {
    const rows = db.prepare('SELECT payload, reference FROM applications').all()
    assert.equal(rows.length, 1)
    assert.equal(rows[0].reference, receipt.reference)
    assert.equal(JSON.parse(String(rows[0].payload)).email, draft.email)
    assert.equal(JSON.parse(String(rows[0].payload)).submissionId, undefined)
    assert.equal(db.prepare('SELECT count(*) AS total FROM submission_keys').get()?.total, 1)
  } finally {
    db.close()
  }
})

test('opening a pre-key database preserves its applications and supports legacy submissions', async (t) => {
  const dbPath = dbFixture(t)
  const legacy = new DatabaseSync(dbPath)
  try {
    legacy.exec(`
      CREATE TABLE applications (
        id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, createdAt TEXT NOT NULL, payload TEXT NOT NULL,
        assessment TEXT NOT NULL, rubricVersion TEXT NOT NULL, resumeName TEXT NOT NULL, resume BLOB NOT NULL
      ) STRICT;
      INSERT INTO applications VALUES ('legacy', 'old-receipt', '2026-01-01', '{}', '{}', 'legacy', 'old.pdf', X'00');
    `)
  } finally {
    legacy.close()
  }
  const { submit } = await serverFixture(t, dbPath)
  const file = await resume()
  assert.equal((await submit(application, file)).status, 201)
  assert.equal((await submit({ ...application, submissionId: randomUUID() }, file)).status, 201)
  const db = new DatabaseSync(dbPath)
  try {
    assert.equal(db.prepare('SELECT count(*) AS total FROM applications').get()?.total, 3)
    assert.equal(
      db.prepare('SELECT reference FROM applications WHERE id = ?').get('legacy')?.reference,
      'old-receipt',
    )
    assert.equal(db.prepare('SELECT count(*) AS total FROM submission_keys').get()?.total, 1)
  } finally {
    db.close()
  }
})

test('rejects incomplete answers, missing consent, bad uploads and active content before storage', async (t) => {
  const dbPath = dbFixture(t)
  const { submit } = await serverFixture(t, dbPath)
  const valid = await resume()
  for (const patch of [
    { consent: false },
    { email: 'invalid' },
    { answers: {} },
    { written: {} },
    { rubricVersion: 'stale' },
    { submissionId: null },
    { submissionId: 'invalid' },
    { submissionId: '00000000-0000-0000-0000-000000000000' },
    { answers: { ...application.answers, [questions[0].id]: -1 } },
    { written: { ...application.written, [writtenPrompts[0].id]: 'x'.repeat(1501) } },
  ])
    assert.equal((await submit({ ...application, ...patch }, valid)).status, 400)
  const punctuation = await submit(
    { ...application, written: { ...application.written, [writtenPrompts[1].id]: '…?!' } },
    valid,
  )
  assert.equal(punctuation.status, 400)
  assert.match((await punctuation.json()).error, /include a few words/)
  assert.equal((await submit(application)).status, 400)
  const fake = new Blob(['%PDF-1.7\ninvalid\n%%EOF'], { type: 'application/pdf' })
  assert.equal((await submit(application, fake)).status, 400)
  assert.equal((await submit(application, await resume(true))).status, 400)
  const tooLarge = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'application/pdf' })
  assert.equal((await submit(application, tooLarge)).status, 413)
  const db = new DatabaseSync(dbPath)
  try {
    assert.equal(db.prepare('SELECT count(*) AS total FROM applications').get()?.total, 0)
  } finally {
    db.close()
  }
})

test('a valid PDF exactly 5 MiB in size is accepted', async (t) => {
  const { submit } = await serverFixture(t, dbFixture(t))
  const bytes = new Uint8Array(await (await resume()).arrayBuffer())
  const offset = Buffer.from(bytes).lastIndexOf('startxref')
  const padding = new Uint8Array(5 * 1024 * 1024 - bytes.byteLength).fill(32)
  const file = new Blob([bytes.slice(0, offset), padding, bytes.slice(offset)], { type: 'application/pdf' })
  assert.equal(file.size, 5 * 1024 * 1024)
  assert.equal((await submit(application, file)).status, 201)
})

test('disposable preview credentials are available only in explicit, local demo mode', async (t) => {
  const dbPath = dbFixture(t)
  const demo = { username, password }
  assert.throws(() => createApp({ dbPath, demo, origin: 'https://example.org' }))
  assert.throws(() => createApp({ dbPath, origin: 'http://example.org' }))
  const { api } = await serverFixture(t, dbPath, demo)
  assert.deepEqual(await (await api('session')).json(), { demo, username: null })
})
