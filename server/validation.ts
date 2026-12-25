import { Worker } from 'node:worker_threads'
import { questions, writtenPrompts, rubricVersion } from '../shared/rubric.ts'
import { decisions, type ApplicationInput, type ReviewInput } from '../shared/types.ts'

export class InputError extends Error {}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new InputError('Please check the submitted fields.')
  }
  return value as Record<string, unknown>
}

function field(value: unknown, max: number, label: string, required = true) {
  if (
    typeof value !== 'string' ||
    value.trim().length > max ||
    (required && !value.trim()) ||
    value.includes('\0')
  ) {
    throw new InputError(`Check ${label} and use at most ${max} characters.`)
  }
  return value.trim()
}

export function readApplication(data: unknown): { application: ApplicationInput; submissionId?: string } {
  if (typeof data !== 'string') throw new InputError('Missing application.')
  let raw: unknown
  try {
    raw = JSON.parse(data)
  } catch {
    throw new InputError('Invalid application format.')
  }
  const input = object(raw)
  const id = input.submissionId
  if (
    id !== undefined &&
    (typeof id !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id))
  ) {
    throw new InputError(
      'Invalid submission identifier. Save your written answers and reload the application.',
    )
  }
  if (input.rubricVersion !== undefined && input.rubricVersion !== rubricVersion) {
    throw new InputError(
      'The questions changed while you were applying. Save your written answers, then reload and review the new questions.',
    )
  }
  const name = field(input.name, 100, 'your name')
  const email = field(input.email, 254, 'your email address')
  const phone = field(input.phone ?? '', 32, 'your phone number', false)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) throw new InputError('Enter a valid email address.')
  if (phone && (!/^[+().\- \d]+$/.test(phone) || phone.replace(/\D/g, '').length < 7)) {
    throw new InputError('Enter a phone number with at least seven digits or leave it blank.')
  }
  if (input.consent !== true) throw new InputError('Confirm your consent before submitting.')

  const selected = object(input.answers)
  const responses = object(input.written)
  const answers: Record<string, number> = {}
  const written: Record<string, string> = {}
  for (const { id, options } of questions) {
    const choice = selected[id]
    if (typeof choice !== 'number' || !Number.isInteger(choice) || choice < 0 || choice >= options.length) {
      throw new InputError('Choose one answer for each question.')
    }
    answers[id] = choice
  }
  for (const { id, title } of writtenPrompts) {
    written[id] = field(responses[id], 1500, 'your written response')
    if (!/\p{L}/u.test(written[id])) throw new InputError(`Please include a few words in “${title}”.`)
  }
  // Copy only known fields. In particular a client cannot supply a score,
  // review, ranking, rubric version or applicant identifier.
  return {
    application: { name, email, phone, consent: true, answers, written },
    submissionId: id?.toLowerCase(),
  }
}

export function readReview(data: unknown): ReviewInput {
  const { tier, decision, revision, note } = object(data)
  if (tier !== 'A' && tier !== 'B' && tier !== 'N') throw new InputError('Choose a tier.')
  const status = decisions.find((item) => item === decision)
  if (!status) throw new InputError('Choose a review decision.')
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) {
    throw new InputError('Reload this application to check its revision.')
  }
  return { tier, decision: status, revision, note: field(note, 2000, 'the review note') }
}

// Keep untrusted parsing off the request thread. Malformed documents time out
// without blocking other requests. This is a format check, not a malware scan.
export async function validateResume(file?: Express.Multer.File) {
  const problem = new InputError('Upload a readable, unencrypted PDF without scripts or attachments.')
  if (
    !file ||
    !/\.pdf$/i.test(file.originalname) ||
    !['application/pdf', 'application/octet-stream'].includes(file.mimetype) ||
    !file.buffer
      .subarray(0, 8)
      .toString('latin1')
      .match(/^%PDF-\d\.\d/) ||
    !/%%EOF\s*$/.test(file.buffer.subarray(-1024).toString('latin1'))
  ) {
    throw problem
  }
  const worker = new Worker(new URL('./pdf-check.ts', import.meta.url), {
    workerData: file.buffer,
    resourceLimits: { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 16 },
    stdout: true,
    stderr: true,
  })
  let timer: NodeJS.Timeout | undefined
  try {
    const valid = await new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), 7000)
      worker.once('message', (value) => resolve(value === true))
      worker.once('error', () => resolve(false))
      worker.once('exit', () => resolve(false))
    })
    if (!valid) throw problem
    return file
  } finally {
    clearTimeout(timer)
    await worker.terminate()
  }
}
