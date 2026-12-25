import type { evaluate, questions, writtenPrompts } from './rubric.ts'

export type Tier = 'A' | 'B' | 'N'
export const decisions = ['Pending', 'Interview', 'Hold', 'Decline'] as const
export type Decision = (typeof decisions)[number]
export type ApplicationInput = {
  name: string
  email: string
  phone: string
  answers: Record<string, number>
  written: Record<string, string>
  consent: boolean
}
export type ReviewInput = {
  tier: Tier
  decision: Decision
  note: string
  revision: number
}
export type Review = ReviewInput & { createdAt: string; reviewer: string }
export type Summary = {
  id: string
  reference: string
  name: string
  email: string
  createdAt: string
  score: number
  suggestedTier: Tier
  tier: Tier
  decision: Decision
  revision: number
}
export type Detail = Summary &
  ApplicationInput & {
    assessment: ReturnType<typeof evaluate>
    questionnaire: { questions: typeof questions; writtenPrompts: typeof writtenPrompts }
    rubricVersion: string
    resumeName: string
    reviews: Review[]
  }
