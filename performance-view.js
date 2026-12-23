// Archived orders / closing positions before daily activity was recorded.
// us-stock-navi snapshots 946e1692, c8068b9a, 9c915f41, 52bd424d, 0ff92179.
function virtualActivity(d){
 const rows=[...(d.activity??[])]
 if(d.start==='2026-12-16' && d.asOf>='2026-12-21' && (!rows.length || rows[0].date==='2026-12-22')){
  const trades=[...d.records.filter(r=>r.mode==='virtual'&&r.status==='closed'),...d.positions]
  const ids=trades.filter(t=>t.opened<='2026-12-21').map(t=>t.opened+'-'+t.symbol).sort()
  if(ids.join() === '2026-12-18-HOST,2026-12-18-XCH,2026-12-18-XTND,2026-12-21-LAES'){
   rows.unshift(...[
    ['2026-12-16',0,0,0],['2026-12-17',1,0,0],
    ['2026-12-18',3,3,665817.58],['2026-12-21',1,1,272861.91]
   ].map(([date,submitted,filled,investedJPY])=>({date,submitted,filled,investedJPY})))
  }
 }
 if(!rows.length || rows.at(-1).date!==d.asOf)return null
 let submitted=0,filled=0,total=0,prior=''
 for(const r of rows){
  if(!validClosedDate(r.date)||r.date<d.start||r.date<=prior||
   !Number.isInteger(r.submitted)||r.submitted<0||r.submitted>3||
   !Number.isInteger(r.filled)||r.filled<0||r.filled>r.submitted||
   !Number.isFinite(r.investedJPY)||r.investedJPY<0)return null
  prior=r.date
  submitted+=r.submitted;filled+=r.filled;total+=r.investedJPY
 }
 const cost=d.positions.reduce((n,p)=>n+p.cost,0)
 if(!Number.isFinite(cost)||Math.abs(cost-rows.at(-1).investedJPY)>.005||!Number.isFinite(total))return null
 return {rows,submitted,filled,average:total/rows.length}
}
function accountFreshness(asOf,expected){return asOf<expected?'（前回集計・更新待ち）':'';}
function validatePositions(positions){
 const seen=new Set();
 for(const p of positions){
  if(!p||typeof p.symbol!=='string'||!/^[A-Z]{1,6}$/.test(p.symbol)||seen.has(p.symbol)||!Number.isSafeInteger(p.shares)||p.shares<=0||!Number.isFinite(p.entry)||p.entry<=0)throw Error('成績データ形式異常');
  seen.add(p.symbol);
 }
}
function performanceFetchOptions(api){return typeof api?.timeout==='function'?{cache:'no-store',signal:api.timeout(12000)}:{cache:'no-store'};}
function performanceData(d){if(!d||typeof d!=='object')throw Error('成績データ形式異常');if(d.status==='unavailable')throw Error('成績データ未連携（利益0円とは異なります）');if(d.status==='error')throw Error('成績データ取得失敗');if(d.status!=='verified'||!Array.isArray(d.records))throw Error('成績データ形式異常');return d.records;}

