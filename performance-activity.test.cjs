const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
function element(){
 return {children:[],append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children=xs},addEventListener(_,fn){this.refresh=fn}}
}
const ui={refresh:element(),performance:element(),'performance-status':element()}
const ctx=vm.createContext({document:{createElement:element,getElementById:id=>ui[id]},fetch:async()=>({ok:true,json:async()=>require('./results.json')})})
for(const file of ['performance.js','performance-view.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx)
test('no order and same day stop count separately',()=>{
 const d={start:'2026-12-22',asOf:'2026-12-23',positions:[],activity:[
 {date:'2026-12-22',submitted:0,filled:0,investedJPY:0},
 {date:'2026-12-23',submitted:1,filled:1,investedJPY:0}]}
 assert.equal(ctx.virtualActivity(d).filled,1)
 assert.equal(ctx.virtualActivity(d).average,0)
 d.activity[1].filled=2
 assert.equal(ctx.virtualActivity(d),null)
 d.activity[1].filled=0
 d.activity[1].date=d.activity[0].date
 assert.equal(ctx.virtualActivity(d),null)
})
function walk(node){return [node,...node.children.flatMap(walk)]}
const values=node=>walk(node).map(x=>x.textContent).filter(Boolean)
test('refresh renders verified summary and activity once for verified daily account',async()=>{
 await ui.refresh.refresh()
 const a=ctx.virtualActivity(require('./results.json'))
 assert.ok(a)
 const out=ui.performance.children
 assert.equal(out.length,3)
 assert.equal(walk(ui.performance).filter(x=>x.className==='va-activity-row').length,a.rows.length)
 const v=values(ui.performance)
 for(const label of ['総資産（現金 ＋ 保有株の評価額）','開始からの損益','仮想約定率','平均資金稼働率'])assert.equal(v.filter(x=>x===label).length,1)
 const d=require('./results.json')
 assert.ok(v.includes(ctx.vaMoney(d.equity)))
 assert.ok(v.includes(ctx.vaMoney(d.equity-1000000,true)))
 for(const r of d.records.filter(x=>x.mode==='virtual'&&x.status==='closed').slice(0,3))assert.ok(v.includes(r.symbol))
 for(const p of d.positions)assert.ok(v.includes(p.symbol))
 if(require('./results.json').asOf==='2026-12-21'){
  assert.equal(a.filled,4);assert.equal(a.submitted,5)
  assert.equal(a.average.toFixed(2),'234669.87')
 }
})

test('empty account does not imply successful trades or fabricated activity',()=>{
 const d={status:'verified',start:'2026-12-22',asOf:'2026-12-22',cash:1000000,equity:1000000,positions:[],records:[]}
 const rendered={children:ctx.vaDashboard(d,d.records,'2026-12',ctx.summarize(d.records,'2026-12'))}
 const v=values(rendered)
 assert.ok(v.includes('¥1,000,000'))
 assert.ok(v.includes('—'))
 assert.ok(v.includes('まだ決済した取引はありません。'))
 assert.ok(v.includes('日別の実績データは未連携です。約定率・稼働率は未集計です。'))
})
test('negative realized and unrealized P/L remain distinct; no negative progress width',()=>{
 const d={status:'verified',start:'2026-12-01',asOf:'2026-12-22',cash:850000,equity:970000,positions:[{symbol:'TEST',shares:100,entry:10,close:8,cost:140000}],records:[{id:'test',mode:'virtual',status:'closed',symbol:'CLOSED',netJPY:-10000,closedDate:'2026-12-21'}]}
 const rendered={children:ctx.vaDashboard(d,d.records,'2026-12',ctx.summarize(d.records,'2026-12'))}
 const v=values(rendered)
 assert.ok(v.includes('−¥30,000'))
 assert.ok(v.includes('−¥10,000'))
 assert.ok(v.includes('−¥20,000'))
 assert.ok(v.includes('−100.0%'))
 assert.equal(walk(rendered).find(x=>x.className==='va-progress').children[0].style,'width:0%')
})
