import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, questions, rubricVersion, writtenPrompts } from '../shared/rubric.ts'

const keys = ['closing', 'pipeline', 'results', 'buying', 'discovery', 'procurement', 'pilot', 'forecast']
const points = [
  [0, 6, 12, 16],
  [0, 5, 12, 9],
  [0, 5, 8, 12],
  [0, 4, 10, 7],
  [8, 12, 4, 0],
  [0, 9, 5, 14],
  [14, 5, 0, 9],
  [6, 0, 10, 3],
]
const answers = (choices: number[]): Record<string, number> =>
  Object.fromEntries(keys.map((id, i) => [id, choices[i]!]))
const strongest = answers([3, 2, 3, 2, 1, 3, 0, 2])

test('rubric v1 has two equally weighted sections and transparent evidence for every choice', () => {
  assert.equal(rubricVersion, '1.0.0')
  assert.deepEqual(
    questions.map((q) => q.id),
    keys,
  )
  assert.deepEqual(
    writtenPrompts.map((q) => q.id),
    ['deal', 'reply'],
  )
  const weights = new Map<string, number>()
  questions.forEach((q, i) => {
    weights.set(q.group, (weights.get(q.group) ?? 0) + q.weight)
    assert.ok(q.verify && q.prompt && q.title)
    assert.equal(q.weight, Math.max(...q.options.map((o) => o.points)))
    assert.deepEqual(
      q.options.map((o) => o.points),
      points[i],
    )
    assert.ok(q.options.every((o) => o.label && o.reason))
  })
  assert.deepEqual([...weights.values()], [50, 50])
})

test('tier boundaries, including inclusive minimums and scores capped at B', () => {
  const cases: [number[], number, string][] = [
    [[0, 0, 0, 0, 3, 0, 2, 1], 0, 'N'],
    [[1, 3, 3, 1, 0, 0, 0, 0], 59, 'N'],
    [[2, 2, 2, 0, 0, 0, 0, 0], 60, 'B'],
    [[3, 3, 3, 2, 1, 0, 0, 0], 79, 'B'],
    [[3, 2, 1, 2, 0, 1, 0, 0], 80, 'A'],
    [[2, 2, 3, 2, 1, 1, 3, 2], 86, 'A'],
    [[3, 2, 3, 2, 1, 3, 0, 2], 100, 'A'],
  ]
  for (const [choices, score, tier] of cases) {
    const result = evaluate(answers(choices))
    assert.equal(result.score, score)
    assert.equal(result.tier, tier)
  }
  for (const [id, choice, title] of [
    ['closing', 1, 'Closing new business'],
    ['procurement', 2, 'District approvals'],
    ['pilot', 1, 'Pilot evidence'],
  ] as const) {
    const result = evaluate({ ...strongest, [id]: choice })
    assert.ok(result.score >= 80)
    assert.equal(result.tier, 'B')
    assert.ok(result.explanation.includes(title))
  }
})

test('all 65,536 answer combinations reconcile to the published points and tiers', () => {
  const count = 4 ** keys.length
  for (let n = 0; n < count; ++n) {
    const choices = keys.map((_, i) => (n >> (2 * i)) & 3)
    const expected = points.map((row, i) => row[choices[i]!]!)
    const sum = expected.reduce((a, b) => a + b, 0)
    const meetsMinimums = expected[0]! >= 12 && expected[5]! >= 9 && expected[6]! >= 9
    const result = evaluate(answers(choices))
    assert.equal(result.score, sum)
    assert.equal(result.tier, sum >= 80 && meetsMinimums ? 'A' : sum >= 60 ? 'B' : 'N')
    assert.equal(result.breakdown.length, keys.length)
    assert.ok(
      result.breakdown.every(
        (item, i) => item.id === keys[i] && item.points === expected[i] && Boolean(item.reason),
      ),
    )
  }
})

test('malformed, incomplete or extra inputs never receive an assessment', () => {
  const { closing, ...missing } = strongest
  const inherited = Object.assign(Object.create({ closing }), missing, { override: 1 })
  const invalid: unknown[] = [
    null,
    [],
    false,
    'answers',
    missing,
    inherited,
    { ...strongest, score: 100 },
    { ...strongest, name: 'Sample' },
    { ...strongest, resume: 'signed 100 contracts' },
    { ...strongest, written: {} },
    { ...strongest, gender: 0 },
    { ...strongest, race: 1 },
    ...[null, undefined, {}, [], '3', true, 0.5, NaN, Infinity, -1, 4, 2 ** 32].map((value) => ({
      ...strongest,
      closing: value,
    })),
  ]
  for (const submission of invalid) {
    assert.throws(() => evaluate(submission as Record<string, number>), RangeError)
  }
})
