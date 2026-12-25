// Disposable demonstration only. No production data path, credentials or server settings are used.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import express from 'express'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { createApp, initializeAdmin } from './app.ts'
import { openDatabase, saveApplication, addReview } from './store.ts'
import { evaluate, questions, rubricVersion } from '../shared/rubric.ts'

async function samplePdf(name: string, text: string) {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([612, 425])
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  page.drawText('StoryBridge   /   Fictional resume for demonstration', {
    x: 42,
    y: 368,
    font: bold,
    size: 12,
    color: rgb(0.1, 0.34, 0.75),
  })
  page.drawText(name, { x: 42, y: 300, font: bold, size: 28, color: rgb(0.09, 0.15, 0.26) })
  page.drawText('Selected experience', { x: 42, y: 233, font: bold, size: 16, color: rgb(0.09, 0.15, 0.26) })
  page.drawText(text, {
    x: 42,
    y: 201,
    font,
    size: 14,
    maxWidth: 506,
    lineHeight: 23,
    color: rgb(0.21, 0.29, 0.4),
  })
  return Buffer.from(await pdf.save())
}

const cases: [string, number[], string, string][] = [
  [
    'Jordan Lee',
    [3, 2, 3, 2, 1, 3, 0, 0],
    'I built a list of 48 districts. Budget reviews stalled two pilots, so I worked with the finance leads to match approval dates. Eight districts tested the tool and three signed annual agreements.',
    'Could we compare time spent preparing one group now with the same group during a two-week trial? We can also agree on a skill for teachers to check. Would a 15-minute call on Tuesday work?',
  ],
  [
    'Casey Chen',
    [2, 2, 3, 2, 1, 1, 0, 2],
    'I shared ownership of a regional software sale. A technology director raised privacy concerns. I organized the security review and my teammate signed the deal with five sites.',
    'How long does planning usually take? Could we sit down with one counselor and compare two weeks of preparation time before and after a small pilot?',
  ],
  [
    'Avery Diaz',
    [3, 3, 2, 3, 0, 3, 0, 2],
    'I took over a stalled contract. I met with the department leads to agree on the scope and closed two sites by the end of the quarter.',
    'Could you walk me through a recent session? I would like to see where the time goes and identify a simple way to measure a change.',
  ],
  [
    'Cameron West',
    [3, 2, 3, 2, 1, 2, 0, 2],
    'I started an outbound campaign and closed four contracts. Our usual buyer left halfway through, so I found a second sponsor.',
    'Would comparing preparation logs for similar sessions be useful? Could we agree on a realistic weekly time goal?',
  ],
  [
    'Taylor Park',
    [2, 3, 2, 3, 0, 1, 3, 2],
    'I partnered with an account executive on a renewal and helped demonstrate the product to a new business unit. We expanded the agreement.',
    'Can we schedule a session with your counselors to see which parts of preparation take the longest?',
  ],
  [
    'Sam Morgan',
    [2, 1, 1, 3, 0, 3, 3, 0],
    'Our customer had two planning teams. I ran a joint workshop and helped both teams agree on one price.',
    'I would like to hear about one session and the tasks leading up to it. Could I show you an example on Friday?',
  ],
  [
    'Robin Ellis',
    [1, 3, 1, 1, 2, 1, 3, 0],
    'My team needed help following up after events. I set up the first sales calls and arranged three meetings.',
    'We can demonstrate a lesson and see whether your counselors like the preparation steps. Would next week work?',
  ],
  [
    'Alex Wells',
    [0, 1, 1, 1, 0, 2, 1, 3],
    'I supported a launch by scheduling meetings and taking follow-up notes. I handled our shared inbox.',
    'I could share a short example and collect feedback from your team. What topics matter most?',
  ],
]

process.umask(0o077)
const folder = mkdtempSync(join(tmpdir(), 'sb-preview-'))
const dbPath = join(folder, 'demo.sqlite')
const demo = { username: 'preview', password: randomBytes(24).toString('hex') }
await initializeAdmin(dbPath, demo.username, demo.password)
const db = openDatabase(dbPath)
for (const [index, [name, picks, deal, reply]] of cases.entries()) {
  const answers = Object.fromEntries(questions.map((q, i) => [q.id, picks[i]]))
  const payload = {
    name,
    email: 'example' + (index + 1) + '@example.invalid',
    phone: '',
    answers,
    written: { deal, reply },
    consent: true,
  }
  const assessment = evaluate(answers)
  const { reference } = saveApplication(
    db,
    payload,
    assessment,
    rubricVersion,
    'Example.pdf',
    await samplePdf(name, deal),
  )
  const row = db
    .prepare('UPDATE applications SET createdAt=? WHERE reference=? RETURNING id')
    .get(new Date(Date.now() - (index + 1) * 15 * 3600000).toISOString(), reference)!
  if (index === 1 || index === 5)
    addReview(db, String(row.id), 'preview', {
      tier: assessment.tier,
      revision: 0,
      decision: index === 1 ? 'Interview' : 'Hold',
      note:
        index === 1
          ? 'Clear example of coordinating a technical review. Ask about personal responsibility for negotiation.'
          : 'Clarify the individual sales target and the outcome before advancing.',
    })
}
db.close()
const app = createApp({ dbPath, demo })
const wrapper = express()
wrapper.disable('x-powered-by')
const example = await samplePdf('Sample Applicant', cases[0][2])
wrapper.get('/sample.pdf', (_req, res) => {
  res.attachment('Sample.pdf').send(example)
})
wrapper.use(app)
const port = Number(process.env.PORT || 4173)
const server = wrapper.listen(port, '127.0.0.1', () => {
  console.log('Local demo only. Use fictional details. http://127.0.0.1:' + port)
})
function stop() {
  server.close(() => {
    app.closeDb()
    rmSync(folder, { recursive: true, force: true })
  })
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
