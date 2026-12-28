// A missing month is a gap, even if both adjoining months have data.
const monthIndex = month => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1
const monthKey = index => Math.floor(index / 12) + '-' + String(index % 12 + 1).padStart(2, '0')

export function calendarRows(rows, first, last, range, year) {
  const lookup = new Map(rows.map(r => [r.month, r]))
  const end = year ? year * 12 + 11 : monthIndex(last)
  const start = year ? end - 11 : range ? end - range + 1 : monthIndex(first)
  return Array.from({ length:end - start + 1 }, (_, i) => {
    const month = monthKey(start + i)
    return lookup.get(month) || { month, income:null, spent:null, saved:null, records:[], notes:[] }
  })
}

export function savingValues(rows, mode) {
  let total = 0
  return rows.map(r => {
    if (r.saved == null) return null
    if (mode === 'rate') return r.income ? 100 * r.saved / r.income : null
    if (mode === 'sum') return total += r.saved
    return r.saved
  })
}

export function seriesStats(values) {
  const known = values.filter(v => v != null)
  if (!known.length) return null
  const latest = values.findLastIndex(v => v != null)
  const maximum = Math.max(...known)
  return {
    latest, maximum, peak: values.indexOf(maximum),
    minimum: values.indexOf(Math.min(...known)),
    mean: known.reduce((a,b) => a+b, 0) / known.length,
  }
}

// Draw totals once per stack. Keep them out of the dataset list and tooltip.
export function flowAnnotations(values, format, ink, accent) {
  const stats = seriesStats(values)
  const highlighted = stats ? [stats.latest, stats.peak, stats.minimum] : []
  return {
    id: 'flowAnnotations',
    afterDatasetsDraw(chart) {
      if (!stats) return
      const { ctx, chartArea:area, scales:{x,y} } = chart
      ctx.save()
      const mean = y.getPixelForValue(stats.mean)
      ctx.strokeStyle = accent
      ctx.lineWidth = 1.5
      ctx.setLineDash([5,4])
      ctx.beginPath()
      ctx.moveTo(area.left,mean)
      ctx.lineTo(area.right,mean)
      ctx.stroke()
      ctx.restore()
      if (chart.config.type !== 'bar') return
      ctx.save()
      ctx.fillStyle = ink
      ctx.font = '600 11px system-ui'
      ctx.textAlign = 'center'
      const labels = values.length <= 6 ? values.map((_, i) => i) : [...new Set(highlighted)]
      const occupied = []
      for (const i of labels) {
        const value = values[i]
        if (value == null) continue
        const text = format(value)
        const width = Math.min(ctx.measureText(text).width, Math.max(29,area.width / Math.min(6,values.length)-3))
        const left = Math.max(area.left+width/2, Math.min(area.right-width/2,x.getPixelForValue(i)))
        let top = y.getPixelForValue(value) + (value < 0 ? 15 : -7)
        const collides = () => occupied.some(label => Math.abs(label.x-left) < (label.w+width)/2+2 && Math.abs(label.y-top)<13)
        while (collides()) top += value < 0 ? 14 : -14
        occupied.push({x:left, y:top, w:width})
        ctx.lineWidth = 3
        ctx.strokeStyle = getComputedStyle(chart.canvas.closest('.card,dialog')).backgroundColor
        ctx.strokeText(text, left, top, width)
        ctx.fillText(text, left, top, width)
      }
      ctx.restore()
    },
  }
}
