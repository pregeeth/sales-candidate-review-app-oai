import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Download,
  Eye,
  EyeOff,
  FileText,
  Inbox,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  UserRound,
} from 'lucide-react'
import type { Decision, Detail, Summary, Tier } from '../shared/types.ts'
import { decisions } from '../shared/types.ts'
import {
  Busy,
  Dialog,
  ErrorMessage,
  Header,
  errorMessage,
  request,
  roleTitle,
  tiers,
  useLeaveWarning,
} from './common'
import type { Rubric, Session } from './common'
import { nextPending } from './queue'

const categories = Object.keys(tiers) as Tier[]
const descriptions = { A: 'Review first', B: 'Review after A', N: 'Check for missed evidence' }
function date(value: string, time = false) {
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(time ? { hour: 'numeric', minute: '2-digit' } : {}),
  })
}
function Badge({ tier }: { tier: Tier }) {
  return <span className={'badge tier-' + tier}>{tiers[tier]}</span>
}
function Policy({ rubric, close }: { rubric: Rubric; close: () => void }) {
  return (
    <Dialog title="Sales review rubric" onClose={close}>
      <p>Version {rubric.rubricVersion} · 100 possible points</p>
      <p>
        Use this provisional score to order your review. Verify the evidence before you decide. StoryBridge
        has not yet validated these weights against sales performance.
      </p>
      {categories.map((t) => (
        <div key={t} className="policy-tier">
          <Badge tier={t} />
          <span>{rubric.tierRules[t]}</span>
        </div>
      ))}
      <h3>Scoring guide</h3>
      <p>
        Sales experience and district scenarios each contribute 50 points. Choose a criterion to see how each
        answer earns points.
      </p>
      {rubric.questions.map((q) => (
        <details key={q.id} className="criterion">
          <summary>
            <span>{q.title}</span>
            <b>{q.weight} pts</b>
            <ChevronDown size={16} />
          </summary>
          <p>{q.prompt}</p>
          {q.options.map((o, i) => (
            <div className="anchor" key={i}>
              <b>{o.points}</b>
              <span>
                {o.label}
                <small>{o.reason}</small>
              </span>
            </div>
          ))}
          <p>
            <b>Ask in the interview</b>
            <br />
            {q.verify}
          </p>
        </details>
      ))}
      <h3>Human review</h3>
      <p>
        Read the sale example and district reply. Look for personal ownership, a measurable result and a
        practical next step for counselors. Check the résumé for corroboration or transferable evidence.
        Personal details and free text receive no points.
      </p>
      <h3>Research behind the questions</h3>
      <ul>
        {rubric.researchSources.map((s) => (
          <li key={s.url}>
            <a href={s.url} target="_blank" rel="noreferrer">
              {s.title}
            </a>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}

type ReviewProps = {
  id: string
  saved: (result: Detail) => void
  dirty: (value: boolean) => void
  nextId?: string
  go: (id?: string) => void
}
function ReviewPage({ id, saved, dirty, nextId, go }: ReviewProps) {
  const [reveal, setReveal] = useState(false)
  const [detail, setDetail] = useState<Detail>()
  const [problem, setProblem] = useState('')
  const [tier, setTier] = useState<Tier>('A')
  const [decision, setDecision] = useState<Decision>('Pending')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [posting, setPosting] = useState(false)
  const [done, setDone] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const [view, setView] = useState<'work' | 'score' | 'history'>('work')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    let active = true
    request<Detail>('applications/' + id)
      .then((data) => {
        if (!active) return
        setTier(data.tier)
        setDecision(data.decision)
        setDetail(data)
      })
      .catch((e) => {
        if (active) setProblem(errorMessage(e))
      })
    return () => {
      active = false
    }
  }, [id])
  useEffect(() => {
    if (detail && !done) heading.current?.focus({ preventScroll: true })
  }, [detail])
  function touched() {
    dirty(true)
    setDone(false)
    setError('')
  }
  async function save() {
    if (!detail || posting) return
    if (!note.trim()) return setError('Add a job-related reason for your review.')
    setError('')
    setPosting(true)
    try {
      const updated = await request<Detail>('applications/' + id + '/reviews', {
        tier,
        decision,
        note,
        revision: detail.revision,
      })
      setDetail(updated)
      saved(updated)
      setNote('')
      setDone(true)
      dirty(false)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setPosting(false)
    }
  }
  async function download() {
    setDownloadError('')
    setDownloading(true)
    try {
      const res = await fetch('/api/applications/' + id + '/resume')
      if (res.status === 401) window.dispatchEvent(new Event('signed-out'))
      if (!res.ok) throw new Error('Could not download the résumé. Try again.')
      const url = URL.createObjectURL(await res.blob())
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'Resume-' + detail?.reference + '.pdf'
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch (e) {
      setDownloadError(errorMessage(e))
    } finally {
      setDownloading(false)
    }
  }
  if (problem)
    return (
      <>
        <button className="link" onClick={() => go()}>
          Back to applications
        </button>
        <ErrorMessage text={problem} />
      </>
    )
  if (!detail) return <Busy />
  const { assessment, questionnaire } = detail
  return (
    <>
      <div className="row spread review-nav">
        <button className="subtle" disabled={posting} onClick={() => go()}>
          <ArrowLeft size={17} />
          All applications
        </button>
        {nextId && (
          <button className="link" disabled={posting} onClick={() => go(nextId)}>
            Next pending <ChevronRight size={16} />
          </button>
        )}
      </div>
      <div className="review-layout">
        <div>
          <section className="panel profile">
            <div className="row spread">
              <div>
                <h1 ref={heading} tabIndex={-1}>
                  {reveal ? detail.name : detail.reference}
                </h1>
                <small>
                  {reveal ? detail.reference + ' · ' : ''}Applied {date(detail.createdAt)}
                </small>
              </div>
              <button className="secondary small" onClick={() => setReveal(!reveal)}>
                {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
                {reveal ? 'Hide identity' : 'Show identity'}
              </button>
            </div>
            {reveal ? (
              <>
                <div className="row contact-info">
                  <a className="link" href={'mailto:' + encodeURIComponent(detail.email).replace('%40', '@')}>
                    <Mail size={16} />
                    {detail.email}
                  </a>
                  {detail.phone && <span>{detail.phone}</span>}
                </div>
                <div className="row resume-row">
                  <FileText size={19} />
                  <span>{detail.resumeName}</span>
                  <button type="button" className="link" onClick={download} disabled={downloading}>
                    <Download size={16} />
                    Download PDF
                  </button>
                </div>
                <ErrorMessage text={downloadError} />
              </>
            ) : (
              <p className="privacy-hint">
                Show identity to see contact details and download the résumé. Written answers may contain
                identifying details.
              </p>
            )}
          </section>
          <section className="panel evidence">
            <div className="tabs">
              <button aria-pressed={view === 'work'} onClick={() => setView('work')}>
                Work samples
              </button>
              <button aria-pressed={view === 'score'} onClick={() => setView('score')}>
                Score details
              </button>
              <button aria-pressed={view === 'history'} onClick={() => setView('history')}>
                History ({detail.reviews.length})
              </button>
            </div>
            {view === 'work' &&
              questionnaire.writtenPrompts.map((q, i) => (
                <article key={q.id}>
                  <h2>{q.title}</h2>
                  <p>{q.prompt}</p>
                  <div className="answer">{detail.written[q.id]}</div>
                  <p className="guidance">
                    <b>Check for </b>
                    {i === 0
                      ? 'personal responsibility, an obstacle and a credible result.'
                      : 'attention to counselor workload, a fair comparison and one concrete next step.'}
                  </p>
                </article>
              ))}
            {view === 'score' && (
              <div className="breakdown">
                <p>
                  Rubric {detail.rubricVersion} · {assessment.score} of 100 points. Sales experience is
                  self-reported. Open a row for the answer and an interview question.
                </p>
                {questionnaire.questions.map((q) => {
                  const mark = assessment.breakdown.find((item) => item.id === q.id)!
                  return (
                    <details className="criterion" key={q.id}>
                      <summary>
                        <span>{q.title}</span>
                        <b>
                          {mark.points} / {q.weight}
                        </b>
                        <ChevronDown size={16} />
                      </summary>
                      <p>{q.prompt}</p>
                      <div className="answer">{q.options[detail.answers[q.id]].label}</div>
                      <p>
                        <b>Reason</b>
                        <br />
                        {mark.reason}
                      </p>
                      <p>
                        <b>Ask in the interview</b>
                        <br />
                        {q.verify}
                      </p>
                    </details>
                  )
                })}
              </div>
            )}
            {view === 'history' && (
              <div className="history">
                {detail.reviews.map((r) => (
                  <article key={r.revision}>
                    <div className="row">
                      <Badge tier={r.tier} />
                      <b>{r.decision}</b>
                    </div>
                    <p className="record">{r.note}</p>
                    <small>
                      {r.reviewer} · {date(r.createdAt, true)}
                    </small>
                  </article>
                ))}
                <article>
                  <div className="row">
                    <Badge tier={assessment.tier} />
                    Original recommendation
                  </div>
                  <p>{assessment.explanation}</p>
                  <small>
                    Rubric {detail.rubricVersion} · {date(detail.createdAt, true)}
                  </small>
                </article>
              </div>
            )}
          </section>
        </div>
        <div className="review-side">
          <section className="panel result">
            <h2>Suggested priority</h2>
            <div className="row spread">
              <Badge tier={assessment.tier} />
              <b>{detail.score} / 100</b>
            </div>
            <p>{assessment.explanation}</p>
            <button
              className="link"
              onClick={() => {
                setView('score')
                document.querySelector('.evidence')?.scrollIntoView({ block: 'start' })
              }}
            >
              View score details <ArrowUpRight size={16} />
            </button>
          </section>
          <form
            className="panel review-form"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <h2>Your review</h2>
            <fieldset disabled={posting}>
              <label className="field">
                Priority
                <select
                  value={tier}
                  onChange={(e) => {
                    setTier(e.target.value as Tier)
                    touched()
                  }}
                >
                  {categories.map((t) => (
                    <option value={t} key={t}>
                      {tiers[t]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Decision
                <select
                  value={decision}
                  onChange={(e) => {
                    setDecision(e.target.value as Decision)
                    touched()
                  }}
                >
                  {decisions.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                Review note
                <textarea
                  rows={4}
                  maxLength={2000}
                  required
                  placeholder={
                    tier !== detail.suggestedTier
                      ? 'What evidence supports changing the tier?'
                      : 'What evidence supports your decision?'
                  }
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value)
                    touched()
                  }}
                />
              </label>
              <ErrorMessage text={error} />
              {done && (
                <div role="status" className="saved row">
                  <CircleCheck size={17} />
                  Review saved to history
                </div>
              )}
              <button className="primary">
                {posting ? 'Saving…' : 'Save review'}
                <Check size={17} />
              </button>
              <small>Saving does not contact the applicant.</small>
            </fieldset>
          </form>
        </div>
      </div>
    </>
  )
}
const pageSize = 12
export default function Admin({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [applications, setApplications] = useState<Summary[]>([])
  const [rubric, setRubric] = useState<Rubric>()
  const [policy, setPolicy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reveal, setReveal] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Tier | 'All'>('All')
  const [decision, setDecision] = useState<Decision | 'All'>('All')
  const [sort, setSort] = useState('priority')
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<string>()
  const [dirty, setDirty] = useState(false)
  useLeaveWarning(dirty)
  const load = useCallback(async () => {
    setError('')
    setLoading(true)
    try {
      const [list, rules] = await Promise.all([
        request<{ applications: Summary[] }>('applications'),
        request<Rubric>('rubric'),
      ])
      setApplications(list.applications)
      const ref = new URLSearchParams(location.search).get('ref')
      if (ref && session.demo) {
        setSelected(list.applications.find((a) => a.reference === ref)?.id)
        history.replaceState(null, '', '/admin')
      }
      setRubric(rules)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [session.demo])
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    setPage(0)
  }, [search, filter, decision, sort])
  function safeToLeave() {
    return !dirty || confirm('Discard the unsaved changes to this review?')
  }
  async function logout() {
    if (!safeToLeave()) return
    try {
      await request('logout', {})
      onLogout()
    } catch (e) {
      setError(errorMessage(e))
    }
  }
  function go(id?: string) {
    if (!safeToLeave()) return
    setDirty(false)
    setSelected(id)
    window.scrollTo(0, 0)
    if (!id) void load()
  }
  function toggle() {
    setReveal(!reveal)
    setSearch('')
  }
  const query = search.trim().toLowerCase()
  const sorted = applications
    .filter(
      (a) =>
        (filter === 'All' || a.tier === filter) &&
        (decision === 'All' || a.decision === decision) &&
        (a.reference.toLowerCase().includes(query) ||
          (reveal && (a.name + ' ' + a.email).toLowerCase().includes(query))),
    )
    .sort((a, b) => {
      if (sort === 'newest') return b.createdAt.localeCompare(a.createdAt)
      if (sort === 'score') return b.score - a.score
      return (
        categories.indexOf(a.tier) - categories.indexOf(b.tier) ||
        b.score - a.score ||
        a.createdAt.localeCompare(b.createdAt)
      )
    })
  const nextId = nextPending(sorted, selected)
  const last = Math.max(0, Math.ceil(sorted.length / pageSize) - 1)
  const current = Math.min(last, page)
  const pending = applications.filter((a) => a.decision === 'Pending').length
  return (
    <>
      <Header admin>
        <a className="subtle" href="/" target="_blank" rel="noreferrer">
          Application <ArrowUpRight size={15} />
        </a>
        {rubric && (
          <button className="subtle" onClick={() => setPolicy(true)}>
            <BookOpen size={16} />
            Rubric
          </button>
        )}
        <button className="secondary small" onClick={logout} title={'Signed in as ' + session.username}>
          <LogOut size={15} />
          Sign out
        </button>
      </Header>
      <main className="wrap admin">
        {session.demo && (
          <p className="demo-note">
            Local demo · Fictional applications only. Changes reset on server restart.
          </p>
        )}
        <ErrorMessage text={error} />
        {selected ? (
          <ReviewPage
            key={selected}
            id={selected}
            go={go}
            nextId={nextId}
            dirty={setDirty}
            saved={(detail) => setApplications((list) => list.map((a) => (a.id === detail.id ? detail : a)))}
          />
        ) : (
          <>
            <div className="row spread queue-heading">
              <div>
                <h1>Applications</h1>
                <p>
                  {roleTitle} · {pending} pending review
                </p>
              </div>
              <button className="primary" disabled={!nextId || loading} onClick={() => go(nextId)}>
                Review next <ChevronRight size={18} />
              </button>
            </div>
            <div className="tier-cards" aria-label="Filter by tier">
              {(['All', ...categories] as const).map((t) => (
                <button key={t} aria-pressed={filter === t} onClick={() => setFilter(t)}>
                  <span className="row spread">
                    {t === 'All' ? <b>All applicants</b> : <Badge tier={t} />}
                    <strong>
                      {t === 'All' ? applications.length : applications.filter((a) => a.tier === t).length}
                    </strong>
                  </span>
                  <small>{t === 'All' ? 'Every review status' : descriptions[t]}</small>
                </button>
              ))}
            </div>
            <section className="panel queue" aria-label="Application list">
              <div className="tools">
                <label className="search">
                  <Search size={17} />
                  <input
                    type="search"
                    aria-label="Search applications"
                    placeholder={reveal ? 'Search names, emails or IDs' : 'Search applicant IDs'}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <button className="secondary small" onClick={toggle}>
                  {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
                  {reveal ? 'Hide names' : 'Show names'}
                </button>
                <select
                  aria-label="Filter by decision"
                  value={decision}
                  onChange={(e) => setDecision(e.target.value as Decision | 'All')}
                >
                  <option value="All">All decisions</option>
                  {decisions.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
                <select aria-label="Sort applications" value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="priority">Priority order</option>
                  <option value="score">Highest score</option>
                  <option value="newest">Newest first</option>
                </select>
                <button className="icon" onClick={load} disabled={loading} aria-label="Refresh applications">
                  <RefreshCw size={17} />
                </button>
              </div>
              {loading ? (
                <Busy />
              ) : error ? (
                <div className="empty">
                  <button className="secondary" onClick={load}>
                    Retry
                  </button>
                </div>
              ) : !sorted.length ? (
                <div className="empty">
                  <Inbox size={30} />
                  <h2>{applications.length ? 'No matches' : 'No applications yet'}</h2>
                  {applications.length ? (
                    <button
                      className="link"
                      onClick={() => {
                        setDecision('All')
                        setSearch('')
                        setFilter('All')
                      }}
                    >
                      Clear filters
                    </button>
                  ) : (
                    <a className="link" href="/" target="_blank" rel="noreferrer">
                      Open the application <ArrowUpRight size={16} />
                    </a>
                  )}
                </div>
              ) : (
                <>
                  <div className="queue-row column-head" aria-hidden="true">
                    <span>Applicant</span>
                    <span>Priority</span>
                    <span>Score</span>
                    <span>Decision</span>
                    <span>Applied</span>
                  </div>
                  {sorted.slice(current * pageSize, (current + 1) * pageSize).map((a) => (
                    <button className="queue-row applicant" key={a.id} onClick={() => go(a.id)}>
                      <span className="row name">
                        <span className="avatar">
                          <UserRound size={16} />
                        </span>
                        <span>{reveal ? a.name : a.reference}</span>
                      </span>
                      <span>
                        <Badge tier={a.tier} />
                        {a.tier !== a.suggestedTier && <small className="override">Edited</small>}
                      </span>
                      <span className="score">
                        {a.score}
                        <small> / 100</small>
                      </span>
                      <span className="decision">
                        <i className={a.decision} />
                        {a.decision}
                      </span>
                      <span className="applied">{date(a.createdAt)}</span>
                      <ChevronRight size={17} />
                    </button>
                  ))}
                  <div className="row spread paging">
                    <span>
                      {sorted.length} {sorted.length === 1 ? 'application' : 'applications'}
                    </span>
                    {last > 0 && (
                      <span className="row">
                        <button
                          className="icon"
                          onClick={() => setPage(current - 1)}
                          disabled={!current}
                          aria-label="Previous page"
                        >
                          <ChevronLeft size={18} />
                        </button>
                        {current + 1} of {last + 1}
                        <button
                          className="icon"
                          onClick={() => setPage(current + 1)}
                          disabled={current === last}
                          aria-label="Next page"
                        >
                          <ChevronRight size={18} />
                        </button>
                      </span>
                    )}
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </main>
      {policy && rubric && <Policy rubric={rubric} close={() => setPolicy(false)} />}
    </>
  )
}
