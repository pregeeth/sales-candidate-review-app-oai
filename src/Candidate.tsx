import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleCheck,
  Clock3,
  CloudUpload,
  FileText,
  HelpCircle,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import type { ApplicationInput } from '../shared/types.ts'
import {
  Busy,
  Dialog,
  ErrorMessage,
  Header,
  errorMessage,
  request,
  roleTitle,
  support,
  useLeaveWarning,
} from './common'
import type { Session, Questionnaire } from './common'

const steps = [
  'Contact & résumé',
  'Sales experience',
  'District scenarios',
  'Work samples',
  'Review & submit',
]
const hints = [
  'Tell us how to reach you and attach your résumé.',
  'Choose the answer that best matches your own experience. Examples from other industries count.',
  'Choose the next step you would take in each district conversation.',
  'Write a few sentences for each answer. Skip names, student information and confidential details.',
  'Check your information before submitting. You can edit any section.',
]
const blank: ApplicationInput = { name: '', email: '', phone: '', answers: {}, written: {}, consent: false }

type InfoPage = 'role' | 'review' | 'help'
function Info({ page, close }: { page: InfoPage; close: () => void }) {
  const terms = [
    ['Where you can work', import.meta.env.VITE_WORK_LOCATIONS],
    ['Pay and benefits', import.meta.env.VITE_COMPENSATION],
    ['Application deadline', import.meta.env.VITE_DEADLINE],
  ]
  const titles = { role: roleTitle, review: 'How we review applications', help: 'Application help' }
  return (
    <Dialog title={titles[page]} onClose={close}>
      {page === 'role' ? (
        <>
          <p>
            Join StoryBridge as one of our first two to three sales hires. You’ll build a national pipeline of
            K–8 school districts at a pre-revenue education startup.
          </p>
          {terms.map(([label, value]) =>
            value ? (
              <p key={label}>
                <b>{label}</b>
                <br />
                {value}
              </p>
            ) : null,
          )}
          <h3>What you’ll sell</h3>
          <p>
            StoryBridge helps counselors prepare and deliver personalized Tier 2 social and emotional learning
            lessons. Teachers check how students use a skill in class, and student services teams review
            progress to decide what support comes next.
          </p>
          <h3>What you’ll do</h3>
          <ul>
            <li>Find prospective districts and learn how counselors run small groups today.</li>
            <li>
              Connect student services, technology and budget leaders to plan a pilot and agree on what to
              measure.
            </li>
            <li>
              Guide purchases through approvals, close district agreements and keep an accurate sales
              forecast.
            </li>
          </ul>
          <h3>What we look for</h3>
          <p>
            Show us how you generate your own leads, work through complex purchases and earn a buyer’s trust.
            Relevant examples from other sectors are welcome.
          </p>
        </>
      ) : page === 'help' ? (
        <>
          <p>
            Have a PDF résumé ready. You’ll answer eight multiple-choice questions and write two short
            responses. You can go back and edit your answers before submitting.
          </p>
          <p>Your progress stays in this tab only. Closing or refreshing it will clear the form.</p>
          <h3>Need another way to apply?</h3>
          <p>
            For an accommodation or upload help, email{' '}
            <a href={'mailto:' + support + '?subject=Sales%20application%20assistance'}>{support}</a>. Please
            leave medical details and applicant documents out of this message.
          </p>
        </>
      ) : (
        <>
          <p>
            We use the same eight questions for every applicant. Fixed points for sales experience and
            district scenarios help us decide which applications to read first.
          </p>
          <p>
            Your name, contact information, résumé and writing do not affect the automated score. A hiring
            team member can review the full application, change the suggested priority and decide who moves
            forward. No one is automatically rejected.
          </p>
          <h3>How we use your information</h3>
          <p>
            StoryBridge stores your contact details, résumé, responses, assessment and reviewer notes for
            hiring. Authorized reviewers can access them. We ask for no demographic information.
          </p>
          {import.meta.env.VITE_APPLICANT_NOTICE && <p>{import.meta.env.VITE_APPLICANT_NOTICE}</p>}
          <p>
            For questions, corrections or another way to apply, contact{' '}
            <a href={'mailto:' + support}>{support}</a>.
          </p>
        </>
      )}
      <button className="primary" onClick={close}>
        Back to application
      </button>
    </Dialog>
  )
}

