import { resolve } from 'node:path'
import express, { type ErrorRequestHandler, type Request, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import multer from 'multer'
import {
  questions,
  writtenPrompts,
  rubricVersion,
  tierRules,
  researchSources,
  evaluate,
} from '../shared/rubric.ts'
import { currentUser, endSession, login } from './auth.ts'
import {
  openDatabase,
  saveApplication,
  listApplications,
  getApplication,
  addReview,
  SubmissionConflict,
} from './store.ts'
import { InputError, readApplication, readReview, validateResume } from './validation.ts'
export { initializeAdmin } from './auth.ts'

const mb = 1024 * 1024
const upload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: { fileSize: 5 * mb, files: 1, fieldSize: 64 * 1024, fields: 1, parts: 2, fieldNameSize: 50 },
}).single('resume')

const parseUpload: RequestHandler = (req, res, next) => {
  if (!req.is('multipart/form-data'))
    return next(new InputError('Upload your application with a PDF résumé.'))
  upload(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'Choose a PDF of 5 MB or less.' })
    } else if (err) {
      next(new InputError('Check the application fields and upload one PDF résumé.'))
    } else next()
  })
}

// Bound simultaneous memory use by PDF parsing and password derivation.
function capacity(limit: number): RequestHandler {
  let inUse = 0
  return (_req, res, next) => {
    if (inUse >= limit) {
      res.status(503).json({ error: 'The server is busy. Please try again shortly.' })
      return
    }
    inUse++
    res.once('close', () => {
      inUse--
    })
    next()
  }
}

function throttle(limit: number, minutes: number) {
  return rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again later.' },
  })
}

const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof InputError) {
    res.status(400).json({ error: err.message })
  } else if (err instanceof SubmissionConflict) {
    res
      .status(409)
      .json({ error: 'This draft has already been submitted. Contact the hiring team to make corrections.' })
  } else if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: 'Check your request and try again.' })
  } else {
    // Avoid leaking application details or credentials to logs or responses.
    console.error('Recruiting request failed', err?.code ?? err?.name)
    res.status(500).json({ error: 'We could not process the request. Please try again.' })
  }
}

type AppOptions = {
  dbPath: string
  demo?: { username: string; password: string }
  origin?: string
  trustedProxy?: string
}

