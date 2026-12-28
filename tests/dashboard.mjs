import assert from 'node:assert/strict'
import {moneyWords, heatLevels, changeLabel, sparkPath} from '../js/dashboard.js'
assert.equal(moneyWords(15000000),'Mười lăm triệu đồng')
assert.equal(moneyWords(1005000),'Một triệu không trăm lẻ năm nghìn đồng')
assert.equal(moneyWords(2100000000),'Hai tỷ một trăm triệu đồng')
assert.equal(moneyWords(31000),'Ba mươi mốt nghìn đồng')
assert.equal(moneyWords(0),'')
assert.equal(heatLevels([]).length,12)
const levels=heatLevels([10,20,30,null].map((spent,i)=>({spent,month:'2026-0'+(i+1)})))
assert.deepEqual(levels.slice(0,4).map(x=>x.level),['low','mid','high','empty'])
assert.equal(changeLabel({dataset:{data:[20,25]},dataIndex:1,raw:25}),'+25% so với kỳ trước')
assert(!sparkPath([1]).includes('NaN'))
