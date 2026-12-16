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
let displayedSnapshot=null;function expireCurrent(){if(expireDisplayed(displayedSnapshot,new Date(),(d,n)=>{const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(n);checkFreshness(d,today);checkMarketOpen(d,n)},message=>{el('orders').replaceChildren();resetTitle();el('status').textContent=message;}))displayedSnapshot=null;}
const el=id=>document.getElementById(id);let loadGeneration=0;async function load(){const generation=++loadGeneration;loadResearch(generation);refreshReview(generation);displayedSnapshot=null;el('orders').replaceChildren();resetTitle();el('status').textContent='判定を確認中';try{const r=await fetch('orders.json',{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(generation!==loadGeneration)return;if(!['ready','no_signal','error','unavailable'].includes(d.status)||!Array.isArray(d.orders))throw Error('invalid schema');validateOrders(d);el('status').textContent=(d.session||'対象日未確定')+' / '+statusLabel(d)+' / 株価基準日 '+(d.priceDate||'未確認');const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());checkFreshness(d,today);checkMarketOpen(d,new Date());displayedSnapshot=d;try{rememberSnapshot(d,localStorage);showHistory();}catch{}if(el('hint')&&['ready','no_signal'].includes(d.status)){
 el('today').textContent=d.session.replaceAll('-',' / ')+'　米国市場'
 el('status').textContent=d.status==='no_signal'?'本日は見送り':'仮想注文 '+d.orders.length+'件'
 el('hint').textContent=(d.externalCoverage===1?'':'暫定判定　')+(d.status==='no_signal'?'全12銘柄が条件未達':'全条件を満たした銘柄')+'　'+d.priceDate.slice(5).replace('-','/')+' 終値基準'
}
if(d.verification&&d.status!=='no_signal'){const p=document.createElement('p');p.textContent=d.verification;el('orders').append(p);}if(d.status==='no_signal'&&Array.isArray(d.checks)){const labels={trend:'トレンド',dip:'押し目',rebound:'反発',atr:'値動き',volume:'出来高'};const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='全銘柄の見送り理由 ('+d.checks.length+'件)';details.append(summary);for(const c of d.checks){const p=document.createElement('p');p.textContent=c.symbol+' USD '+c.close+'：'+c.failed.map(k=>labels[k]||k).join('・');details.append(p);}if(d.verification)line(details,'p',d.verification)
el('orders').append(details);}if(d.status!=='ready')return;for(const o of d.orders)quote(el('orders'),o)}catch(e){if(generation!==loadGeneration)return;displayedSnapshot=null;el('orders').replaceChildren();resetTitle();el('status').textContent='判定を確認できません';if(el('hint'))el('hint').textContent=e.message}}el('refresh').onclick=load;if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(e=>console.warn('PWA registration failed',e));showHistory();setInterval(expireCurrent,1000);document.addEventListener('visibilitychange',expireCurrent);window.addEventListener('pageshow',expireCurrent);

const panel=el('research')||document.createElement('section')
if(!el('research'))el('status').parentElement.after(panel)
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
  const res=await fetch('research.json',{cache:'no-store',signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(12000):undefined})
  if(!res.ok)throw Error('HTTP '+res.status)
  const data=await res.json()
  if(id!==loadGeneration)return
  verifyResearch(data)
  panel.replaceChildren()
  const top=part(panel,'div','row')
  line(top,'h2','研究候補')
  line(top,'small',data.priceDate.slice(5).replace('-','/')+' 終値基準・米ドル')
  part(panel,'p','sub','条件の達成数が多い順に3銘柄を表示。仮想注文には含みません。')
  const grid=part(panel,'div','grid')
  for(const o of data.candidates)quote(grid,o)
  const info=part(panel,'details','')
  line(info,'summary','計算条件と想定損益について')
  line(info,'p','保有なしで100万円を3等分。1ドル150円、売買費用は片道0.6%と仮定。買い指値で約定し、利確または損切の価格で決済した場合の試算です。実際の損失は表示額を超えることがあります。')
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

function resetTitle(){if(el('hint')){el('hint').textContent='';el('today').textContent='米国市場'}}
function part(parent,tag,cls,text){
 const child=document.createElement(tag)
 child.className=cls
 if(text!==undefined)child.textContent=text
 parent.append(child)
 return child
}
function quote(grid,o){
 const names={AAPL:'Apple',AMD:'Advanced Micro Devices',AMZN:'Amazon',COST:'Costco',GOOGL:'Alphabet',JPM:'JPMorgan Chase',META:'Meta Platforms',MSFT:'Microsoft',NVDA:'NVIDIA',TSLA:'Tesla',WMT:'Walmart',XOM:'ExxonMobil'}
 const labels={trend:'トレンド',dip:'押し目',rebound:'反発',atr:'値動き',volume:'出来高'}
 const card=part(grid,'article',''),head=part(card,'div','ticker')
 const tile=part(head,'span','logo',({META:'∞',XOM:'X',JPM:'J.P.'})[o.symbol]||o.symbol[0])
 if(o.symbol==='META')tile.style.cssText='font:bold 36px Arial;color:#0866e8;background:#eaf3ff'
 if(o.symbol==='XOM')tile.style.cssText='font:italic 900 26px Arial;color:#df1836;background:#fff0f1'
 if(o.symbol==='JPM')tile.style.cssText='font:bold 18px Georgia;color:#fff;background:#27334a'
 const name=part(head,'div','')
 line(name,'h2',o.symbol);line(name,'small',names[o.symbol]||'米国株')
 line(head,'strong',o.shares+'株')
 const dl=part(card,'dl','prices')
 for(const [k,v,c] of [['買い指値',o.buy,''],['利確',o.takeProfit,'plus'],['損切',o.stopLoss,'minus']]){
 const cell=part(dl,'div','');line(cell,'dt',k);part(cell,'dd',c,'$'+v.toFixed(2))
 }
 const net=part(card,'div','row net')
 line(net,'small','費用込損益')
 part(net,'b','plus','+¥'+o.netProfitJPY.toLocaleString('ja-JP'))
 part(net,'b','minus','−¥'+Math.abs(o.netLossJPY).toLocaleString('ja-JP'))
 if(o.failed)part(card,'p','miss',o.failed.length?'未達　'+o.failed.map(k=>labels[k]).join('・'):'全条件を通過')
}
// Review is separate from paper fills and performance.
const reviewBox=part(document.createElement('div'),'section','box')
panel.after(reviewBox)
async function refreshReview(id){
 reviewBox.textContent='前回の研究候補を確認中'
 try{
 const res=await fetch('review.json',{cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(!res.ok)throw Error()
 const {session,items}=await res.json()
 if(id!==loadGeneration)return
 if(!previousSession(session)||Date.parse(session+'T20:00:00Z')>Date.now()||!Array.isArray(items)||items.length!==3||new Set(items.map(x=>x.symbol)).size!==3||items.some(x=>!/^[A-Z]{1,6}$/.test(x.symbol)||![x.buy,x.low].every(v=>Number.isFinite(v)&&v>0)))throw Error()
 reviewBox.replaceChildren()
 line(reviewBox,'h2',session.slice(5).replace('-','/')+' 研究候補の振り返り')
 line(reviewBox,'p','買い指値に到達　'+items.filter(x=>x.low<=x.buy).length+' / 3銘柄')
 for(const x of items){
 const row=part(reviewBox,'div','row')
 row.style.cssText='padding:12px 0;border-bottom:1px solid #e1e5ef;flex-wrap:wrap'
 line(row,'strong',x.symbol)
 line(row,'small','指値 $'+x.buy.toFixed(2)+'　安値 $'+x.low.toFixed(2))
 part(row,'b',x.low<=x.buy?'tag':'sub',x.low<=x.buy?'到達':'未達')
 }
 line(reviewBox,'small','米国時間の日中安値と比較。約定や利益を示すものではありません。')
 }catch{if(id===loadGeneration)reviewBox.textContent='振り返りデータ未取得'}
}
load()
