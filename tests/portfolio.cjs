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

 // Browser-path regression: personal holdings must never be included in quote requests.
 const vm=require('node:vm')
 const nodes=new Map(), requests=[]
 class Node {
  children=[]; value=''; hidden=false;
  append(n){this.children.push(n)}
  replaceChildren(){this.children=[]}
  setAttribute(){}
  addEventListener(k,fn){this[k]=fn}
  reset(){for(const k of ['pf-symbol','pf-shares','pf-price'])get(k).value=''}
  focus(){}
 }
 const get=k=>{if(!nodes.has(k))nodes.set(k,new Node());return nodes.get(k)}
 const windowEvents={}
 const browser={document:{getElementById:get,createElement:()=>new Node(),addEventListener(){}},localStorage:storage,addEventListener(k,fn){windowEvents[k]=fn},confirm:()=>true,fetch:async (...args)=>{requests.push(args);return {ok:true,json:async()=>prices}}}
 raw=null
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../portfolio.js'),'utf8'),{window:browser})
 get('pf-symbol').value='AAPL';get('pf-shares').value='17';get('pf-price').value='123.45'
 get('pf-form').submit({preventDefault(){}})
 a.equal(readLots(storage)[0].shares,17)
 get('pf-update').onclick()
 a.equal(requests.length,2)
 for(const [url,options] of requests){a.equal(url,'portfolio-prices.json');a.equal(options.body,undefined);a.equal(options.method,undefined)}
 console.log('Browser portfolio registration and quote request privacy: PASS')

 // Exercise edit/delete controls, not just direct storage helpers.
 const descendants=n=>[n,...n.children.flatMap(descendants)]
 const action=label=>descendants(get('pf-list')).find(n=>n.textContent===label)
 action('編集').onclick()
 a.equal(get('pf-shares').value,17)
 get('pf-shares').value='19'
 get('pf-form').submit({preventDefault(){}})
 a.equal(readLots(storage).length,1)
 a.equal(readLots(storage)[0].shares,19)
 action('削除').onclick()
 a.deepEqual(readLots(storage),[])
 a.equal(requests.length,2)
 console.log('Browser portfolio edit/delete and no additional network requests: PASS')

// A page reload must restore locally saved lots without transmitting them.
 saveLots(storage,[{id:'reload',symbol:'AAPL',shares:7,price:123.45}])
 nodes.clear();requests.length=0
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../portfolio.js'),'utf8'),{window:browser})
 a.equal(readLots(storage)[0].shares,7)
 a.ok(descendants(get('pf-list')).some(n=>n.textContent==='7株'))
 a.equal(requests.length,1)
 a.equal(requests[0][0],'portfolio-prices.json')
 a.equal(requests[0][1].body,undefined)
 a.equal(requests[0][1].cache,'no-store')
 console.log('Portfolio reload persistence and uncached public quote request: PASS')
// A second tab deleting a lot must clear the stale editor without sending data.
action('編集').onclick()
saveLots(storage,[])
windowEvents.storage({key:KEY})
a.equal(get('pf-cancel').hidden,true)
a.equal(readLots(storage).length,0)
a.equal(requests.length,1)
saveLots(storage,[{id:'reload',symbol:'AAPL',shares:7,price:123.45}])
windowEvents.storage({key:KEY})
a.ok(descendants(get('pf-list')).some(n=>n.textContent==='7株'))


// Calendar dates must exist, not merely match the ISO pattern.
a.throws(()=>verifyPrices({...prices,priceDate:'2026-02-30'},prices.session))
a.throws(()=>verifyPrices({...prices,session:'2026-13-01'},prices.session))

 // A delayed older quote must not replace a newer accepted close.
 ;(async()=>{
  nodes.clear();requests.length=0
  const pending=[]
  const isolated={...browser,fetch:(...args)=>{requests.push(args);return new Promise(resolve=>pending.push(resolve))}}
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../portfolio.js'),'utf8'),{window:isolated})
  pending.shift()({ok:true,json:async()=>prices})
  await new Promise(setImmediate)
  a.match(get('pf-status').textContent,/終値基準/)
  const previous=new Date(prices.priceDate+'T00:00:00Z')
  previous.setUTCDate(previous.getUTCDate()-1)
  const older={...prices,priceDate:previous.toISOString().slice(0,10)}
  const refresh=get('pf-update').onclick()
  pending.shift()({ok:true,json:async()=>older})
  await refresh
  a.ok(get('pf-status').textContent.includes('更新失敗'))
  a.ok(get('pf-status').textContent.includes(prices.priceDate))
  // Same close, older target session must also be rejected.
  // Use a newer synthetic session with the same close to keep both snapshots valid.
  const nextSession=new Date(prices.session+'T00:00:00Z')
  nextSession.setUTCDate(nextSession.getUTCDate()+1)
  const newer={...prices,session:nextSession.toISOString().slice(0,10)}
  const advance=get('pf-update').onclick()
  pending.shift()({ok:true,json:async()=>newer})
  await advance
  a.match(get('pf-status').textContent,/終値基準/)
  const rollback=get('pf-update').onclick()
  pending.shift()({ok:true,json:async()=>prices})
  await rollback
  a.match(get('pf-status').textContent,/更新失敗/)
  console.log('Portfolio rejects older quote snapshots: PASS')
 })().catch(e=>{console.error(e);process.exitCode=1})

