import assert from 'node:assert/strict'
import { interval, monthly, recordFlows } from '../js/flow.js'

const start = { date: '2026-11-30', cash: [{amount: 50000000}], gold: [{name:'SJC',chi:3,price:12000000,cost:10000000}] }
const end = {
  date: '2026-12-25', cash: [{amount:53000000}],
  gold: [{name:'SJC',chi:4,price:14000000,paid:12000000}],
  flow: {month:'2026-12',incomes:[{amount:25000000},{amount:5000000}],notes:[{amount:2000000,unusual:true}]},
}
assert.equal(interval(start,end).spent,15000000)
assert.equal(interval(start,end).saved,15000000)
assert.equal(interval(null,end).spent,null)
assert.equal(interval(start,{...end,flow:{}}).spent,null)
assert.equal(interval(start,{...end,gold:[]}).spent,27000000)
assert.equal(interval(start,{...end,gold:[]}).saved,3000000)
const close = {...end,date:'2027-01-01',cash:[{amount:51000000}],flow:{month:'2026-12',incomes:[{amount:0}]}}
const [december] = monthly([start,end,close])
assert.equal(december.spent,17000000)
assert.equal(december.saved,13000000)
assert.equal(december.notes.length,1)
assert.equal(monthly([start]).length,0)
const stock = {...end,stocks:[{symbol:'FPT',qty:10,price:100000,paid:1000000}]}
assert.equal(interval(start,stock).spent,14000000)
const revalued = {...end,gold:[{...end.gold[0],price:20000000}]}
assert.equal(interval(start,revalued).spent,15000000)
const noIncome = {...end,flow:{incomes:[{amount:0}]},cash:[{amount:35000000}]}
assert.equal(interval(start,noIncome).saved,-3000000)
assert.equal(interval(start,noIncome).spent,3000000)

// Quote changes, even large ones, have no place in a cash-flow calculation.
for (const price of [100, 20000000, 1e9]) {
  const marked = {...stock, gold:[{...stock.gold[0],price}], stocks:[{...stock.stocks[0],price}]}
  assert.equal(interval(start,marked).spent,14000000)
  assert.equal(interval(start,marked).saved,16000000)
  assert.equal(interval(start,{...end,gold:[{...start.gold[0],price}]}).spent,27000000)
  const legacy = {...end,gold:[{name:'SJC',chi:4,cost:10500000,price}],stocks:[{symbol:'FPT',qty:10,cost:100000,price}]}
  assert.equal(interval(start,legacy).spent,14000000)
  assert.equal(interval(start,legacy).estimated,true)
  const incomplete = {...end,gold:[{name:'SJC',chi:4,price}]}
  assert.equal(interval(start,incomplete).spent,null)
  assert.equal(monthly([start,incomplete])[0].saved,null)
}
assert.equal(interval(start,{...end,gold:[]}).quantityFell,true)

const points = recordFlows([start,end,close], '2026-12','2026-12')
assert.deepEqual(points.map(r => r.date), ['2026-12-25','2027-01-01'])
assert.deepEqual(points.map(r => r.income), [30000000,0])
assert.deepEqual(points.map(r => r.spent), [15000000,2000000])
assert.equal(points.reduce((n,r) => n + r.saved, 0), december.saved)
assert.equal(points[1].records[0],close)
assert.equal(recordFlows([start,end,close],'2027-01','2027-01').length,0)