function Upload({ file, change }: { file: File | null; change: (next: File | null) => void }) {
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState('')
  function pick(files: FileList | null) {
    setDrag(false)
    if (!files?.length) return
    const pdf = files[0]
    if (files.length !== 1 || !/\.pdf$/i.test(pdf.name) || !pdf.size || pdf.size > 5 * 1024 * 1024) {
      setError('Choose one nonempty PDF file up to 5 MB.')
      return
    }
    setError('')
    change(pdf)
  }
  return (
    <div className="field file-field">
      <span>
        Résumé <em>*</em>
      </span>
      {file ? (
        <div className="chosen">
          <FileText size={25} />
          <div>
            <b>{file.name}</b>
            <small>{Math.ceil(file.size / 1024)} KB</small>
          </div>
          <button type="button" aria-label="Remove résumé" className="icon" onClick={() => change(null)}>
            <X size={19} />
          </button>
        </div>
      ) : (
        <label
          className={'drop' + (drag ? ' drag' : '')}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            pick(e.dataTransfer.files)
          }}
        >
          <input
            type="file"
            aria-label="Upload résumé PDF"
            accept=".pdf,application/pdf"
            onChange={(e) => {
              pick(e.target.files)
              e.target.value = ''
            }}
          />
          <CloudUpload size={28} strokeWidth={1.7} />
          <span>
            <strong>Click to upload</strong> or drag and drop
          </span>
          <small>PDF only, up to 5 MB</small>
        </label>
      )}
      <ErrorMessage text={error} />
    </div>
  )
}
function Preview({ title, edit, children }: { title: string; edit: () => void; children: ReactNode }) {
  return (
    <section className="preview">
      <div className="row spread">
        <h3>{title}</h3>
        <button type="button" onClick={edit} className="link" aria-label={'Edit ' + title}>
          Edit
        </button>
      </div>
      {children}
    </section>
  )
}

