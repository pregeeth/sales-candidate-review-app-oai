import type { Tier } from './types.ts'

// Preserve historical results. Change the version whenever items, option order or rules change.
export const rubricVersion = '1.0.0'

export type Question = {
  id: string
  group: string
  title: string
  prompt: string
  weight: number
  options: { label: string; points: number; reason: string }[]
  verify: string
}

export const questions: Question[] = [
  {
    id: 'closing',
    group: 'Sales experience',
    title: 'Closing new business',
    prompt: 'Which best describes your role in a paid sale to a new organization, in any sector?',
    weight: 16,
    options: [
      {
        label: 'I haven’t worked on a paid new customer sale yet.',
        points: 0,
        reason: 'No paid new customer sale reported. Look for equivalent ownership in the written example.',
      },
      {
        label: 'I supported a sale that someone else closed.',
        points: 6,
        reason: 'Reports contributing to a sale. Closing responsibility sat with a teammate.',
      },
      {
        label: 'I shared responsibility for negotiations and getting a signed agreement.',
        points: 12,
        reason: 'Reports shared responsibility for negotiating and closing a contract.',
      },
      {
        label: 'I led the sale from discovery through negotiation and signature.',
        points: 16,
        reason: 'Reports owning a full sales cycle through signature.',
      },
    ],
    verify: 'Who owned the final objection and what did you do to get the agreement signed?',
  },
  {
    id: 'pipeline',
    group: 'Sales experience',
    title: 'Building a pipeline',
    prompt:
      'Starting without assigned leads, what have you personally generated? Count a prospect as qualified once a buyer confirms a need and a next step.',
    weight: 12,
    options: [
      {
        label: 'I haven’t sourced prospects independently yet.',
        points: 0,
        reason: 'Independent sourcing remains unverified.',
      },
      {
        label: 'I opened conversations that had yet to qualify.',
        points: 5,
        reason: 'Reports generating interest. Ask how the candidate tested buyer commitment.',
      },
      {
        label: 'I repeatedly generated qualified prospects with a process I could reuse.',
        points: 12,
        reason: 'Reports a repeatable way to create qualified opportunities without assigned leads.',
      },
      {
        label: 'I generated qualified prospects in one campaign or introduction.',
        points: 9,
        reason: 'Reports creating qualified opportunities in one effort. Verify repeatability.',
      },
    ],
    verify:
      'How did you choose accounts, and how many went from first contact to a buyer-confirmed next step?',
  },
  {
    id: 'results',
    group: 'Sales experience',
    title: 'Results against goals',
    prompt:
      'What is your strongest result against a new business goal set in advance? Count revenue or customer wins, including founder targets.',
    weight: 12,
    options: [
      {
        label: 'I haven’t worked toward a measured new business goal yet.',
        points: 0,
        reason: 'No measured new business goal reported. Look for other evidence of delivery.',
      },
      {
        label: 'I contributed to a team target or worked toward a personal target I missed.',
        points: 5,
        reason: 'Reports working toward a goal. Individual attainment is unclear or below target.',
      },
      {
        label: 'I met or exceeded my own goal in one period.',
        points: 8,
        reason: 'Reports achieving an individual goal once. Confirm target scope and result.',
      },
      {
        label: 'I met or exceeded my own goal in two or more separate periods.',
        points: 12,
        reason: 'Reports repeated individual attainment. Check how the goals were set.',
      },
    ],
    verify:
      'What were your target, time window, actual result and share of the team’s contribution? Ranges are fine.',
  },
  {
    id: 'buying',
    group: 'Sales experience',
    title: 'Complex purchasing',
    prompt:
      'Which approval process have you helped a buyer complete? School districts and other organizations count equally.',
    weight: 10,
    options: [
      {
        label: 'I haven’t taken part in a buyer’s approval process yet.',
        points: 0,
        reason: 'No purchasing experience reported. Check the scenario responses for transferable judgment.',
      },
      {
        label: 'I worked directly with one person who could authorize a purchase.',
        points: 4,
        reason: 'Reports experience with a single decision maker.',
      },
      {
        label: 'I coordinated users, a budget owner and formal purchasing or technical review.',
        points: 10,
        reason: 'Reports coordinating user needs, spending authority and formal review.',
      },
      {
        label: 'I brought users and the budget owner together to agree on a purchase.',
        points: 7,
        reason: 'Reports aligning users with the budget owner. Formal review experience is unclear.',
      },
    ],
    verify: 'Describe a stalled approval. Who could stop the purchase, and how did you resolve the delay?',
  },
  {
    id: 'discovery',
    group: 'District scenarios',
    title: 'Counselor discovery',
    prompt:
      'A counselor says, “We already have a schoolwide SEL curriculum, but small groups are hard to sustain.” What would you ask first?',
    weight: 12,
    options: [
      {
        label: 'Which group needs more support, and what would success look like?',
        points: 8,
        reason: 'Explores the need and goal. The source of the workload is still unclear.',
      },
      {
        label: 'Walk me through one group, from planning to teacher follow-up. Where does it break down?',
        points: 12,
        reason: 'Looks for the barrier in the actual Tier 2 workflow before proposing a solution.',
      },
      {
        label: 'Which topics are missing, and could I show you a sample lesson?',
        points: 4,
        reason: 'Tests for a content gap before establishing why delivery is difficult.',
      },
      {
        label: 'When does the current curriculum renew, and who owns that budget?',
        points: 0,
        reason: 'Explores a replacement sale before understanding the targeted support need.',
      },
    ],
    verify:
      'How would you show where a personalized small-group lesson fits alongside the district’s existing curriculum?',
  },
  {
    id: 'procurement',
    group: 'District scenarios',
    title: 'District approvals',
    prompt:
      'A principal wants a pilot next week. The district’s budget deadline is near and nobody has confirmed the student data review. What comes first?',
    weight: 14,
    options: [
      {
        label: 'Reserve the pilot dates and plan to request district review once the roster is ready.',
        points: 0,
        reason: 'Defers review until roster preparation and leaves the funding deadline unresolved.',
      },
      {
        label: 'Ask IT about privacy approval and offer a demo with fictional data while waiting.',
        points: 9,
        reason: 'Keeps student information out of the demo and starts review. Budget timing is still open.',
      },
      {
        label: 'Prepare a budget request with the principal and address data requirements after funding.',
        points: 5,
        reason: 'Addresses the budget window but delays a potential barrier to implementation.',
      },
      {
        label: 'Map privacy and funding deadlines with district owners before setting a pilot date.',
        points: 14,
        reason: 'Coordinates spending and data approvals before committing the school to a start date.',
      },
    ],
    verify: 'Who must approve the pilot and what could you demonstrate while data access is under review?',
  },
  {
    id: 'pilot',
    group: 'District scenarios',
    title: 'Pilot evidence',
    prompt:
      'Two schools completed a pilot. Counselors report less preparation time, but no one tracked student progress. A director asks if student skills improved. How do you respond?',
    weight: 14,
    options: [
      {
        label: 'Share the time feedback, explain the gap and agree on a skill measure and review date.',
        points: 14,
        reason: 'Separates staff feedback from student outcomes and proposes a way to check progress.',
      },
      {
        label: 'Gather examples of skill use from participating counselors for the director’s briefing.',
        points: 5,
        reason: 'Adds anecdotes without establishing what changed over time or clarifying the evidence gap.',
      },
      {
        label: 'Use completed lessons as a measure of student improvement in the pilot summary.',
        points: 0,
        reason:
          'Treats delivery as proof of skill growth. Check how the candidate handles unsupported claims.',
      },
      {
        label: 'Report only the staff feedback and explain why student progress is still unknown.',
        points: 9,
        reason: 'Accurately limits the claim. A plan to answer the district’s question is still missing.',
      },
    ],
    verify:
      'What could teachers check after a lesson, and how would student services use that information to decide on further support?',
  },
  {
    id: 'forecast',
    group: 'District scenarios',
    title: 'Forecast accuracy',
    prompt:
      'A director expects to buy this month. The required board vote has no date yet. How do you handle this opportunity in the sales forecast?',
    weight: 10,
    options: [
      {
        label: 'Move it to next month and schedule a check-in with the director.',
        points: 6,
        reason: 'Acknowledges the delay but assigns another date without a confirmed board schedule.',
      },
      {
        label: 'Keep it committed this month and send a signature packet to the director.',
        points: 0,
        reason: 'Treats sponsor enthusiasm as a commitment despite a missing approval.',
      },
      {
        label: 'Keep it out of committed sales and confirm the agenda deadline and owner.',
        points: 10,
        reason: 'Ties the forecast to buyer action and follows up on the blocking milestone.',
      },
      {
        label: 'Keep this month’s date and use the average close rate for this stage.',
        points: 3,
        reason: 'Uses historical rates but leaves the specific board dependency unresolved.',
      },
    ],
    verify: 'What would you record in the CRM, and what new evidence would change your forecast?',
  },
]

