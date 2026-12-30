import { monthly, purchaseSummary } from './flow.js?v=9'

export const sum = (arr, f) => (arr || []).reduce((a, r) => a + f(r), 0)

export function computeTotals(s) {
  const cash = sum(s.cash, (r) => r.amount || 0)
  const gold = sum(s.gold, (r) => (r.chi || 0) * (r.price || 0))
  const stocks = sum(s.stocks, (r) => (r.qty || 0) * (r.price || 0))
  // Vốn = tiền tự bỏ vào: ngân hàng + giá vốn TB × số lượng (thiếu giá vốn → coi như bằng giá hiện tại)
  const goldCost = sum(s.gold, (r) => (r.chi || 0) * (r.cost || r.price || 0))
  const stocksCost = sum(s.stocks, (r) => (r.qty || 0) * (r.cost || r.price || 0))
  const total = cash + gold + stocks
  const capital = cash + goldCost + stocksCost
  return { cash, gold, stocks, total, goldCost, stocksCost, capital, gain: total - capital }
}

export const periodOf = s => s.flow?.month || s.date.slice(0, 7)

export const monthsBetween = (d1, d2) => {
  const [y1, m1, a1] = d1.split('-').map(Number), [y2, m2, a2] = d2.split('-').map(Number)
  return (y2 - y1) * 12 + (m2 - m1) + (a2 - a1) / 30
}

export function monthlyGrowth(first, last) {
  const span = monthsBetween(first.date, last.date)
  return span >= 0.5 ? (computeTotals(last).total - computeTotals(first).total) / span : null
}

export function milestones(total, growth, goal) {
  const targets = new Set([300e6, 500e6, 1e9, 2e9])
  if (goal > 0) targets.add(goal)
  return [...targets].sort((a,b) => a-b).map(target => {
    const remaining = Math.max(0, target - total)
    const months = !remaining ? 0 : growth > 0 ? Math.ceil(remaining / growth) : null
    return { target, remaining, months }
  })
}

export function goldPosition(snapshot) {
  const { gold, goldCost } = computeTotals(snapshot)
  const chi = sum(snapshot.gold, r => r.chi || 0)
  return {
    chi, value: gold, cost: goldCost, gain: gold - goldCost,
    price: chi ? gold / chi : null, average: chi ? goldCost / chi : null,
    performance: goldCost ? 100 * (gold - goldCost) / goldCost : null,
    recovery: gold ? Math.max(0, 100 * (goldCost - gold) / gold) : null,
  }
}

function livingCosts(row) {
  const extra = sum(row.notes, n => n.unusual ? n.amount : 0)
  const regular = row.spent == null || row.spent < extra ? null : row.spent - extra
  const [year, month] = row.month.split('-').map(Number)
  const days = new Date(year, month, 0).getDate()
  return { ...row, extra, regular, daily: regular == null ? null : regular / days }
}

// Use the selected accounting month even when a snapshot is entered the next day.
export function annualReport(snaps, year) {
  let start, end, goldBought = 0, goldEstimated = false
  snaps.forEach((snapshot, index) => {
    if (periodOf(snapshot).slice(0, 4) !== year) return
    const previous = snaps[index - 1]
    start ??= previous || snapshot
    end = snapshot
    if (previous && goldBought != null) {
      const { bought, estimated } = purchaseSummary(previous, snapshot, 'gold')
      goldBought = bought == null ? null : goldBought + bought
      goldEstimated ||= estimated
    }
  })
  if (!end) return null
  const opening = computeTotals(start), closing = computeTotals(end)
  const rows = monthly(snaps).filter(r => r.month.slice(0, 4) === year).map(livingCosts)
  const complete = rows.filter(r => r.spent != null)
  const incomes = rows.filter(r => r.income != null)
  const aggregate = (list, key) => list.length ? sum(list, r => r[key]) : null
  const peak = (list, key) => list.reduce((best, r) => !best || best[key] < r[key] ? r : best, null)
  const notes = rows.flatMap(r => r.notes.filter(n => n.unusual).map(n => ({ ...n, month: r.month })))
  notes.sort((a,b) => b.amount - a.amount)
  const saved = aggregate(complete, 'saved')
  return {
    start, end, rows, closing, goldBought, goldEstimated, hasBaseline: start !== end,
    growth: closing.total - opening.total, market: closing.gain - opening.gain,
    income: aggregate(incomes, 'income'), spent: aggregate(complete, 'spent'), saved,
    incomeMonths: incomes.length, completeMonths: complete.length,
    topIncome: peak(incomes, 'income'), topSpending: peak(complete, 'spent'), topNotes: notes.slice(0, 10),
  }
}

// Filter by the closing date but preserve the opening balance outside the range.
export function balanceHistory(snaps, first, last) {
  const snapshots = [], intervals = []
  snaps.forEach((snapshot, i) => {
    const period = periodOf(snapshot)
    if (period < first || period > last) return
    snapshots.push(snapshot)
    const previous = snaps[i-1]
    if (!previous) return
    const change = computeTotals(snapshot).capital - computeTotals(previous).capital
    intervals.push({ snapshot, previous, change })
  })
  return { snapshots, intervals }
}

// Count only increases observed between records. The first holding is a baseline.
export function goldHistory(snaps, year) {
  const purchases = [], points = []
  let quantity = 0, amount = 0
  snaps.forEach((snapshot, index) => {
    if (periodOf(snapshot).slice(0, 4) !== year) return
    points.push({ date:snapshot.date, chi:sum(snapshot.gold, r => r.chi || 0) })
    if (!index) return
    const prior = [...(snaps[index-1].gold || [])]
    for (const row of snapshot.gold || []) {
      const match = prior.findIndex(r => r.name === row.name)
      const base = match < 0 ? null : prior.splice(match, 1)[0]
      const chi = row.chi - (base?.chi || 0)
      if (!(chi > 0)) continue
      const {bought, estimated} = purchaseSummary({gold:base ? [base] : []}, {gold:[row]}, 'gold')
      purchases.push({ date:snapshot.date, name:row.name, chi, amount:bought, estimated })
      quantity += chi
      amount = amount == null || bought == null ? null : amount + bought
    }
  })
  return { points, purchases:purchases.reverse(), quantity, amount }
}