export default function Candidate({ session }: { session: Session }) {
  const [info, setInfo] = useState<InfoPage>()
  const [values, setValues] = useState<ApplicationInput>(blank)
  const [file, setFile] = useState<File | null>(null)
  const [questions, setQuestions] = useState<Questionnaire>()
  const [loadingError, setLoadingError] = useState('')
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const [submissionId] = useState(() => crypto.randomUUID())
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)
  const final = step === steps.length - 1
  useLeaveWarning(!reference && (values !== blank || !!file))
  useEffect(() => {
    request<Questionnaire>('questions')
      .then(setQuestions)
      .catch((e) => setLoadingError(errorMessage(e)))
  }, [])
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    heading.current?.focus({ preventScroll: true })
    if (reference || step === 0) window.scrollTo(0, 0)
    else heading.current?.scrollIntoView({ block: 'start' })
  }, [step, reference])

  const [editing, setEditing] = useState(false)
  function go(index: number) {
    if (final) setEditing(true)
    if (index === steps.length - 1) setEditing(false)
    setError('')
    setStep(index)
  }
  function change(input: Partial<ApplicationInput>) {
    setValues((v) => ({ ...v, ...input, consent: input.consent ?? false }))
    setError('')
  }
  async function next(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    if (!values.name.trim()) return setError('Enter your full name.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()))
      return setError('Enter a valid email address.')
    if (
      values.phone.trim() &&
      (!/^[+().\- \d]+$/.test(values.phone) || values.phone.replace(/\D/g, '').length < 7)
    )
      return setError('Enter a phone number with at least seven digits or leave it blank.')
    if (!file) return setError('Attach your PDF résumé to continue.')
    if (step === 3 && questions?.writtenPrompts.some((q) => !/\p{L}/u.test(values.written[q.id] ?? '')))
      return setError('Write a response in words for each work sample.')
    if (!final) return go(editing ? steps.length - 1 : step + 1)
    const form = new FormData()
    form.set('resume', file)
    form.set('data', JSON.stringify({ ...values, submissionId, rubricVersion: questions?.rubricVersion }))
    setError('')
    setBusy(true)
    try {
      const result = await request<{ reference: string }>('applications', form)
      setReference(result.reference)
      setValues(blank)
      setFile(null)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  function contact(key: 'name' | 'email' | 'phone', title: string, placeholder: string) {
    const type = key === 'name' ? 'text' : key === 'email' ? 'email' : 'tel'
    return (
      <label className="field">
        <span>
          {title} {key === 'phone' ? <span className="optional">(optional)</span> : <em>*</em>}
        </span>
        <input
          type={type}
          name={key}
          required={key !== 'phone'}
          maxLength={key === 'name' ? 100 : key === 'email' ? 254 : 32}
          placeholder={placeholder}
          autoComplete={key === 'phone' ? 'tel' : key}
          value={values[key]}
          onChange={(e) => change({ [key]: e.target.value })}
        />
      </label>
    )
  }

  return (
    <>
      <Header>
        <button className="subtle review-help" onClick={() => setInfo('review')}>
          How we review
        </button>
        <a
          href="/admin"
          className="secondary small"
          target={values !== blank || file ? '_blank' : undefined}
          rel="noreferrer"
        >
          <LockKeyhole size={15} />
          {session.username ? 'Dashboard' : 'Admin sign in'}
        </a>
      </Header>
      <main>
        <section className="hero" aria-label="Role overview">
          <div className="art" />
          <div className="wrap">
            <h1>{roleTitle}</h1>
            <div className="metadata">
              <span>
                <MapPin /> Nationwide U.S. sales
              </span>
              <i />
              <span>
                <Users /> 2–3 openings
              </span>
            </div>
            <p>
              Help K–8 districts bring personalized social and emotional learning to the students who need it
              most.
            </p>
            <button className="link" type="button" onClick={() => setInfo('role')}>
              View role details <ArrowUpRight size={17} />
            </button>
          </div>
        </section>
        {reference ? (
          <section className="wrap confirmation panel">
            <span className="symbol success">
              <CircleCheck size={30} />
            </span>
            <h2 tabIndex={-1} ref={heading}>
              {session.demo ? 'Demo application received' : 'Application received'}
            </h2>
            <p>
              Thank you for applying for the {roleTitle} role. Save your reference number for any questions.
            </p>
            <strong>{reference}</strong>
            {session.demo && (
              <a href={'/admin?ref=' + reference} className="link">
                Review this demo application <ArrowRight size={17} />
              </a>
            )}
          </section>
        ) : (
          <div className="wrap application">
            <aside className="application-steps">
              <h2>Your application</h2>
              <p>
                <Clock3 size={16} /> About 15 minutes
              </p>
              <ol aria-label="Application steps">
                {steps.map((label, i) => (
                  <li
                    key={label}
                    className={i < step ? 'done' : i === step ? 'current' : ''}
                    aria-current={i === step ? 'step' : undefined}
                  >
                    <button
                      type="button"
                      aria-label={label}
                      disabled={i >= step || busy}
                      onClick={() => go(i)}
                    >
                      <span>{i < step ? <Check size={17} /> : i + 1}</span>
                      <b>{label}</b>
                    </button>
                  </li>
                ))}
              </ol>
              <button className="subtle" onClick={() => setInfo('help')}>
                <HelpCircle size={17} />
                Need help applying?
              </button>
            </aside>
            <div className="panel form-panel">
              <div className="row spread">
                <h2 tabIndex={-1} ref={heading}>
                  {steps[step]}
                </h2>
                <span className="step">
                  Step {step + 1} of {steps.length}
                </span>
              </div>
              <p className="lede">{hints[step]}</p>
              {step === 1 && (
                <p className="notice">
                  We use these answers and the district scenarios to prioritize human review. No one is
                  automatically rejected.{' '}
                  <button className="link" type="button" onClick={() => setInfo('review')}>
                    How we review
                  </button>
                </p>
              )}
              {session.demo && step === 0 && (
                <p className="demo-note">
                  Demo only. Use fictional details.{' '}
                  <a href="/sample.pdf" download>
                    Get a sample PDF
                  </a>
                </p>
              )}
              {loadingError ? (
                <>
                  <ErrorMessage text={loadingError} />
                  <button className="secondary" onClick={() => location.reload()}>
                    Retry
                  </button>
                </>
              ) : !questions ? (
                <Busy />
              ) : (
                <form onSubmit={next} key={step}>
                  <fieldset className="step-fields" disabled={busy}>
                    {step === 0 && (
                      <div className="contact">
                        {contact('name', 'Full name', 'Enter your full name')}
                        <div className="form-pair">
                          {contact('email', 'Email address', 'you@example.com')}
                          {contact('phone', 'Phone number', '(555) 123-4567')}
                        </div>
                        <Upload
                          file={file}
                          change={(f) => {
                            setFile(f)
                            change({})
                          }}
                        />
                      </div>
                    )}
                    {(step === 1 || step === 2) &&
                      questions.questions
                        .filter((q) => q.group === steps[step])
                        .map((q, i) => (
                          <fieldset key={q.id} className="question">
                            <legend>
                              {i + 1}. {q.prompt}
                            </legend>
                            {q.options.map((opt, j) => (
                              <label className="option" key={j}>
                                <input
                                  type="radio"
                                  name={q.id}
                                  value={j}
                                  required
                                  checked={values.answers[q.id] === j}
                                  onChange={() => change({ answers: { ...values.answers, [q.id]: j } })}
                                />
                                {opt.label}
                              </label>
                            ))}
                          </fieldset>
                        ))}
                    {step === 3 &&
                      questions.writtenPrompts.map((q) => (
                        <label className="field sample" key={q.id}>
                          <b>{q.title}</b>
                          <span>{q.prompt}</span>
                          <textarea
                            name={q.id}
                            required
                            rows={5}
                            maxLength={1500}
                            value={values.written[q.id] ?? ''}
                            placeholder="Write your response…"
                            onChange={(e) =>
                              change({ written: { ...values.written, [q.id]: e.target.value } })
                            }
                          />
                          <small>{values.written[q.id]?.length ?? 0} / 1,500 characters</small>
                        </label>
                      ))}
                    {final && (
                      <>
                        <Preview title={steps[0]} edit={() => go(0)}>
                          <p>
                            {values.name}
                            <br />
                            {values.email}
                            <br />
                            {values.phone}
                          </p>
                          <span className="row">
                            <FileText size={16} />
                            {file?.name}
                          </span>
                        </Preview>
                        {[1, 2].map((n) => (
                          <Preview key={n} title={steps[n]} edit={() => go(n)}>
                            {questions.questions
                              .filter((q) => q.group === steps[n])
                              .map((q) => (
                                <p key={q.id}>
                                  <b>{q.title}</b>
                                  <br />
                                  {q.options[values.answers[q.id]].label}
                                </p>
                              ))}
                          </Preview>
                        ))}
                        <Preview title={steps[3]} edit={() => go(3)}>
                          {questions.writtenPrompts.map((q) => (
                            <p key={q.id}>
                              <b>{q.title}</b>
                              <br />
                              {values.written[q.id]}
                            </p>
                          ))}
                        </Preview>
                        <p className="notice">
                          Fixed points for the eight multiple-choice answers help set review order. A person
                          makes the hiring decision.{' '}
                          <button className="link" type="button" onClick={() => setInfo('review')}>
                            How we use your information
                          </button>
                        </p>
                        <label className="check">
                          <input
                            type="checkbox"
                            required
                            checked={values.consent}
                            onChange={(e) => change({ consent: e.target.checked })}
                          />
                          I confirm my information is accurate and agree to StoryBridge storing and reviewing
                          it for hiring.
                        </label>
                      </>
                    )}
                  </fieldset>
                  <ErrorMessage text={error} />
                  <div className="form-bottom row spread">
                    {step === 0 ? (
                      <span className="secure">
                        <ShieldCheck size={17} />
                        For the hiring team only
                      </span>
                    ) : (
                      <button type="button" className="subtle" disabled={busy} onClick={() => go(step - 1)}>
                        <ArrowLeft size={17} />
                        Back
                      </button>
                    )}
                    <button className="primary" disabled={busy}>
                      {busy
                        ? 'Submitting…'
                        : final
                          ? 'Submit application'
                          : editing
                            ? 'Back to review'
                            : 'Continue'}
                      <ArrowRight size={17} />
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </main>
      <footer className="wrap">
        <span>© {new Date().getFullYear()} StoryBridge</span>
        <button className="subtle" onClick={() => setInfo('review')}>
          Privacy & review process
        </button>
        <button className="subtle" onClick={() => setInfo('help')}>
          Application help
        </button>
      </footer>
      {info && <Info page={info} close={() => setInfo(undefined)} />}
    </>
  )
}
