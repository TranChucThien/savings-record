import assert from 'node:assert/strict'
import { balanceHistory, annualReport, goldPosition, milestones, monthlyGrowth } from '../js/analysis.js'

const m = 1e6
const opening = { date: '2023-12-31', cash: [{amount:50*m}], gold:[{name:'A',chi:2,cost:10*m,price:11*m}] }
const feb = {
  date:'2024-02-29', cash:[{amount:53*m}],
  gold:[{name:'A',chi:3,cost:11*m,price:10*m,paid:13*m}],
  flow:{incomes:[{amount:30*m}],notes:[{amount:4*m,unusual:true},{amount:m,unusual:false}]},
}
const dec = { ...feb, date:'2025-01-01', cash:[{amount:60*m}],
  flow:{month:'2024-12',incomes:[{amount:50*m}],notes:[{amount:8*m,unusual:true}]}}
const report = annualReport([opening,feb,dec], '2024')
assert.equal(report.saved,23*m)
assert.equal(report.spent,57*m)

assert.equal(report.goldBought,13*m)
assert.equal(report.market,-5*m)
assert.equal(report.growth,18*m)
assert.equal(report.rows[0].regular,10*m)
assert.equal(report.rows[0].daily,10*m/29)
assert.equal(report.topIncome.month,'2024-12')
assert.equal(report.topSpending.month,'2024-12')
assert.deepEqual(report.topNotes.map(n=>n.amount),[8*m,4*m])
assert.equal(annualReport([opening], '2023').saved,null)
assert.equal(annualReport([opening], '2024'),null)
assert.equal(goldPosition(feb).recovery,10)
assert.equal(goldPosition({}).average,null)
assert.deepEqual(milestones(231.4*m,30*m).map(r=>r.months),[3,9,26,59])
assert.deepEqual(milestones(500*m,0).map(r=>r.months),[0,0,null,null])
assert.equal(milestones(200*m,10*m,250*m)[0].months,5)
const partial = {date:'2025-02-28',flow:{notes:Array.from({length:12},(_,i)=>({unusual:true,amount:i+1}))}}
const next = annualReport([opening,feb,dec,partial], '2025')
assert.equal(next.start,dec)
assert.equal(next.completeMonths,0)

assert.equal(next.topNotes.length,10)
assert.equal(next.topNotes[0].amount,12)
assert.equal(next.topNotes.at(-1).amount,3)
assert.equal(annualReport([opening,{...feb,flow:{incomes:[{amount:1}]}}],'2024').rows[0].regular,null)

const base = {date:'2026-09-02',cash:[{amount:200*m}]}
const latest = {date:'2026-12-02',cash:[{amount:230*m}]}
assert.equal(monthlyGrowth(base,latest),10*m)
assert.equal(milestones(230*m, monthlyGrowth(base,latest))[0].months,7)
assert.equal(monthlyGrowth(base,base),null)
assert.equal(monthlyGrowth(base,{...latest,cash:[]}) < 0,true)

const legacy = [base, {date:'2026-10-02',cash:[{amount:190*m}],gold:[{name:'A',chi:1,cost:8*m,price:12*m}]}, latest]
const history = balanceHistory(legacy,'2026-10','2026-12')
assert.equal(history.snapshots.length,2)
assert.equal(history.intervals[0].previous,base)
assert.deepEqual(history.intervals.map(r=>r.change),[-2*m,32*m])
assert.equal(balanceHistory(legacy,'2026-09','2026-09').intervals.length,0)
assert.equal(balanceHistory(legacy,'2025-01','2025-12').snapshots.length,0)
assert.equal(legacy.some(s=>s.flow),false)

const changedPrice = {...feb,gold:[{...feb.gold[0],price:24*m}]}
const updated = annualReport([opening,changedPrice,dec],'2024')
assert.equal(updated.spent,report.spent)
assert.equal(updated.saved,report.saved)
assert.equal(updated.goldBought,report.goldBought)
assert.equal(annualReport([opening,{...feb,gold:[{name:'A',chi:3,price:24*m}]}],'2024').goldBought,null)
