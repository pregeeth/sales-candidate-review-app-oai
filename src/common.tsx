import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle, LoaderCircle, X } from 'lucide-react'
import type { questions, writtenPrompts, tierRules, researchSources } from '../shared/rubric.ts'
import type { Tier } from '../shared/types.ts'

export type Session = { username: string | null; demo: { username: string; password: string } | null }
export type Rubric = {
  questions: typeof questions
  writtenPrompts: typeof writtenPrompts
  tierRules: typeof tierRules
  researchSources: typeof researchSources
  rubricVersion: string
}
export type Questionnaire = {
  rubricVersion: string
  questions: (Pick<(typeof questions)[number], 'id' | 'prompt' | 'group' | 'title'> & {
    options: { label: string }[]
  })[]
  writtenPrompts: typeof writtenPrompts
}
export const tiers: Record<Tier, string> = { A: 'Tier A', B: 'Tier B', N: 'Not recommended' }
export const roleTitle = 'Founding Sales Executive'
export const support = import.meta.env.VITE_HIRING_CONTACT || 'help@thestorybridge.app'

export async function request<T>(path: string, body?: object): Promise<T> {
  const form = body instanceof FormData
  const result = await fetch(
    '/api/' + path,
    body == null
      ? {}
      : {
          method: 'POST',
          headers: form ? {} : { 'Content-Type': 'application/json' },
          body: form ? body : JSON.stringify(body),
        },
  ).catch(() => {
    throw new Error('Could not reach StoryBridge. Check your connection and try again.')
  })
  if (result.status === 204) return undefined as T
  const payload = await result.json().catch(() => {
    throw new Error('Unexpected server response. Please try again.')
  })
  if (!result.ok) {
    if (result.status === 401 && path !== 'login') {
      window.dispatchEvent(new Event('signed-out'))
      throw new Error(
        path.endsWith('/reviews')
          ? 'Your draft is here. Save again to record this review.'
          : 'Your last request was interrupted. Please try again.',
      )
    }
    throw new Error(payload.error || 'Could not complete your request. Please try again.')
  }
  return payload
}
export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.'
}
export function ErrorMessage({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="error">
      <AlertCircle size={18} />
      {text}
    </p>
  ) : null
}
export function Busy() {
  return (
    <div role="status" className="busy">
      <LoaderCircle className="spinner" size={20} /> Loading…
    </div>
  )
}
export function Header({ admin = false, children }: { admin?: boolean; children: ReactNode }) {
  return (
    <header className="topbar">
      <div className="wrap header-inner">
        <div className="lockup">
          <img width="40" height="40" src="/storybridge.svg" alt="" />
          <span>
            Story<span>Bridge</span>
          </span>
          <span className="brand-area">{admin ? 'Hiring' : 'Careers'}</span>
        </div>
        <nav aria-label="Main">{children}</nav>
      </div>
    </header>
  )
}
export function Dialog({
  title,
  children,
  onClose,
}: {
  title: string
  children: ReactNode
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="dialog-inner">
        <div className="row spread">
          <h2 id="modal-title">{title}</h2>
          <button type="button" className="icon" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function useLeaveWarning(active: boolean) {
  useEffect(() => {
    if (!active) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
}
