// Pure display helpers. Never write to a snapshot.
export function moneyWords(value) {
  if (!Number.isSafeInteger(value) || value < 1000) return ''
  const digits = 'không một hai ba bốn năm sáu bảy tám chín'.split(' ')
  const units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ']
  const groups = []
  for (let i = 0; value; i++, value = Math.floor(value / 1000)) {
    const group = value % 1000
    if (!group) continue
    const hundreds = Math.floor(group / 100), tens = Math.floor(group / 10) % 10, ones = group % 10
    const words = []
    if (hundreds || value > 999) words.push(digits[hundreds], 'trăm')
    if (tens > 1) words.push(digits[tens], 'mươi')
    else if (tens === 1) words.push('mười')
    else if (ones && words.length) words.push('lẻ')
    if (ones) words.push(ones === 5 && tens ? 'lăm' : ones === 1 && tens > 1 ? 'mốt' : digits[ones])
    if (units[i]) words.push(units[i])
    groups.unshift(words.join(' '))
  }
  const text = groups.join(' ')
  return text[0].toUpperCase() + text.slice(1) + ' đồng'
}

export function sparkPath(values) {
  const min = Math.min(...values), span = Math.max(...values) - min
  const points = values.map((v,i) => [i * 360 / Math.max(1, values.length - 1), span ? 95 - 85 * (v - min) / span : 52])
  if (points.length === 1) points.push([360,52])
  return points.reduce((path, [x,y], i) => {
    if (!i) return 'M' + x + ' ' + y
    const [px,py] = points[i-1], mid = (px + x) / 2
    return path + ` C${mid} ${py} ${mid} ${y} ${x} ${y}`
  }, '')
}

export function heatLevels(rows) {
  const valid = rows.filter(r => r.spent != null && r.spent >= 0)
  const mean = valid.length && valid.reduce((n,r) => n + r.spent, 0) / valid.length
  return Array.from({length:12}, (_,i) => {
    const row = rows.find(r => Number(r.month.slice(5)) === i + 1)
    if (row?.spent == null) return { level: 'empty' }
    const level = row.spent < 0 ? 'invalid' : row.spent > mean * 1.15 ? 'high' : row.spent < mean * .85 ? 'low' : 'mid'
    return { row, level }
  })
}

export function changeLabel(context) {
  const before = context.dataset.data[context.dataIndex - 1]
  if (!before || context.raw == null) return ''
  const diff = (context.raw - before) / Math.abs(before) * 100
  return (diff > 0 ? '+' : '') + diff.toLocaleString('vi-VN', {maximumFractionDigits:1}) + '% so với kỳ trước'
}
