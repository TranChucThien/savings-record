import assert from 'node:assert/strict'
import { calendarRows, savingValues, seriesStats } from '../js/flow-charts.js'

const source = [
  {month:'2025-12', income:40, saved:10},
  {month:'2026-02', income:0, saved:-5},
  {month:'2026-03', income:10, saved:0},
]
const rows = calendarRows(source,'2025-12','2026-03',12,null)
assert.equal(rows.length,12)
assert.equal(rows[0].month,'2025-04')
assert.equal(rows[9].saved,null)
assert.equal(calendarRows(source,'2025-12','2026-03',0,null).length,4)
assert.equal(calendarRows(source,'2025-12','2026-03',3,2025).at(-1).month,'2025-12')
assert.deepEqual(savingValues(rows,'sum').slice(-4),[10,null,5,5])
assert.deepEqual(savingValues(rows,'rate').slice(-4),[25,null,null,0])
assert.deepEqual(savingValues(rows,'monthly').slice(-4),[10,null,-5,0])
assert.deepEqual(seriesStats([null,-3,0,9,null]),{mean:2,latest:3,peak:3,minimum:1,maximum:9})
assert.equal(seriesStats([null]),null)
