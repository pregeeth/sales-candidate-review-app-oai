import type { Summary } from '../shared/types.ts'

// Follow the current filter and sort order. Skip the open application even when
// no decision has been made. Wrap once so the last record can reach the first.
export function nextPending(rows: Pick<Summary, 'id' | 'decision'>[], selected?: string) {
  const start = rows.findIndex((row) => row.id === selected)
  for (let offset = 1; offset <= rows.length; offset++) {
    const row = rows[(start + offset) % rows.length]
    if (row.id !== selected && row.decision === 'Pending') return row.id
  }
}