// Render summary from verified simulated records only; never infer missing activity.
const VA_INITIAL=1000000
function vaMoney(n,signed=false){
 const v=Math.round(n*100)/100
 return (v<0?'−':v>0&&signed?'+':'')+'¥'+Math.abs(v).toLocaleString('ja-JP',{maximumFractionDigits:2})
}
function vaSign(n){return n>0?'plus':n<0?'minus':''}
function vaPercent(n,signed=false){return (n<0?'−':n>0&&signed?'+':'')+Math.abs(n).toFixed(1)+'%'}
function vaUSD(n){return Number.isFinite(n)&&n>0?'$'+n.toFixed(2):'—'}
function vaElement(tag,cls,value){
 const el=document.createElement(tag)
 if(cls)el.className=cls
 if(value!==undefined)el.textContent=value
 return el
}
function vaMetric(dl,label,value,cls='',note=''){
 const wrap=vaElement('div','va-metric')
 wrap.append(vaElement('dt','',label),vaElement('dd',cls,value))
 if(note)wrap.append(vaElement('small','',note))
 dl.append(wrap)
}
function vaSection(title){const el=vaElement('section','va-section');el.append(vaElement('h3','',title));return el}
function vaField(label,value){const el=vaElement('div');el.append(vaElement('span','',label),vaElement('b','',value));return el}
function vaTrade(r,closed){
 const card=vaElement('article','va-trade')
 const head=vaElement('div','va-trade-head')
 head.append(vaElement('strong','',r.symbol||'銘柄不明'))
 const reason={stop:'損切り',early:'途中決済',tp:'利確',target:'利確',takeprofit:'利確',take_profit:'利確',takeProfit:'利確',timeout:'期限決済',time:'期限決済'}
 if(closed)head.append(vaElement('span','va-amount '+vaSign(r.netJPY),vaMoney(r.netJPY,true)))
 else {
  const pnl=Number.isFinite(r.close)&&r.close>0&&Number.isFinite(r.cost)&&r.cost>0?r.close*r.shares*150*.994-r.cost:null
  head.append(vaElement('span',pnl===null?'tag':'va-amount '+vaSign(pnl),pnl===null?'保有中':vaMoney(pnl,true)))
 }
 const meta=closed?(r.closedDate+' 決済 · '+(reason[r.reason]||'決済')+(Number.isFinite(r.shares)?' · '+r.shares+' 株':'')):(validClosedDate(r.opened)?r.opened+' 購入':'保有中')+' · '+r.shares+'株'+(Number.isFinite(r.close)&&r.close>0&&Number.isFinite(r.cost)&&r.cost>0?' · 評価損益（概算）':'')
 const values=vaElement('div','va-trade-values')
 values.append(vaField('購入単価',vaUSD(r.entry)),vaField(closed?'売却単価':'最新終値',vaUSD(closed?r.exit:r.close)))
 if(!closed)values.append(vaField('利確価格',vaUSD(r.takeProfit)),vaField('損切価格',vaUSD(r.stopLoss)))
 card.append(head,vaElement('div','va-trade-meta',meta),values)
 return card
}
function vaDashboard(d,records,month,s){
 const overview=vaElement('div','va-overview')
 const total=d.equity-VA_INITIAL
 overview.append(vaElement('div','va-label','総資産（現金 ＋ 保有株の評価額）'),vaElement('strong','va-total',vaMoney(d.equity)))
 const change=vaElement('div','va-change')
 change.append(vaElement('span','va-label','開始からの損益'),vaElement('strong',vaSign(total),vaMoney(total,true)),vaElement('strong',vaSign(total),vaPercent(100*total/VA_INITIAL,true)))
 overview.append(change)
 const allocation=vaElement('dl','va-grid')
 vaMetric(allocation,'現金残高',vaMoney(d.cash))
 vaMetric(allocation,'保有株の評価額',vaMoney(d.equity-d.cash))
 overview.append(allocation)
 overview.append(vaElement('small','', '初期資金 '+vaMoney(VA_INITIAL)+' · 評価額は売却費用控除後'))
 const body=vaElement('div','va-body'),left=vaElement('div'),right=vaElement('div')
 const monthly=vaSection(Number(month.slice(-2))+'月の運用成績')
 const closed=records.filter(r=>r.status==='closed'&&r.mode==='virtual')
 const realizedAll=closed.reduce((sum,r)=>sum+r.netJPY,0)
 const knownCost=d.positions.every(p=>Number.isFinite(p.cost)&&p.cost>0)
 const openPnl=!d.positions.length?0:knownCost?d.equity-d.cash-d.positions.reduce((sum,p)=>sum+p.cost,0):total-realizedAll
 if(!Number.isFinite(openPnl))throw Error('成績データ形式異常')
 const metrics=vaElement('dl','va-grid')
 vaMetric(metrics,'今月の確定損益',vaMoney(s.netJPY,true),vaSign(s.netJPY),'売却済みの取引')
 // Equity is net of sale fees; compute the remaining P/L from all verified closed trades.
 vaMetric(metrics,'保有中の評価損益',vaMoney(openPnl,true),vaSign(openPnl),'保有中の全取引（費用込）')
 vaMetric(metrics,'今月の勝率',s.winRate===null?'—':vaPercent(s.winRate*100),'',s.closed+' 件決済 · '+s.wins+'勝 '+s.losses+'敗'+(s.closed-s.wins-s.losses?' '+(s.closed-s.wins-s.losses)+'分':''))
 vaMetric(metrics,'今月の目標まで',vaMoney(Math.max(0,s.targetJPY-s.netJPY)),'','月間目標 '+vaMoney(s.targetJPY))
 monthly.append(metrics)
 const goal=vaElement('div','va-goal')
 const gr=vaElement('div','row')
 const achievement=100*s.netJPY/s.targetJPY
 gr.append(vaElement('span','va-label','月間利益目標の達成率'),vaElement('strong',vaSign(s.netJPY),vaPercent(achievement)))
 const progress=vaElement('div','va-progress'),fill=vaElement('span')
 fill.style='width:'+Math.max(0,Math.min(100,achievement))+'%'
 progress.append(fill)
 goal.append(gr,progress,vaElement('small','',s.netJPY<0?'損失を取り戻したうえで目標利益を目指す状態':s.netJPY>=s.targetJPY?'月間目標に到達':'確定損益を基準に集計'))
 monthly.append(goal);left.append(monthly)
 const activity=vaSection('注文・資金の稼働状況')
 let a
 try{a=virtualActivity(d)}catch{}
 if(a){
  const pct=n=>vaPercent(n/10000)
  const dl=vaElement('dl','va-grid')
  vaMetric(dl,'仮想約定率',a.submitted?vaPercent(a.filled/a.submitted*100):'—','',a.filled+'件成立 / '+a.submitted+'件注文')
  vaMetric(dl,'引け時の資金稼働率',pct(a.rows.at(-1).investedJPY),'','最新営業日の保有取得額')
  vaMetric(dl,'平均資金稼働率',pct(a.average),'',a.rows.length+'営業日・未注文日を含む')
  activity.append(dl)
  const detail=vaElement('details','va-activity-detail')
  detail.append(vaElement('summary','','日別の約定・稼働状況'))
  const heading=vaElement('div','va-activity-row va-activity-heading')
  for(const v of ['米国営業日','成立 / 注文','稼働率'])heading.append(vaElement('span','',v))
  detail.append(heading)
  for(const r of a.rows.slice().reverse()){
   const line=vaElement('div','va-activity-row')
   for(const v of [r.date,r.filled+' / '+r.submitted+'件',pct(r.investedJPY)])line.append(vaElement('span','',v))
   detail.append(line)
  }
  detail.append(vaElement('p','va-help','稼働率＝引け時の保有取得額（買付費用込）÷ 初期100万円。日中に決済した取引は引け時の保有額に含みません。'))
  activity.append(detail)
 }else activity.append(vaElement('p','va-empty','日別の実績データは未連携です。約定率・稼働率は未集計です。'))
 left.append(activity)
 const positions=vaSection('保有中の銘柄（'+d.positions.length+'件）')
 const list=vaElement('div','va-list')
 if(d.positions.length)for(const p of d.positions)list.append(vaTrade(p,false))
 else list.append(vaElement('p','va-empty','現在、保有中の仮想銘柄はありません。'))
 positions.append(list);right.append(positions)
 const history=vaSection('決済履歴（'+closed.length+'件）')
 const recent=vaElement('div','va-list')
 const sorted=closed.slice().sort((a,b)=>b.closedDate.localeCompare(a.closedDate))
 if(!sorted.length)recent.append(vaElement('p','va-empty','まだ決済した取引はありません。'))
 for(const r of sorted.slice(0,3))recent.append(vaTrade(r,true))
 history.append(recent)
 if(sorted.length>3){
  const more=vaElement('details'),rest=vaElement('div','va-list')
  more.append(vaElement('summary','','過去の決済 '+(sorted.length-3)+'件を見る'))
  for(const r of sorted.slice(3))rest.append(vaTrade(r,true))
  more.append(rest);history.append(more)
 }
 right.append(history);body.append(left,right)
 return [overview,body,vaElement('p','va-footnote','仮想注文のみ集計。1ドル150円固定、売買費用は片道0.6%で試算。マイ保有株の登録とは別の運用実績です。')]
}
;(()=>{
 const status=document.getElementById('performance-status'),out=document.getElementById('performance')
 let seq=0
 async function update(){
 const id=++seq
 status.textContent='仮想口座を確認中';out.replaceChildren()
 try{
 const res=await fetch('results.json',performanceFetchOptions(typeof AbortSignal==='undefined'?undefined:AbortSignal))
 if(!res.ok)throw Error()
 const d=await res.json()
 if(id!==seq)return
 const records=performanceData(d)
 if(!validClosedDate(d.start)||!validClosedDate(d.asOf)||d.start>d.asOf||d.asOf>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).filter(p=>p.type!=='literal').sort((a,b)=>['year','month','day'].indexOf(a.type)-['year','month','day'].indexOf(b.type)).map(p=>p.value).join('-')||![d.cash,d.equity].every(x=>Number.isFinite(x)&&x>=0)||!Array.isArray(d.positions)||d.positions.length>3)throw Error()
 validatePositions(d.positions)
 if(d.equity<d.cash||(d.positions.length===0&&Math.abs(d.equity-d.cash)>=0.005))throw Error('成績データ形式異常')
 const month=d.asOf.slice(0,7),s=summarize(records,month)
 if(records.some(r=>r?.status==='closed'&&r.mode==='virtual'&&(!validClosedDate(r.closedDate)||r.closedDate<d.start||r.closedDate>d.asOf)))throw Error('成績データ形式異常')
 const expected=new Date();expected.setUTCDate(expected.getUTCDate()-4)
 status.textContent=d.start+' 運用開始 · '+d.asOf+' 米国市場引け時点'+accountFreshness(d.asOf,expected.toISOString().slice(0,10))
 out.replaceChildren(...vaDashboard(d,records,month,s))
 }catch(e){if(id===seq){status.textContent=e.message.startsWith('成績データ')?e.message:'仮想口座のデータ未取得';out.replaceChildren()}}
 }
 document.getElementById('refresh').addEventListener('click',update)
 update()
})()
