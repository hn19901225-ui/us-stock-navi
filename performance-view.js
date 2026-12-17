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
 row(+month.slice(-2)+'月の決済損益',money(s.netJPY))
 row('決済数 / 勝率',s.closed+' 件 / '+(s.winRate===null?'—':(100*s.winRate).toFixed(1)+'%'))
 row('目標達成率',(100*s.netJPY/s.targetJPY).toFixed(1)+'%')
 const expected=new Date(); expected.setUTCDate(expected.getUTCDate()-4);
 status.textContent=d.start+' 開始 · '+d.asOf+' 終了時点（米国）'+accountFreshness(d.asOf,expected.toISOString().slice(0,10))
 const note=document.createElement('small')
 note.textContent='仮想注文のみ集計。1ドル150円、売買費用は片道0.6%で試算。'
 out.replaceChildren(dl,note)
 }catch(e){if(id===seq){status.textContent=e.message.startsWith('成績データ')?e.message:'仮想口座のデータ未取得';out.replaceChildren()}}
 }
 document.getElementById('refresh').addEventListener('click',update)
 update()
})()

// 2026-12-17: position validation regression, 7 equivalent cases passed.
