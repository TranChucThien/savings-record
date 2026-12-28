// Each snapshot closes one interval. Market revaluation never enters cash flow.
export function purchases(previous, current, onlyKind) {
  let bought = 0
  for (const [kind, key, qty] of [['gold', 'name', 'chi'], ['stocks', 'symbol', 'qty']]) {
    if (onlyKind && onlyKind !== kind) continue
    const old = [...(previous?.[kind] || [])]
    for (const row of current[kind] || []) {
      const index = old.findIndex(r => r[key] === row[key])
      const base = index < 0 ? null : old.splice(index, 1)[0]
      const change = row[qty] - (base?.[qty] || 0)
      if (change > 0) bought += row.paid || Math.round(change * row.price)
    }
  }
  return bought
}

export function interval(previous, current) {
  const f = current.flow || {}
  const notes = f.notes || []
  const income = f.incomes?.length ? f.incomes.reduce((n, r) => n + r.amount, 0) : null
  const bought = purchases(previous, current)
  const cash = s => (s.cash || []).reduce((n, r) => n + r.amount, 0)
  const opening = previous ? cash(previous) : null
  const saved = previous ? cash(current) - opening + bought : null
  const spent = saved == null || income == null ? null : income - saved
  return { opening, bought, income, spent, saved: spent == null ? null : saved, notes }
}

export function monthly(snaps) {
  const months = new Map()
  snaps.forEach((s, i) => {
    if (!s.flow) return
    const month = s.flow.month || s.date.slice(0, 7)
    const row = months.get(month) || { month, income: 0, spent: 0, saved: 0, notes: [], records: [] }
    const part = interval(snaps[i - 1], s)
    for (const key of ['income', 'spent', 'saved']) {
      row[key] = row[key] == null || part[key] == null ? null : row[key] + part[key]
    }
    row.notes.push(...part.notes)
    row.records.push(s)
    months.set(month, row)
  })
  return [...months.values()].sort((a,b) => a.month.localeCompare(b.month))
}
