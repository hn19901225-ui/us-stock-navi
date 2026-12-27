// Run from repository root: node tests/company-details.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
const p={orders:read('orders.json'),research:read('research.json'),profiles:read('company-profiles.json')}
const dir=read('company-names.json'),ids={}
class Element{children=[];style={};value='';isConnected=true;open=false
 constructor(tag){this.tag=tag}append(...x){this.children.push(...x)}
 replaceChildren(...x){this.children=x}set textContent(v){this.children=[v]}setAttribute(k,v){this[k]=v}after(){}showModal(){this.open=true}close(){this.open=false}}
const testClock=class extends Date{constructor(...args){if(!args.length)super(p.orders.session+'T11:00:00Z');else super(...args)}}
const ctx={Date:testClock,document:{getElementById:k=>ids[k]??=new Element(k),createElement:t=>new Element(t),addEventListener(){}},navigator:{},window:{addEventListener(){}},setInterval(){},AbortSignal,fetch:async url=>({ok:true,json:async()=>({'research.json':p.research,'orders.json':p.orders,'company-names.json':dir,'company-profiles.json':p.profiles}[url]??{})})}
vm.runInNewContext(fs.readFileSync('app.js','utf8'),ctx)
setImmediate(async()=>{
 const content=k=>JSON.stringify(ids[k])
 assert.equal(dir.session,p.orders.session)
 assert.equal(p.research.session,p.orders.session, 'Research and orders must refer to the same trading session')
 assert(Object.keys(dir.names).length>=p.orders.coverage.expectedCount*.95)
 assert.match(content('research'),new RegExp(p.research.coverage.evaluatedCount+'銘柄'))
 for(const [symbol,v] of Object.entries(p.profiles.profiles)){
   await ctx.openCompany(symbol)
   // A retained historical profile must never override a missing current listing.
   if(typeof dir.names[symbol]!=='string'||!dir.names[symbol].trim()||(p.profiles.session!==dir.session&&v.directoryLabel!==dir.names[symbol])){
     assert.equal(ctx.issuerProfile(symbol),null, symbol+' must not resolve without current issuer identity')
     assert.match(content('company-body'),/日本語の事業概要は未登録/)
     assert(!content('company-body').includes(v.description))
     continue
   }
   assert(content('company-body').includes(v.description))
   assert(content('company-body').includes(v.url))
 }
 const profileSymbol=Object.keys(p.profiles.profiles)[0]
 if(profileSymbol){
   const original=p.profiles.profiles[profileSymbol]
   // Even a same-session profile must have a current directory entry.
   const label=dir.names[profileSymbol], profileSession=p.profiles.session
   p.profiles.session=dir.session
   delete dir.names[profileSymbol]
   assert.equal(ctx.issuerProfile(profileSymbol),null)
   dir.names[profileSymbol]=label
   p.profiles.session=profileSession

   for(const patch of [{name:' '},{description:' '}]){
     p.profiles.profiles[profileSymbol]={...original,...patch}
     await ctx.openCompany(profileSymbol)
     assert.match(content('company-body'),/日本語の事業概要は未登録/)
   }
   p.profiles.profiles[profileSymbol]=original
 }
 // A profile without a current directory cannot establish ticker identity.
 if(profileSymbol){
   vm.runInNewContext('directoryData=null',ctx)
   assert.equal(ctx.issuerProfile(profileSymbol),null)
   await ctx.readCompanyFiles()
   assert(ctx.issuerLabel(profileSymbol))
   const originalFetch=ctx.fetch
   ctx.fetch=async url=>url==='company-names.json'?{ok:false}:originalFetch(url)
   await ctx.readCompanyFiles()
   assert.equal(ctx.issuerProfile(profileSymbol),null)
   assert.equal(ctx.issuerLabel(profileSymbol),'')
   ctx.fetch=originalFetch
   await ctx.readCompanyFiles()
   assert(ctx.issuerLabel(profileSymbol))
 }
 const unknown='ZZZZZZZZZZZZZZZZZZZ'
 dir.names[unknown]='   '
 await ctx.openCompany(unknown)
 assert.equal(ctx.issuerLabel(unknown),'')
 assert.match(content('company-body'),/未取得/)
 delete dir.names[unknown]
 await ctx.openCompany(unknown)
 assert.match(content('company-body'),/未取得/)
 assert.match(content('company-body'),/finance.yahoo.com/)
 const section=ids.research.children.find(x=>x.tag==='details'),[,input,list]=section.children
 // Every result must be reachable without knowing its ticker in advance.
 input.value='';input.oninput()
 if(p.research.screen.length>100){
   const more=list.children.find(x=>x.tag==='button')
   assert(more,'Missing next page control')
   more.onclick()
   assert.equal(list.children.filter(x=>x.tag==='div').length,Math.min(200,p.research.screen.length))
   while(list.children.some(x=>x.tag==='button')){
     const before=list.children.filter(x=>x.tag==='div').length
     list.children.find(x=>x.tag==='button').onclick()
     assert.equal(list.children.filter(x=>x.tag==='div').length,Math.min(before+100,p.research.screen.length))
   }
   assert.equal(list.children.filter(x=>x.tag==='div').length,p.research.screen.length)
   input.oninput()
   assert.equal(list.children.filter(x=>x.tag==='div').length,100)
 }
 // An asynchronous issuer refresh must preserve expanded results.
 if(p.research.screen.length>100){
   const parent=new Element('div')
   ctx.showScreen(parent,p.research.screen)
   const [,search,results]=parent.children[0].children
   results.children.find(x=>x.tag==='button').onclick()
   await new Promise(resolve=>setImmediate(resolve))
   assert.equal(results.children.filter(x=>x.tag==='div').length,Math.min(200,p.research.screen.length))
   search.oninput()
   assert.equal(results.children.filter(x=>x.tag==='div').length,100)
 }
 const sample=p.research.screen.find(x=>dir.names[x.symbol]&&!p.profiles.profiles[x.symbol])
 assert(sample)
 input.value=sample.symbol;input.oninput()
 assert(content('research').includes(sample.symbol+' の企業情報'))
 await ctx.openCompany(sample.symbol)
 assert(content('company-body').includes(dir.names[sample.symbol]))
 input.value=dir.names[sample.symbol];input.oninput()
 assert(content('research').includes(sample.symbol+' の企業情報'))
 const pending=ctx.openCompany(sample.symbol)
 ids['company-dialog'].close()
 await pending
 assert.equal(ids['company-dialog'].open,false)
 assert.match(content('company-body'),/企業情報を確認中/)
 assert.throws(()=>ctx.validateScreenOrders({...p.orders,checks:p.orders.checks.slice(0,50)}))

// Coverage must reject a truncated raw market count even when the reported percentage is unchanged.
 assert.throws(()=>ctx.validateScreenOrders({...p.orders,coverage:{...p.orders.coverage,rawReceivedCount:50}}))
 // A duplicated evaluated symbol must never masquerade as full-market coverage.
 const duplicateChecks=p.orders.checks.slice()
 duplicateChecks[1]={...duplicateChecks[1],symbol:duplicateChecks[0].symbol}
 assert.throws(()=>ctx.validateScreenOrders({...p.orders,checks:duplicateChecks}))
 // Exclusion accounting must reject a duplicated symbol and a mislabeled missing quote.
 if(p.orders.coverage.excluded.length>1){
   const excluded=p.orders.coverage.excluded.slice()
   excluded[1]={...excluded[1],symbol:excluded[0].symbol}
   assert.throws(()=>ctx.validateScreenOrders({...p.orders,coverage:{...p.orders.coverage,excluded}}),/除外データ異常/)
 }
 if(p.orders.coverage.missing.length){
   const excluded=p.orders.coverage.excluded.map(e=>e.symbol===p.orders.coverage.missing[0]?{...e,reason:'incomplete_21_sessions'}:e)
   assert.throws(()=>ctx.validateScreenOrders({...p.orders,coverage:{...p.orders.coverage,excluded}}),/除外データ異常/)
 }
 // A fabricated coverage percentage must not pass even with intact rows.
 assert.throws(()=>ctx.validateScreenOrders({...p.orders,coverage:{...p.orders.coverage,coveragePct:100}}))
 // A nonempty ready order list must not disagree with the qualified screen.
 assert.throws(()=>ctx.validateScreenOrders({...p.orders,orders:[...p.orders.orders,{symbol:'ZZZZZZZZZZ',failed:[]}]}))
 // Missing-symbol lists must not contain duplicate entries or unknown symbols.
 const c=p.orders.coverage
 if(c.missing.length){
   const missing=c.missing.slice();missing[0]='ZZZZZZZZZZZZZZZZZZZ'
   assert.throws(()=>ctx.validateScreenOrders({...p.orders,coverage:{...c,missing}}))
 }
 if(c.rawMissing.length){
   const rawMissing=c.rawMissing.slice();rawMissing[0]='ZZZZZZZZZZZZZZZZZZZ'
   assert.throws(()=>ctx.validateScreenOrders({...p.orders,coverage:{...c,rawMissing}}))
 }
 // Reject overflow in otherwise finite order inputs, and retain normal orders.
 const normalOrder={symbol:'TEST',shares:1,buy:10,takeProfit:11,stopLoss:9,netProfitJPY:100,netLossJPY:-100}
 assert.equal(ctx.validateOrders({status:'ready',orders:[normalOrder]}),true)
 assert.throws(()=>ctx.validateOrders({status:'ready',orders:[{...normalOrder,shares:2,buy:1e308,takeProfit:1.1e308,stopLoss:9e307}]}),/注文金額異常/)
 assert.throws(()=>ctx.validateOrders({status:'ready',orders:[{...normalOrder,shares:0}]}))
 assert.throws(()=>ctx.validateOrders({status:'ready',orders:[{...normalOrder,shares:1.5}]}))
 const largeOrder={...normalOrder,buy:1e308,takeProfit:1.1e308,stopLoss:9e307}
 assert.equal(ctx.validateOrders({status:'ready',orders:[largeOrder]}),true)
 assert.throws(()=>ctx.validateOrders({status:'ready',orders:[largeOrder,{...largeOrder,symbol:'TESTB'}]}),/合計注文金額異常/)

 // Published official orders must fit the same documented budget.
 assert.equal(ctx.validateOrders({session:'2026-12-22',status:'ready',orders:[normalOrder]}),true)
 assert.throws(()=>ctx.validateOrders({session:'2026-12-22',status:'ready',orders:[{...normalOrder,shares:1000000}]}),/正式注文の購入資金上限超過/)
 // Reference candidates must fit the documented JPY budget including entry fees.
 assert.doesNotThrow(()=>ctx.verifyResearch(p.research))
 if(p.research.candidates.length){
   const candidates=p.research.candidates.map((o,i)=>i===0?{...o,shares:1000000}:o)
   assert.throws(()=>ctx.verifyResearch({...p.research,candidates}),/参考候補の購入資金上限超過/)
 }
 console.log('Company details, issuer names, unknown fallback, and full-market protection: PASS')
})