export function createApp({ dbPath, demo, origin, trustedProxy }: AppOptions) {
  const publicUrl = origin ? new URL(origin) : undefined
  if (publicUrl && (publicUrl.protocol !== 'https:' || publicUrl.origin !== origin || demo)) {
    throw new Error('Use a canonical HTTPS APP_ORIGIN without a trailing slash. Demo mode runs locally only.')
  }
  const db = openDatabase(dbPath)
  const app = express()
  app.disable('x-powered-by')
  app.disable('etag')
  if (trustedProxy && publicUrl) app.set('trust proxy', trustedProxy)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'frame-ancestors': ["'none'"],
          'object-src': ["'none'"],
          'upgrade-insecure-requests': publicUrl ? [] : null,
        },
      },
      strictTransportSecurity: publicUrl ? { maxAge: 31536000, includeSubDomains: false } : false,
      referrerPolicy: { policy: 'no-referrer' },
    }),
  )
  app.use((req, res, next) => {
    const host = req.headers.host || ''
    const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '')
    const validHost = publicUrl
      ? host === publicUrl.host
      : /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
    const validOrigin = req.headers.origin === (publicUrl?.origin ?? 'http://' + host)
    if ((!publicUrl && !loopback) || !validHost || (req.method === 'POST' && !validOrigin)) {
      res.status(403).json({ error: 'Please reopen the site and try again.' })
      return
    }
    next()
  })

  const cookieName = publicUrl ? '__Host-sb_admin' : demo ? 'sb_demo_session' : 'sb_admin'
  const cookieOptions = { httpOnly: true, path: '/', sameSite: 'strict' as const, secure: !!publicUrl }
  function cookie(req: Request) {
    const prefix = cookieName + '='
    return (
      req.headers.cookie
        ?.split(/;\s*/)
        .find((c) => c.startsWith(prefix))
        ?.slice(prefix.length) ?? ''
    )
  }
  const json = express.json({ limit: '16kb', inflate: false })

  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    next()
  })
  app.get('/api/questions', (_req, res) => {
    res.json({
      questions: questions.map(({ id, title, prompt, group, options }) => ({
        id,
        title,
        prompt,
        group,
        options: options.map(({ label }) => ({ label })),
      })),
      writtenPrompts,
      rubricVersion,
    })
  })
  app.get('/api/session', (req, res) => {
    res.json({ username: currentUser(db, cookie(req)), demo: demo || null })
  })
  app.post('/api/login', throttle(10, 15), capacity(2), json, async (req, res) => {
    const { username, password } = req.body ?? {}
    if (
      typeof username !== 'string' ||
      username.length > 100 ||
      typeof password !== 'string' ||
      password.length > 256
    ) {
      throw new InputError('Enter your username and password.')
    }
    const account = await login(db, username, password)
    if (!account) {
      res.status(401).json({ error: 'Incorrect username or password.' })
      return
    }
    endSession(db, cookie(req))
    res.cookie(cookieName, account.token, { ...cookieOptions, maxAge: account.lifetime })
    res.json({ username: account.username })
  })
  app.post('/api/logout', (req, res) => {
    endSession(db, cookie(req))
    res.clearCookie(cookieName, cookieOptions)
    res.status(204).end()
  })
  app.post('/api/applications', throttle(30, 60), capacity(4), parseUpload, async (req, res) => {
    const { application, submissionId } = readApplication(req.body?.data)
    const assessment = evaluate(application.answers)
    const file = await validateResume(req.file)
    const resumeName = file.originalname.replace(/[\x00-\x1f\x7f/\\]/g, '').slice(-160)
    const { reference, replayed } = saveApplication(
      db,
      application,
      assessment,
      rubricVersion,
      resumeName,
      file.buffer,
      submissionId,
    )
    res.status(replayed ? 200 : 201).json({ reference })
  })

  app.use('/api', (req, res, next) => {
    const username = currentUser(db, cookie(req))
    if (!username) {
      res.status(401).json({ error: 'Please sign in to continue.' })
      return
    }
    res.locals.username = username
    next()
  })
  app.get('/api/rubric', (_req, res) => {
    res.json({ questions, writtenPrompts, rubricVersion, tierRules, researchSources })
  })
  app.get('/api/applications', (_req, res) => {
    res.json({ applications: listApplications(db) })
  })
  app.get('/api/applications/:id', (req, res) => {
    const detail = getApplication(db, req.params.id)
    if (!detail) res.status(404).json({ error: 'Application not found.' })
    else res.json(detail)
  })
  app.get('/api/applications/:id/resume', (req, res) => {
    const row = db.prepare('SELECT reference, resume FROM applications WHERE id = ?').get(req.params.id)
    if (!row) {
      res.status(404).json({ error: 'Application not found.' })
      return
    }
    res.set('Content-Security-Policy', "default-src 'none'; sandbox")
    res.attachment('Resume-' + row.reference + '.pdf').send(Buffer.from(row.resume as Uint8Array))
  })
  app.post('/api/applications/:id/reviews', json, (req, res) => {
    const saved = addReview(db, req.params.id, res.locals.username, readReview(req.body))
    const detail = getApplication(db, req.params.id)
    if (!detail) res.status(404).json({ error: 'Application not found.' })
    else if (!saved)
      res.status(409).json({ error: 'This application changed. Reload it before saving another review.' })
    else res.json(detail)
  })
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' })
  })

  const dist = resolve('dist')
  app.use(express.static(dist, { index: false }))
  app.get('/{*path}', (_req, res) => res.sendFile(resolve(dist, 'index.html')))
  app.use(handleError)
  return Object.assign(app, { closeDb: () => db.close() })
}
