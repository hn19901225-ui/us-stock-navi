// node tests/portfolio.cjs
const a=require('node:assert/strict'),fs=require('node:fs')
const {normalize,calculate,readLots,saveLots,verifyPrices,KEY}=require('../portfolio.js')
const prices=require('../portfolio-prices.json')
a.equal(verifyPrices(prices,prices.session).currency,'USD')
a.throws(()=>verifyPrices({...prices,receivedCount:50},prices.session))
a.throws(()=>verifyPrices({...prices,priceDate:'2099-01-01'},prices.session))
a.deepEqual(normalize(' aapl ',5,'100'),{symbol:'AAPL',shares:5,price:100})
for(const v of [['X',0,100],['X',5,0],['X',-1,100],['<X>',1,1],['X',1,Infinity]])a.throws(()=>normalize(...v))
const lots=[{id:'a',symbol:'AAPL',shares:5,price:100},{id:'b',symbol:'AAPL',shares:2,price:120},{id:'c',symbol:'XYZ',shares:1,price:10},{id:'d',symbol:'LOSS',shares:2,price:20}]
const q=calculate(lots,{AAPL:110,LOSS:15})
a.equal(q.rows[0].pnl,50);a.equal(q.rows[1].pnl,-20);a.equal(q.rows[3].pnl,-10);a.equal(q.unpriced,1);a.equal(q.pnl,20);a.equal(q.totalCost,790);a.equal(q.valuedCost,780);a.equal(q.value,800)
a.equal(calculate(lots,null).unpriced,4)
let raw=null
const storage={getItem:k=>{a.equal(k,KEY);return raw},setItem:(k,v)=>{a.equal(k,KEY);raw=v}}
a.deepEqual(readLots(storage),[]);saveLots(storage,lots);a.deepEqual(readLots(storage),lots)
saveLots(storage,[{...lots[0],shares:3}]);a.equal(readLots(storage)[0].shares,3)
raw='{"invalid":true}';a.throws(()=>readLots(storage))
console.log('Portfolio price validation, profit/loss, duplicate lots, unavailable quotes, storage and input checks: PASS')

// Deleting the final lot must persist an empty portfolio without retaining personal data.
saveLots(storage,[]);a.deepEqual(readLots(storage),[]);a.equal(raw,'[]')
a.equal(calculate([],prices.prices).rate,null)
a.equal(calculate(lots,{}).valuedCost,0)
a.equal(calculate(lots,{}).rate,null)

// Reject malformed quotes and never count inherited properties as holdings prices.
a.equal(calculate([{id:'x',symbol:'AAPL',shares:1,price:100}],Object.create({AAPL:110})).unpriced,1)
a.throws(()=>verifyPrices({...prices,prices:{AAPL:-1}},prices.session))
a.throws(()=>verifyPrices({...prices,prices:{AAPL:'110'}},prices.session))

// A truncated map cannot claim full-market coverage; nonfinite quotes are unavailable.
a.throws(()=>verifyPrices({...prices,prices:{AAPL:110}},prices.session))
a.equal(calculate(lots,{AAPL:Infinity}).unpriced,lots.length)

// Partial coverage must not dilute the return on priced holdings.
a.ok(Math.abs(q.rate - 20/780*100)<1e-10)
a.equal(q.rows[2].value,null)
a.equal(q.rows[2].pnl,null)
a.equal(q.rows[2].rate,null)
