import { randomBytes, randomUUID } from 'node:crypto'
import { chmodSync, mkdirSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import { questions, writtenPrompts } from '../shared/rubric.ts'
import type { ApplicationInput, Detail, Review, ReviewInput, Summary } from '../shared/types.ts'

export const defaultDbPath = resolve(process.env.DATA_DIR || 'data', 'applications.sqlite')

export function openDatabase(dbPath: string) {
  if (dbPath !== ':memory:') {
    const path = resolve(dbPath)
    if (['public', 'dist'].some((dir) => path.startsWith(resolve(dir) + sep))) {
      throw new Error('DATA_DIR must be outside the web root.')
    }
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  }
  const db = new DatabaseSync(dbPath)
  if (dbPath !== ':memory:') chmodSync(dbPath, 0o600)
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS admins (
      username TEXT PRIMARY KEY,
      passwordHash TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY,
      username TEXT NOT NULL REFERENCES admins(username) ON DELETE CASCADE,
      expires INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      reference TEXT NOT NULL UNIQUE,
      createdAt TEXT NOT NULL,
      payload TEXT NOT NULL CHECK(json_valid(payload)),
      assessment TEXT NOT NULL CHECK(json_valid(assessment)),
      rubricVersion TEXT NOT NULL,
      resumeName TEXT NOT NULL,
      resume BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS submission_keys (
      submissionId TEXT PRIMARY KEY,
      application TEXT NOT NULL UNIQUE REFERENCES applications(id) ON DELETE CASCADE
    ) STRICT;
    CREATE TABLE IF NOT EXISTS reviews (
      application TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL,
      reviewer TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      tier TEXT NOT NULL CHECK(tier IN ('A','B','N')),
      decision TEXT NOT NULL CHECK(decision IN ('Pending','Interview','Hold','Decline')),
      note TEXT NOT NULL,
      PRIMARY KEY (application, revision)
    ) STRICT;
  `)
  return db
}

export class SubmissionConflict extends Error {}

export function saveApplication(
  db: DatabaseSync,
  payload: ApplicationInput,
  assessment: Detail['assessment'],
  version: string,
  resumeName: string,
  resume: Buffer,
  submissionId?: string,
) {
  // Serialize retries across connections. No additional copies or hashes of
  // applicant data are needed to compare a retry with the accepted request.
  db.exec('BEGIN IMMEDIATE')
  try {
    const existing =
      submissionId &&
      db
        .prepare(
          `
      SELECT a.reference, a.payload, a.rubricVersion, a.resumeName = ? AND a.resume = ? AS sameFile
      FROM submission_keys k JOIN applications a ON a.id = k.application
      WHERE k.submissionId = ?
    `,
        )
        .get(resumeName, resume, submissionId)
    if (existing) {
      const original = JSON.parse(String(existing.payload))
      delete original.questionnaire
      if (!existing.sameFile || existing.rubricVersion !== version || !isDeepStrictEqual(original, payload)) {
        throw new SubmissionConflict()
      }
      db.exec('COMMIT')
      return { reference: String(existing.reference), replayed: true }
    }
    const id = randomUUID()
    const reference = 'SB-' + randomBytes(6).toString('hex').toUpperCase()
    // Freeze the labels, option order, anchors and verification prompts the
    // applicant was assessed against, even after the live rubric changes.
    const snapshot = { ...payload, questionnaire: { questions, writtenPrompts } }
    db.prepare(
      `
      INSERT INTO applications (id, reference, createdAt, payload, assessment, rubricVersion, resumeName, resume)
      VALUES (?,?,?,?,?,?,?,?)
    `,
    ).run(
      id,
      reference,
      new Date().toISOString(),
      JSON.stringify(snapshot),
      JSON.stringify(assessment),
      version,
      resumeName,
      resume,
    )
    if (submissionId) {
      db.prepare('INSERT INTO submission_keys (submissionId, application) VALUES (?, ?)').run(
        submissionId,
        id,
      )
    }
    db.exec('COMMIT')
    return { reference, replayed: false }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

// Keep recommendations immutable. The current tier and decision are projections
// of the most recent review, never overwrites of the original assessment.
const summaryFields = `
  a.id, a.reference, a.createdAt,
  json_extract(a.payload, '$.name') AS name,
  json_extract(a.payload, '$.email') AS email,
  json_extract(a.assessment, '$.score') AS score,
  json_extract(a.assessment, '$.tier') AS suggestedTier,
  coalesce(r.tier, json_extract(a.assessment, '$.tier')) AS tier,
  coalesce(r.decision, 'Pending') AS decision,
  coalesce(r.revision, 0) AS revision
`
const latestReview = `
  FROM applications a LEFT JOIN reviews r
    ON r.application = a.id
    AND r.revision = (SELECT MAX(revision) FROM reviews WHERE application = a.id)
`

export function listApplications(db: DatabaseSync) {
  return db
    .prepare(
      `
    SELECT ${summaryFields} ${latestReview} ORDER BY tier, score DESC, a.createdAt, a.id
  `,
    )
    .all() as unknown as Summary[]
}

export function getApplication(db: DatabaseSync, id: string): Detail | undefined {
  const row = db
    .prepare(
      `
    SELECT ${summaryFields}, a.payload, a.assessment, a.resumeName, a.rubricVersion
    ${latestReview} WHERE a.id = ?
  `,
    )
    .get(id)
  if (!row) return
  const { payload, assessment, ...summary } = row
  const reviews = db
    .prepare(
      `
    SELECT revision, reviewer, createdAt, tier, decision, note
    FROM reviews WHERE application = ? AND revision <= ? ORDER BY revision DESC
  `,
    )
    .all(id, Number(row.revision)) as unknown as Review[]
  return {
    ...summary,
    ...JSON.parse(String(payload)),
    assessment: JSON.parse(String(assessment)),
    reviews,
  }
}

export function addReview(db: DatabaseSync, id: string, reviewer: string, review: ReviewInput) {
  // Check-and-append in one statement. A stale editor cannot overwrite the
  // decision made in another tab while the application was open.
  const result = db
    .prepare(
      `
    INSERT INTO reviews (application, revision, reviewer, createdAt, tier, decision, note)
    SELECT id, ?, ?, ?, ?, ?, ? FROM applications
    WHERE id = ? AND coalesce((SELECT max(revision) FROM reviews WHERE application = ?), 0) = ?
  `,
    )
    .run(
      review.revision + 1,
      reviewer,
      new Date().toISOString(),
      review.tier,
      review.decision,
      review.note,
      id,
      id,
      review.revision,
    )
  return result.changes === 1
}
