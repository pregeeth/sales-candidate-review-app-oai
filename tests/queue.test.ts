import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextPending } from '../src/queue.ts'

test('next pending moves through every visible application, skips decisions and wraps once', () => {
  const rows = [
    { id: '1', decision: 'Pending' as const },
    { id: '2', decision: 'Interview' as const },
    { id: '3', decision: 'Pending' as const },
    { id: '4', decision: 'Hold' as const },
    { id: '5', decision: 'Decline' as const },
    { id: '6', decision: 'Pending' as const },
  ]
  assert.equal(nextPending(rows), '1')
  assert.equal(nextPending(rows, '1'), '3')
  assert.equal(nextPending(rows, '3'), '6')
  assert.equal(nextPending(rows, '6'), '1')
  assert.equal(nextPending(rows, 'missing'), '1')
  assert.equal(nextPending(rows.slice(0, 2), '1'), undefined)
  assert.equal(nextPending([]), undefined)
})