export const writtenPrompts: { id: string; title: string; prompt: string }[] = [
  {
    id: 'deal',
    title: 'Your part in a sale',
    prompt:
      'Briefly describe one sale or comparable project. What did you personally do, what got in the way and what changed? Include a result or range if you can. Leave out names and confidential details.',
  },
  {
    id: 'reply',
    title: 'A reply to a district',
    prompt:
      'A K–8 student services director writes, “Our counselors spend hours preparing small groups. How would we know this is worth the time?” Draft a short reply with one next step. Use fictional details only.',
  },
]

const priorityMinimums = { closing: 12, procurement: 9, pilot: 9 }
const priorityScore = 80
const considerationScore = 60

export const tierRules: Record<Tier, string> = {
  A: '80–100 points with at least 12 in closing, 9 in district approvals and 9 in pilot evidence. Review first for outreach.',
  B: '60–79 points, or 80+ with a missed Tier A minimum. Review after Tier A.',
  N: 'Below 60 points. Check for overlooked evidence before making a decision.',
}

export function evaluate(answers: Record<string, number>): {
  score: number
  tier: Tier
  explanation: string
  breakdown: { id: string; points: number; reason: string }[]
} {
  if (
    !answers ||
    typeof answers !== 'object' ||
    Array.isArray(answers) ||
    Object.keys(answers).length !== questions.length
  ) {
    throw new RangeError('Choose one answer for every sales question.')
  }

  const breakdown = questions.map(({ id, options, title }) => {
    const index = answers[id]
    const option =
      typeof index === 'number' && Number.isInteger(index) && Object.hasOwn(options, index)
        ? options[index]
        : undefined
    if (!Object.hasOwn(answers, id) || !option) {
      throw new RangeError(`Choose one listed answer for “${title}”.`)
    }
    const { points, reason } = option
    return { id, points, reason }
  })
  const score = breakdown.reduce((sum, entry) => sum + entry.points, 0)
  const awarded = new Map(breakdown.map(({ id, points }) => [id, points]))
  const gaps = Object.entries(priorityMinimums)
    .filter(([id, minimum]) => (awarded.get(id) ?? 0) < minimum)
    .map(
      ([id, minimum]) =>
        `${questions.find((item) => item.id === id)!.title} (${awarded.get(id)} earned, ${minimum} needed)`,
    )

  if (score >= priorityScore && !gaps.length) {
    return {
      score,
      breakdown,
      tier: 'A',
      explanation:
        'Meets the priority score and all three minimums. Verify the reported sales results and district reply before outreach.',
    }
  }
  if (score >= considerationScore) {
    const explanation =
      score >= priorityScore
        ? `Meets the score threshold but falls short of Tier A in ${gaps.join(', ')}. Review the written evidence.`
        : 'Within the second review range. Check the written examples for evidence the structured answers missed.'
    return { score, breakdown, tier: 'B', explanation }
  }
  return {
    score,
    breakdown,
    tier: 'N',
    explanation:
      'Below the suggested review threshold. Check the work samples and résumé for relevant experience before deciding.',
  }
}

export const researchSources: { title: string; url: string }[] = [
  {
    title: 'Verbeke et al. · Sales performance and adaptive selling',
    url: 'https://link.springer.com/article/10.1007/s11747-010-0211-8',
  },
  {
    title: 'Digital Promise · District purchasing and pilot design',
    url: 'https://digitalpromise.org/programs/edtech-procurement-framework/discover-and-decide/',
  },
  {
    title: 'ASCA · The school counselor’s role in tiered support',
    url: 'https://www.schoolcounselor.org/Standards-Positions/Position-Statements/ASCA-Position-Statements/The-School-Counselor-and-Multitiered-System-of-Sup',
  },
  { title: 'Center on PBIS · Tier 2 progress monitoring', url: 'https://www.pbis.org/pbis/tier-2' },
  {
    title: 'OPM · Situational judgment tests',
    url: 'https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/situational-judgment-tests/',
  },
  {
    title: 'OPM · Work samples and simulations',
    url: 'https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/work-samples-and-simulations/',
  },
  {
    title: 'OPM · Structured interviews',
    url: 'https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews/',
  },
  {
    title: 'EEOC · Employment tests and selection procedures',
    url: 'https://www.eeoc.gov/laws/guidance/employment-tests-and-selection-procedures',
  },
]
