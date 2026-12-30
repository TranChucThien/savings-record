import assert from 'node:assert/strict'
import { amountWarnings, compareAccounts } from '../js/entry.js'
import { goldHistory } from '../js/analysis.js'

const previous = {cash:[{name:'VCB',amount:2e6},{name:'MB',amount:5e6}]}
const current = {cash:[{name:'mb',amount:4e6},{name:' VCB ',amount:20e6},{name:'Tiền mặt',amount:1e6}]}
assert.deepEqual(compareAccounts(previous.cash,current.cash), [
  {before:5e6,difference:-1e6}, {before:2e6,difference:18e6}, null,
])
assert.equal(amountWarnings(previous,current).length,1)
assert.deepEqual(amountWarnings(null,current),[])
assert.equal(amountWarnings(null,{cash:[{amount:1e9}]}).length,1)

const snaps = [
  {date:'2025-12-01',gold:[{name:'A',chi:2,cost:10e6}]},
  {date:'2026-01-01',gold:[{name:'A',chi:3,cost:11e6,price:20e6}]},
  {date:'2026-03-01',gold:[{name:'B',chi:0.5,cost:14e6,paid:7e6},{name:'A',chi:3,price:1e6}]},
  {date:'2026-04-01',gold:[{name:'B',chi:0.5}]},
  {date:'2027-01-01',flow:{month:'2026-12'},gold:[{name:'B',chi:1,paid:6e6}]},
]
const history = goldHistory(snaps,'2026')
assert.deepEqual(history.points.map(p=>p.chi),[3,3.5,0.5,1])
assert.equal(history.quantity,2)
assert.equal(history.amount,26e6)
assert.deepEqual(history.purchases.map(p=>p.estimated),[false,false,true])
assert.equal(goldHistory(snaps,'2025').quantity,0)
assert.equal(goldHistory([...snaps,{date:'2027-02-01',gold:[{name:'X',chi:1,price:3e6}]}],'2027').amount,null)
