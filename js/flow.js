// Each snapshot closes one interval. Market revaluation never enters cash flow.
export function purchases(previous, current) {
  let bought = 0, sold = false
  for (const [kind, key, qty] of [['gold', 'name', 'chi'], ['stocks', 'symbol', 'qty']]) {
    const old = [...(previous?.[kind] || [])]
    for (const row of current[kind] || []) {
      const index = old.findIndex(r => r[key] === row[key])
      const base = index < 0 ? null : old.splice(index, 1)[0]
      const change = row[qty] - (base?.[qty] || 0)
      if (change < 0) sold = true
      if (change > 0) bought += row.paid || Math.round(change * row.price)
    }
    if (old.some(r => r[qty] > 0)) sold = true
  }
  return { bought, sold }
}

export function interval(previous, current) {
  const f = current.flow || {}
  const notes = f.notes || []
  const income = f.incomes?.length ? f.incomes.reduce((n, r) => n + r.amount, 0) : null
  const { bought, sold } = purchases(previous, current)
  const cash = s => (s.cash || []).reduce((n, r) => n + r.amount, 0)
  const opening = previous ? cash(previous) : null
  const saved = previous && (!sold || f.returned)
    ? cash(current) - opening + bought + (f.lent || 0) - (f.returned || 0) : null
  const spent = saved == null || income == null ? null : income - saved
  return { opening, bought, sold, income, spent, saved: spent == null ? null : saved, notes }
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
