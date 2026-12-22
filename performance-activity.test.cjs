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
test('refresh renders activity once for verified daily account',async()=>{
 await ui.refresh.refresh()
 const a=ctx.virtualActivity(require('./results.json'))
 assert.ok(a)
 const out=ui.performance.children
 assert.equal(out.length,3)
 assert.equal(out[2].children.length,a.rows.length+2)
 assert.ok(out[0].children.some(c=>c.textContent==='仮想約定率'))
 if(require('./results.json').asOf==='2026-12-21'){
  assert.equal(a.filled,4);assert.equal(a.submitted,5)
  assert.equal(a.average.toFixed(2),'234669.87')
 }
})
