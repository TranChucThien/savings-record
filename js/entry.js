// Compare accounts by name, not by their order in the form.
const normalize = value => (value || '').trim().toLocaleLowerCase('vi')
export function compareAccounts(previous, current) {
  const available = [...(previous || [])]
  return current.map(row => {
    const index = available.findIndex(old => normalize(old.name) === normalize(row.name))
    if (index < 0) return null
    const old = available.splice(index, 1)[0]
    return { before:old.amount, difference:row.amount - old.amount }
  })
}

export function amountWarnings(previous, current) {
  const messages = []
  function check(name, value, baseline) {
    if (value >= 1e9 || (baseline > 0 && value >= 5 * baseline && value - baseline >= 1e6)) {
      messages.push(name + (baseline > 0 && value >= 5 * baseline ? ' tăng ít nhất 5 lần' : ' từ 1 tỷ đồng'))
    }
  }
  const cash = compareAccounts(previous?.cash, current.cash)
  current.cash.forEach((r,i) => check(r.name || 'Số dư', r.amount, cash[i]?.before))
  const income = s => (s?.flow?.incomes || []).reduce((a,r) => a + r.amount, 0)
  check('Thu nhập', income(current), income(previous))
  for (const kind of ['gold','stocks']) {
    for (const row of current[kind] || []) {
      const name = row.name || row.symbol
      const old = previous?.[kind]?.find(r => (r.name || r.symbol) === name)
      check('Giá ' + name, row.price, old?.price)
      check('Tiền mua ' + name, row.paid, old?.paid)
    }
  }
  for (const note of current.flow?.notes || []) check('Khoản chi ' + note.text, note.amount)
  return [...new Set(messages)]
}