// Reject impossible coverage even if every reported quote is valid.
a.throws(()=>verifyPrices({...prices,expectedCount:prices.receivedCount-1},prices.session))
a.throws(()=>verifyPrices({...prices,receivedCount:prices.receivedCount+0.5},prices.session))

// A positive input pair must not underflow to zero cost.
a.throws(()=>normalize('AAPL',Number.MIN_VALUE,Number.MIN_VALUE))

// A representable positive cost can still yield an unrepresentable percentage.
const tiny=calculate([{id:'tiny',...normalize('AAPL',1,Number.MIN_VALUE)}],{AAPL:100})
a.equal(tiny.rows[0].rate,null)
a.equal(tiny.rate,null)
a.equal(tiny.value,100)

// Finite quotes can overflow individual or aggregate valuations.
const huge=calculate([{id:'huge',...normalize('AAPL',2,100)}],{AAPL:Number.MAX_VALUE})
a.equal(huge.unpriced,1);a.equal(huge.rows[0].value,null);a.equal(huge.value,0)
const sumOverflow=calculate([{id:'one',...normalize('AAPL',1,100)},{id:'two',...normalize('AAPL',1,100)}],{AAPL:Number.MAX_VALUE})
a.equal(sumOverflow.unpriced,1);a.ok(Number.isFinite(sumOverflow.value));a.ok(Number.isFinite(sumOverflow.pnl))

// Positive shares and close can underflow to zero; do not report a false total loss.
const underflow=calculate([{id:'underflow',...normalize('AAPL',Number.MIN_VALUE,1)}],{AAPL:0.1})
a.equal(underflow.unpriced,1);a.equal(underflow.rows[0].value,null);a.equal(underflow.valuedCost,0);a.equal(underflow.rate,null)

// Invalid purchase prices must identify the purchase-price field, not the share count.
a.throws(()=>normalize('AAPL',5,0),/購入単価/)
a.throws(()=>normalize('AAPL',0,100),/株数/)

// Corrupt stored records must not coerce null symbols or boolean/array amounts.
for(const v of [[null,1,100],[undefined,1,100],['AAPL',true,100],['AAPL',1,[100]],['AAPL',1,true]])a.throws(()=>normalize(...v))

// Malformed JSON types must not pass date validation through coercion.
a.throws(()=>verifyPrices({...prices,priceDate:[prices.priceDate]},prices.session))
a.throws(()=>verifyPrices({...prices,session:[prices.session]},prices.session))
for(const id of ['', '   ']){raw=JSON.stringify([{id,symbol:'AAPL',shares:1,price:100}]);a.throws(()=>readLots(storage))}

// Invalid writes must leave the previous local portfolio intact.
saveLots(storage,lots)
const beforeInvalidWrite=raw
for(const bad of [null,[{...lots[0],id:' '}],[lots[0],lots[0]]]){a.throws(()=>saveLots(storage,bad));a.equal(raw,beforeInvalidWrite)}

// Persist only canonical fields, never unrelated metadata.
saveLots(storage,[{...lots[0],symbol:' aapl ',extra:'discard'}])
a.deepEqual(JSON.parse(raw),[lots[0]])

// Coverage threshold must be enforced even when the quote map matches receivedCount.
const expectedBelowThreshold=Math.floor(prices.receivedCount/.995)+1
a.throws(()=>verifyPrices({...prices,expectedCount:expectedBelowThreshold},prices.session))

// Whitespace-equivalent IDs must not create ambiguous edit/delete targets.
raw=JSON.stringify([{...lots[0],id:'a'},{...lots[1],id:' a '}]);a.throws(()=>readLots(storage))
saveLots(storage,[{...lots[0],id:' a '}]);a.equal(readLots(storage)[0].id,'a')

// A queued storage event must not cause a new registration to erase another tab's lot.
saveLots(storage,[{id:'other-tab',symbol:'MSFT',shares:2,price:100}])
get('pf-symbol').value='AAPL';get('pf-shares').value='3';get('pf-price').value='100'
get('pf-form').submit({preventDefault(){}})
a.equal(readLots(storage).length,2)
a.ok(readLots(storage).some(l=>l.id==='other-tab'))

// Next-session publication is valid even when the target session is in the future.
a.equal(verifyPrices({...prices,session:'2099-01-02'},prices.priceDate).priceDate,prices.priceDate)
a.throws(()=>verifyPrices({...prices,priceDate:'2099-01-01',session:'2099-01-02'},prices.priceDate))

// Missing or malformed reference dates must fail closed.
for(const today of [undefined,null,[], '2026-02-30','invalid'])a.throws(()=>verifyPrices(prices,today))

// Reject JavaScript radix prefixes in monetary and share inputs.
for(const s of ['0x10','0b10','0o10']){a.throws(()=>normalize('AAPL',s,100));a.throws(()=>normalize('AAPL',1,s))}
a.deepEqual(normalize('AAPL',' .5 ','1e2'),{symbol:'AAPL',shares:0.5,price:100})

// Each holding must expose its USD market value, including the unavailable placeholder.
const portfolioSource=fs.readFileSync(require('node:path').join(__dirname,'../portfolio.js'),'utf8')
a.ok(portfolioSource.includes("['評価額',r.value===null?'—':usd(r.value),'']"))
a.equal(q.rows[0].value,550)
a.equal(q.rows[2].value,null)
