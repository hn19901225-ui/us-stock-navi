function statusLabel(d){const label={ready:'注文候補',no_signal:'全銘柄見送り',error:'取得エラー',unavailable:'未連携'}[d.status];return ['ready','no_signal'].includes(d.status)&&d.externalCoverage!==1?'暫定・'+label:label;}
// NYSE scheduled full-day closures for 2026 and 2027; fail closed outside coverage.
const closures=new Set(['2026-01-01','2026-01-19','2026-02-16','2026-04-03','2026-05-25','2026-06-19','2026-07-03','2026-09-07','2026-11-26','2026-12-25','2027-01-01','2027-01-18','2027-02-15','2027-03-26','2027-05-31','2027-06-18','2027-07-05','2027-09-06','2027-11-25','2027-12-24']);
function previousSession(session){if(typeof session!=='string'||!/^(2026|2027)-\d{2}-\d{2}$/.test(session))return null;const d=new Date(session+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==session||closures.has(session)||[0,6].includes(d.getUTCDay()))return null;for(let i=0;i<10;i++){d.setUTCDate(d.getUTCDate()-1);const s=d.toISOString().slice(0,10);if(!/^(2026|2027)-/.test(s))return null;if(![0,6].includes(d.getUTCDay())&&!closures.has(s))return s;}return null;}
function checkMarketOpen(d,now){if(!['ready','no_signal'].includes(d.status))return;const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));const date=p.year+'-'+p.month+'-'+p.day;if(d.session===date&&Number(p.hour)*60+Number(p.minute)>=570)throw Error('開場済み・事前注文期限切れ');}
function checkProfitSigns(o){return Number.isFinite(o.netProfitJPY)&&o.netProfitJPY>0&&Number.isFinite(o.netLossJPY)&&o.netLossJPY<0;}
function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s;}
function checkFreshness(d,today){if(!['ready','no_signal'].includes(d.status))return; if(!validDate(d.session)||!validDate(d.priceDate)||d.priceDate>=d.session)throw Error('取引日・株価基準日異常');if(d.session<today)throw Error('過去の注文情報・発注不可');if(d.session!==today)throw Error('本日の取引日ではありません・発注不可');if(d.priceDate>today)throw Error('未来の株価基準日・再取得必要');if(previousSession(d.session)!==d.priceDate)throw Error('直前取引日の株価ではありません・再取得必要');const ahead=(Date.parse(d.session)-Date.parse(today))/86400000;if(ahead>4)throw Error('取引日が遠すぎる');}
function validateNoSignal(d){if(d.status!=='no_signal')return;const expected=['AAPL','AMD','AMZN','COST','GOOGL','JPM','META','MSFT','NVDA','TSLA','WMT','XOM'];const gates=['trend','dip','rebound','atr','volume'];if(!Array.isArray(d.checks)||d.checks.length!==expected.length)throw Error('判定銘柄不足・再取得必要');const seen=new Set();for(const c of d.checks){if(!c||!expected.includes(c.symbol)||seen.has(c.symbol)||!Number.isFinite(c.close)||c.close<=0||!Array.isArray(c.failed)||!c.failed.length||new Set(c.failed).size!==c.failed.length||c.failed.some(k=>!gates.includes(k))||('match' in c&&c.match!==true))throw Error('見送り判定異常・再取得必要');seen.add(c.symbol);}}
function validateOrders(d){validateNoSignal(d);if(d.status==='ready'){if(!d.orders.length||d.orders.length>3)throw Error('注文件数異常');const seen=new Set();for(const o of d.orders){if(!o||typeof o.symbol!=='string'||!/^[A-Z][A-Z0-9.-]{0,9}$/.test(o.symbol)||seen.has(o.symbol)||!Number.isSafeInteger(o.shares)||o.shares<=0||![o.buy,o.takeProfit,o.stopLoss,o.netProfitJPY,o.netLossJPY].every(Number.isFinite)||!checkProfitSigns(o)||!(o.stopLoss>0&&o.stopLoss<o.buy&&o.buy<o.takeProfit))throw Error('注文データ異常');seen.add(o.symbol)}}else if(d.orders.length)throw Error('判定と注文の不一致');return true;}
function rememberSnapshot(d,storage){if(!['ready','no_signal'].includes(d.status)||!/^\d{4}-\d{2}-\d{2}$/.test(d.session||'')||!Array.isArray(d.orders))return [];let rows=[];try{rows=JSON.parse(storage.getItem('navi-history-v1')||'[]');if(!Array.isArray(rows))rows=[];}catch{}rows=rows.filter(x=>x&&x.session!==d.session);rows.push({session:d.session,priceDate:d.priceDate,status:d.status,externalCoverage:d.externalCoverage,orders:d.orders});rows.sort((a,b)=>b.session.localeCompare(a.session));rows=rows.slice(0,90);storage.setItem('navi-history-v1',JSON.stringify(rows));return rows;}function showHistory(){const target=el('history');if(!target)return;target.replaceChildren();try{const rows=JSON.parse(localStorage.getItem('navi-history-v1')||'[]');for(const d of rows){const p=document.createElement('p');p.textContent=d.session+' / '+(d.externalCoverage!==1?'暫定・':'')+(d.status==='no_signal'?'見送り':d.orders.map(o=>o.symbol+' '+o.shares+'株').join('、'));target.append(p);}if(!rows.length)target.textContent='履歴なし';}catch{target.textContent='履歴を取得できません';}}
function expireDisplayed(snapshot,now,check,clear){if(!snapshot)return false;try{check(snapshot,now);return false}catch(e){clear(e.message);return true}}
let displayedSnapshot=null;function expireCurrent(){if(expireDisplayed(displayedSnapshot,new Date(),(d,n)=>{const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(n);checkFreshness(d,today);checkMarketOpen(d,n)},message=>{el('orders').replaceChildren();el('status').textContent=message;}))displayedSnapshot=null;}
const el=id=>document.getElementById(id);let loadGeneration=0;async function load(){const generation=++loadGeneration;loadResearch(generation);displayedSnapshot=null;el('orders').replaceChildren();el('status').textContent='取得中';try{const r=await fetch('orders.json',{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(generation!==loadGeneration)return;if(!['ready','no_signal','error','unavailable'].includes(d.status)||!Array.isArray(d.orders))throw Error('invalid schema');validateOrders(d);el('status').textContent=(d.session||'対象日未確定')+' / '+statusLabel(d)+' / 株価基準日 '+(d.priceDate||'未確認');const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());checkFreshness(d,today);checkMarketOpen(d,new Date());displayedSnapshot=d;try{rememberSnapshot(d,localStorage);showHistory();}catch{}if(d.verification){const p=document.createElement('p');p.textContent=d.verification;el('orders').append(p);}if(d.status==='no_signal'&&Array.isArray(d.checks)){const labels={trend:'トレンド',dip:'押し目',rebound:'反発',atr:'値動き',volume:'出来高'};const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='全銘柄の見送り理由 ('+d.checks.length+'件)';details.append(summary);for(const c of d.checks){const p=document.createElement('p');p.textContent=c.symbol+' USD '+c.close+'：'+c.failed.map(k=>labels[k]||k).join('・');details.append(p);}el('orders').append(details);}if(d.status!=='ready')return;for(const o of d.orders.slice(0,3)){const a=document.createElement('article'),h=document.createElement('h2');h.textContent=o.symbol;a.append(h);const dl=document.createElement('dl');for(const [k,v] of [['買い指値 USD',o.buy],['利確 USD',o.takeProfit],['損切 USD',o.stopLoss],['株数',o.shares],['想定純利益 円',o.netProfitJPY],['想定純損失 円',o.netLossJPY]]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v??'未確定';dl.append(dt,dd)}a.append(dl);el('orders').append(a)}}catch(e){if(generation!==loadGeneration)return;displayedSnapshot=null;el('orders').replaceChildren();el('status').textContent='取得エラー: '+e.message}}el('refresh').onclick=load;if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(e=>console.warn('PWA registration failed',e));showHistory();setInterval(expireCurrent,1000);document.addEventListener('visibilitychange',expireCurrent);window.addEventListener('pageshow',expireCurrent);

const panel=document.createElement('section')
el('status').parentElement.after(panel)
let researchSnapshot=null
function verifyResearch(d){
 if(d?.paperOnly!==true||!Array.isArray(d.candidates)||d.candidates.length!==3)throw Error('候補データ不備')
 const snapshot={status:'ready',session:d.session,priceDate:d.priceDate,orders:d.candidates}
 validateOrders(snapshot)
 for(const o of snapshot.orders){
   if(!Array.isArray(o.failed)||new Set(o.failed).size!==o.failed.length||
      o.failed.some(k=>!['trend','dip','rebound','atr','volume'].includes(k)))throw Error('条件データ不備')
 }
 const now=new Date()
 checkFreshness(snapshot,new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(now))
 checkMarketOpen(snapshot,now)
 return snapshot
}
function line(parent,tag,value){
 const node=document.createElement(tag)
 node.textContent=value
 parent.append(node)
}
async function loadResearch(id){
 researchSnapshot=null
 panel.textContent='研究候補を確認中'
 try{
  const res=await fetch('research.json',{cache:'no-store',signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  const data=await res.json()
  if(id!==loadGeneration)return
  verifyResearch(data)
  panel.replaceChildren()
  line(panel,'h2','研究候補 上位3銘柄')
  line(panel,'p',data.session+' 米国時間 ／ '+data.priceDate+' 終値基準')
  line(panel,'p','条件未達を含む仮想計算です。注文・約定実績には含みません。')
  const labels={trend:'トレンド',dip:'押し目',rebound:'反発',atr:'値動き',volume:'出来高'}
  for(const o of data.candidates){
   const card=document.createElement('article')
   line(card,'h2',o.symbol+'　'+o.shares+'株')
   line(card,'p',o.failed.length?'未達　'+o.failed.map(k=>labels[k]).join('・'):'全条件を通過')
   const dl=document.createElement('dl')
   for(const [label,value] of [['買い指値',o.buy],['利確',o.takeProfit],['損切',o.stopLoss]]){
    line(dl,'dt',label);line(dl,'dd','$'+value.toFixed(2))
   }
   card.append(dl)
   line(card,'p','費用込み想定損益　+'+o.netProfitJPY.toLocaleString('ja-JP')+'円 ／ '+o.netLossJPY.toLocaleString('ja-JP')+'円')
   panel.append(card)
  }
  line(panel,'small','100万円を3等分・保有なし・1ドル150円・片道0.6%・指定価格での約定を仮定')
  researchSnapshot=data
 }catch(e){if(id===loadGeneration)panel.textContent='研究候補を表示できません　'+e.message}
}
function expireResearch(){
 if(!researchSnapshot)return
 try{verifyResearch(researchSnapshot)}catch(e){researchSnapshot=null;panel.textContent='研究候補　'+e.message}
}
setInterval(expireResearch,1000)
document.addEventListener('visibilitychange',expireResearch)
window.addEventListener('pageshow',expireResearch)

load()
