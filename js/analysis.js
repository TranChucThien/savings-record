import { monthly, purchases } from './flow.js?v=3'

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

export function milestones(total, monthlySaving, goal) {
  const targets = new Set([300e6, 500e6, 1e9, 2e9])
  if (goal > 0) targets.add(goal)
  return [...targets].sort((a,b) => a-b).map(target => {
    const remaining = Math.max(0, target - total)
    const months = !remaining ? 0 : monthlySaving > 0 ? Math.ceil(remaining / monthlySaving) : null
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
  let start, end, goldBought = 0
  snaps.forEach((snapshot, index) => {
    if (periodOf(snapshot).slice(0, 4) !== year) return
    const previous = snaps[index - 1]
    start ??= previous || snapshot
    end = snapshot
    if (previous) goldBought += purchases(previous, snapshot, 'gold')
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
  const average = complete.length ? saved / complete.length : null
  return {
    start, end, rows, closing, average, goldBought, hasBaseline: start !== end,
    growth: closing.total - opening.total, market: closing.gain - opening.gain,
    income: aggregate(incomes, 'income'), spent: aggregate(complete, 'spent'), saved,
    incomeMonths: incomes.length, completeMonths: complete.length,
    topIncome: peak(incomes, 'income'), topSpending: peak(complete, 'spent'), topNotes: notes.slice(0, 10),
  }
}
