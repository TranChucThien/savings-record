import { interval } from './flow.js?v=9'

// Dữ liệu mẫu 12 tháng gần nhất (ngày 1 mỗi tháng) để xem thử khi không đăng nhập
const round = (v, step) => Math.round(v / step) * step
const sjcPrice = (m) => round((8.4 + m * 0.35 + Math.sin(m * 1.7) * 0.15) * 1e6, 1e4)
const ringPrice = (m) => round((8.0 + m * 0.33 + Math.sin(m * 1.7) * 0.12) * 1e6, 1e4)
const fptPrice = (m) => round((118 + m * 2.5 + Math.sin(m * 1.7) * 6) * 1000, 100)
const vnmPrice = (m) => round((66 + Math.sin(m * 1.7) * 3 - m * 0.4) * 1000, 100)

export function sampleSnapshots() {
  const now = new Date()
  const out = []
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
    const m = 11 - i // 0..11
    // Tháng 5 mua thêm 2 chỉ SJC, tháng 3 mua thêm 100 FPT → giá vốn TB thay đổi
    const sjcCost = m < 5 ? 8.2e6 : round((3 * 8.2e6 + 2 * sjcPrice(5)) / 5, 1000)
    const fptCost = m < 3 ? 115000 : round((100 * 115000 + 100 * fptPrice(3)) / 200, 100)
    out.push({
      date,
      note: m === 0 ? 'Dữ liệu mẫu' : m === 5 ? 'Mua thêm 2 chỉ SJC' : m === 3 ? 'Mua thêm 100 FPT' : '',
      cash: [
        { name: 'VCB', amount: Math.round(60 + m * 6 + Math.sin(m * 1.7) * 4) * 1e6 },
        { name: 'Tiết kiệm Techcombank', amount: (m < 6 ? 50 : 80) * 1e6 },
      ],
      gold: [
        { name: 'SJC', chi: m < 5 ? 3 : 5, price: sjcPrice(m), cost: sjcCost },
        { name: 'Nhẫn 9999', chi: 2, price: ringPrice(m), cost: 7.9e6 },
      ],
      stocks: [
        { symbol: 'FPT', qty: m < 3 ? 100 : 200, price: fptPrice(m), cost: fptCost },
        { symbol: 'VNM', qty: 200, price: vnmPrice(m), cost: 70000 },
      ],
    })
  }
  // Give the preview a full cash-flow example without changing stored user data.
  out.slice(1).forEach((s, i) => {
    if (i === 4) s.gold[0].paid = 2 * sjcPrice(5)
    if (i === 2) s.stocks[0].paid = 100 * fptPrice(3)
    const spent = [12, 18, 14, 10, 21, 15, 13, 11, 16, 12, 17][i] * 1e6
    const month = s.date.slice(0, 7)
    s.flow = { month, incomes: [{ name: 'Thu nhập mẫu', amount: 0 }], notes: [] }
    s.flow.incomes[0].amount = spent + interval(out[i], s).saved
    if (spent > 15e6) s.flow.notes.push({ date:s.date, text:'Sửa xe (mẫu)', amount:3e6, unusual:true })
  })
  return out
}
