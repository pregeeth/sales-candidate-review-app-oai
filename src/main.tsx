import { createRoot } from 'react-dom/client'
import { useState, useEffect } from 'react'
import { LockKeyhole, ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { Busy, ErrorMessage, Header, request, errorMessage } from './common'
import type { Session } from './common'
import Candidate from './Candidate'
import Admin from './Admin'
import '@fontsource-variable/inter'
import './styles.css'
import './admin.css'

function SignIn({
  demo,
  onLogin,
  expired,
}: {
  expired: boolean
  demo: Session['demo']
  onLogin: (username: string) => void
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  async function login(credentials: { username: string; password: string }) {
    setBusy(true)
    setError('')
    try {
      const result = await request<{ username: string }>('login', credentials)
      onLogin(result.username)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Header admin>
        <a className="link" href="/">
          <ArrowLeft size={16} /> Application
        </a>
      </Header>
      <main className="account">
        <form
          className="panel sign-in"
          onSubmit={(e) => {
            e.preventDefault()
            void login({ username, password })
          }}
        >
          <span className="symbol">
            <LockKeyhole size={23} />
          </span>
          <h1>Admin sign in</h1>
          <p className="lede">
            {expired
              ? 'Your session expired. Sign in with the same account to resume your review.'
              : 'Review sales applications for StoryBridge.'}
          </p>
          <label className="field">
            Username
            <input
              name="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              maxLength={100}
              required
            />
          </label>
          <label className="field">
            Password
            <span className="password">
              <input
                type={show ? 'text' : 'password'}
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                maxLength={256}
              />
              <button
                type="button"
                className="icon"
                aria-label={show ? 'Hide password' : 'Show password'}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          <ErrorMessage text={error} />
          <button className="primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
          {demo && (
            <div className="demo-login">
              <p>Explore with fictional applications. Changes reset when the demo server restarts.</p>
              <button type="button" disabled={busy} className="secondary" onClick={() => login(demo)}>
                Open demo dashboard
              </button>
            </div>
          )}
        </form>
      </main>
    </>
  )
}
function App() {
  const admin = location.pathname === '/admin' || location.pathname.startsWith('/admin/')
  const [expired, setExpired] = useState(false)
  const [session, setSession] = useState<Session>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (admin) document.title = 'Applicant review · StoryBridge Hiring'
    request<Session>('session')
      .then(setSession)
      .catch((e) => setError(errorMessage(e)))
    function clear() {
      setExpired(true)
      window.scrollTo(0, 0)
    }
    window.addEventListener('signed-out', clear)
    return () => window.removeEventListener('signed-out', clear)
  }, [admin])
  if (error)
    return (
      <main className="wrap">
        <ErrorMessage text={error} />
        <button className="secondary" onClick={() => location.reload()}>
          Retry
        </button>
      </main>
    )
  if (!session) return <Busy />
  if (!admin) return <Candidate session={session} />
  return (
    <>
      {(!session.username || expired) && (
        <SignIn
          expired={expired}
          demo={session.demo}
          onLogin={(username) => {
            setSession({ ...session, username })
            setExpired(false)
          }}
        />
      )}
      {session.username && (
        <div hidden={expired}>
          <Admin
            key={session.username}
            session={session}
            onLogout={() => setSession({ ...session, username: null })}
          />
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
