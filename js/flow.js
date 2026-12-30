// Each snapshot closes one interval. Market revaluation never enters cash flow.
// Old records may only contain a rounded average cost. Never infer a
// purchase from the latest quote, even if the current holding is new.
export function estimatedPurchase(qty, cost, oldQty, oldCost) {
  if (!(qty > oldQty && cost > 0) || (oldQty && !oldCost)) return null
  const difference = Math.round(qty * cost - oldQty * (oldCost || 0))
  return difference > 0 ? difference : null
}

export function purchaseSummary(previous, current, onlyKind) {
  let estimated = false, quantityFell = false
  let bought = 0
  for (const [kind, key, qty] of [['gold', 'name', 'chi'], ['stocks', 'symbol', 'qty']]) {
    if (onlyKind && onlyKind !== kind) continue
    const old = [...(previous?.[kind] || [])]
    for (const row of current[kind] || []) {
      const index = old.findIndex(r => r[key] === row[key])
      const base = index < 0 ? null : old.splice(index, 1)[0]
      const oldQty = base?.[qty] || 0
      if (row[qty] < oldQty) quantityFell = true
      if (row[qty] <= oldQty) continue
      const amount = row.paid || estimatedPurchase(row[qty], row.cost, oldQty, base?.cost)
      if (amount == null) return { bought:null, estimated:false, quantityFell }
      if (!row.paid) estimated = true
      bought += amount
    }
    if (old.some(r => r[qty] > 0)) quantityFell = true
  }
  return { bought, estimated, quantityFell }
}

export function interval(previous, current) {
  const f = current.flow || {}
  const notes = f.notes || []
  const income = f.incomes?.length ? f.incomes.reduce((n, r) => n + r.amount, 0) : null
  const { bought, estimated, quantityFell } = purchaseSummary(previous, current)
  const cash = s => (s.cash || []).reduce((n, r) => n + r.amount, 0)
  const opening = previous ? cash(previous) : null
  const saved = previous && bought != null ? cash(current) - opening + bought : null
  const spent = saved == null || income == null ? null : income - saved
  return { opening, bought, estimated, quantityFell, income, spent, saved: spent == null ? null : saved, notes }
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
    row.estimated ||= part.estimated
    row.quantityFell ||= part.quantityFell
    row.missingPurchase ||= part.bought == null && !!snaps[i - 1]
    row.notes.push(...part.notes)
    row.records.push(s)
    months.set(month, row)
  })
  return [...months.values()].sort((a,b) => a.month.localeCompare(b.month))
}

// A dated point uses the immediately preceding balance, even outside the filter.
export function recordFlows(snaps, first, last) {
  return snaps.flatMap((s, i) => {
    if (!s.flow) return []
    const month = s.flow.month || s.date.slice(0, 7)
    if (month < first || month > last) return []
    const part = interval(snaps[i-1], s)
    return [{ ...part, date:s.date, month, records:[s], missingPurchase:!!i && part.bought == null }]
  })
}
