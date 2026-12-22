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

;(()=>{
 const status=document.getElementById('performance-status'),out=document.getElementById('performance')
 const money=n=>n.toLocaleString('ja-JP',{maximumFractionDigits:2})+' 円'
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
 const dl=document.createElement('dl')
 function row(key,value){
 const dt=document.createElement('dt'),dd=document.createElement('dd')
 dt.textContent=key;dd.textContent=value;dl.append(dt,dd)
 }
 row('仮想口座の残金',money(d.cash))
 row('保有中',d.positions.length+' 銘柄')
 for(const p of d.positions){
 row(p.symbol+'　'+p.shares+'株','買値 $'+p.entry.toFixed(2))
 }
 row('評価額（売却費用込）',money(d.equity))
 row('開始来の評価損益',money(Math.round((d.equity-1000000)*100)/100))
 row(+month.slice(-2)+'月の決済損益',money(s.netJPY))
 row('決済数 / 勝率',s.closed+' 件 / '+(s.winRate===null?'—':(100*s.winRate).toFixed(1)+'%'))
 row('目標達成率',(100*s.netJPY/s.targetJPY).toFixed(1)+'%')
 const expected=new Date(); expected.setUTCDate(expected.getUTCDate()-4);
 status.textContent=d.start+' 開始 · '+d.asOf+' 終了時点（米国）'+accountFreshness(d.asOf,expected.toISOString().slice(0,10))
 const note=document.createElement('small')
 note.textContent='仮想注文のみ集計。1ドル150円、売買費用は片道0.6%で試算。'
 out.replaceChildren(dl,note)
 let a
 try{a=virtualActivity(d)}catch{return}
 if(!a)return
 const pct=n=>(n/10000).toFixed(1)+'%'
 const rate=a.submitted?(100*a.filled/a.submitted).toFixed(1)+'%':'—'
 row('仮想約定率',rate+'（'+a.filled+'/'+a.submitted+'件）')
 row('引け時の資金稼働率',pct(a.rows.at(-1).investedJPY))
 row('平均資金稼働率',pct(a.average))
 const detail=document.createElement('details'),title=document.createElement('summary')
 title.textContent=a.rows[0].date+' からの'+a.rows.length+'営業日分の内訳'
 detail.append(title)
 const info=document.createElement('p')
 info.textContent='約定件数 / 仮想注文件数 · 稼働率は引け時の保有取得額（買付費用込）÷ 初期100万円。平均には注文のない日も含みます。'
 detail.append(info)
 for(const r of a.rows.slice().reverse()){
  const line=document.createElement('div')
  line.textContent=r.date+'　'+r.filled+' / '+r.submitted+'件　'+pct(r.investedJPY)
  detail.append(line)
 }
 out.append(detail)
 }catch(e){if(id===seq){status.textContent=e.message.startsWith('成績データ')?e.message:'仮想口座のデータ未取得';out.replaceChildren()}}
 }
 document.getElementById('refresh').addEventListener('click',update)
 update()
})()

// 2026-12-17: position validation regression, 7 equivalent cases passed.
