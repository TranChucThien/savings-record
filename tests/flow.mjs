import assert from 'node:assert/strict'
import { interval, monthly } from '../js/flow.js'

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
assert.equal(interval(start,{...end,gold:[]}).spent,null)
assert.equal(interval(start,{...end,gold:[],flow:{...end.flow,returned:32000000}}).spent,59000000)
const close = {...end,date:'2027-01-01',cash:[{amount:51000000}],flow:{month:'2026-12',incomes:[{amount:0}]}}
const [december] = monthly([start,end,close])
assert.equal(december.spent,17000000)
assert.equal(december.saved,13000000)
assert.equal(december.notes.length,1)
assert.equal(monthly([start]).length,0)
const stock = {...end,stocks:[{symbol:'FPT',qty:10,price:100000}]}
assert.equal(interval(start,stock).spent,14000000)
const revalued = {...end,gold:[{...end.gold[0],price:20000000}]}
assert.equal(interval(start,revalued).spent,15000000)
const noIncome = {...end,flow:{incomes:[{amount:0}]},cash:[{amount:35000000}]}
assert.equal(interval(start,noIncome).saved,-3000000)
assert.equal(interval(start,noIncome).spent,3000000)
