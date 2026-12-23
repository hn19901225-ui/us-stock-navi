// Legacy issuer labels only. Current screens use the SIP universe.
const issuerNames=Object.freeze({
 "NVDA": "NVIDIA",
 "MU": "Micron Technology",
 "AMD": "Advanced Micro Devices",
 "AAPL": "Apple",
 "SPCX": "SpaceX",
 "TSLA": "Tesla",
 "MSFT": "Microsoft",
 "AMZN": "Amazon",
 "AVGO": "Broadcom",
 "SNDK": "Sandisk",
 "GOOGL": "Alphabet",
 "META": "Meta Platforms",
 "INTC": "Intel",
 "TSM": "TSMC",
 "LLY": "Eli Lilly and Company",
 "MRVL": "Marvell Technology",
 "PANW": "Palo Alto Networks",
 "ORCL": "Oracle",
 "PLTR": "Palantir Technologies",
 "DELL": "Dell Technologies",
 "CRWD": "CrowdStrike Holdings",
 "WMT": "Walmart",
 "BE": "Bloom Energy",
 "GEV": "GE Vernova",
 "V": "Visa Inc.",
 "COST": "Costco Wholesale",
 "NBIS": "Nebius Group",
 "CSCO": "Cisco Systems",
 "CRWV": "CoreWeave",
 "MSTR": "Strategy",
 "JPM": "JPMorgan Chase",
 "AMAT": "Applied Materials",
 "LRCX": "Lam Research",
 "ASML": "ASML Holding",
 "LITE": "Lumentum Holdings",
 "NFLX": "Netflix",
 "JNJ": "Johnson & Johnson",
 "XOM": "ExxonMobil",
 "TXN": "Texas Instruments",
 "STX": "Seagate Technology Holdings",
 "APP": "AppLovin",
 "GS": "Goldman Sachs",
 "BAC": "Bank of America",
 "SNOW": "Snowflake",
 "MRNA": "Moderna",
 "COHR": "Coherent",
 "WDC": "Western Digital",
 "ADI": "Analog Devices",
 "KO": "The Coca-Cola Company",
 "NET": "Cloudflare"
})
const screenedNames=Object.keys(issuerNames)
const screenVersion='us50-v1'
const gateLabels={trend:'トレンド',dip:'押し目',rebound:'反発',atr:'値動き',volume:'出来高'}
const skipLabels={held:'保有中',slots:'保有枠の上限',budget:'資金・費用条件',raw_price_unverified:'未調整価格未確認',unsupported_order_symbol:'注文銘柄形式非対応',budget_or_net_pnl:'資金・費用条件'}
const excludedLabels={missing_sip_daily:'SIP日足欠損',incomplete_21_sessions:'21営業日の履歴不足',invalid_ohlcv_or_atr_levels:'OHLCVまたはATR価格条件不適合'}
const fullMarket=d=>/^alpaca-sip-[a-f0-9]{64}$/.test(d.universeId||'')

/* Issuer metadata is supplementary; pricing and order validation are unchanged. */
let directoryData=null, profileData=null, companyPromise=null
function validCompanySymbol(s){return typeof s==='string'&&/^[A-Z0-9][A-Z0-9.\/-]{0,19}$/.test(s)}
function readCompanyFiles(){
 if(companyPromise)return companyPromise
 const get=async file=>{try{const r=await fetch(file,{cache:'no-store',signal:requestSignal()});return r.ok?await r.json():null}catch{return null}}
 companyPromise=Promise.all([get('company-names.json'),get('company-profiles.json')]).then(([d,p])=>{
   directoryData=d&&validDate(d.session)&&validDate(d.priceDate)&&d.names&&typeof d.names==='object'&&!Array.isArray(d.names)?d:null
   profileData=p&&validDate(p.session)&&p.profiles&&typeof p.profiles==='object'&&!Array.isArray(p.profiles)?p:null
 }).catch(()=>{}).finally(()=>{companyPromise=null})
 return companyPromise
}
function issuerProfile(symbol){
 const p=profileData?.profiles
 const v=p&&Object.hasOwn(p,symbol)?p[symbol]:null
 if(!v||typeof v.name!=='string'||!v.name.trim()||typeof v.description!=='string'||!v.description.trim()||!validDate(v.verified)||typeof v.url!=='string'||!v.url.startsWith('https://'))return null
 // A current directory label is required to reuse an older profile, guarding ticker reuse.
 if(!directoryData||!Object.hasOwn(directoryData.names,symbol)||typeof directoryData.names[symbol]!=='string'||!directoryData.names[symbol].trim())return null
 if(profileData.session!==directoryData.session&&(!v.directoryLabel||v.directoryLabel!==directoryData.names[symbol]))return null
 return v
}
function issuerLabel(symbol){
 const v=issuerProfile(symbol),names=directoryData?.names
 return v?.name||(names&&Object.hasOwn(names,symbol)&&typeof names[symbol]==='string'?names[symbol].trim():'')
}
function stockButton(parent,symbol,large=false){
 const btn=part(parent,'button','company-symbol'+(large?' company-symbol-large':''),symbol+' ⓘ')
 btn.type='button';btn.setAttribute('aria-label',symbol+' の企業情報')
 btn.onclick=()=>openCompany(symbol)
 return btn
}
let companyGeneration=0
async function openCompany(symbol){
 if(!validCompanySymbol(symbol))return
 const dlg=el('company-dialog'),body=el('company-body'),title=el('company-title')
 if(!dlg||!body||!title)return
 const id=++companyGeneration
 title.textContent=symbol
 body.replaceChildren();part(body,'p','sub','企業情報を確認中…')
 if(!dlg.open)dlg.showModal()
 await readCompanyFiles()
 if(id!==companyGeneration||!dlg.open)return
 body.replaceChildren()
 const p=issuerProfile(symbol),label=issuerLabel(symbol)
 part(body,'h3','company-name',label||'企業名を確認できませんでした')
 if(p){
   part(body,'p','company-sector',[p.exchange,p.sector].filter(Boolean).join(' ／ '))
   part(body,'p','company-description',p.description)
   part(body,'p','sub','情報確認日 '+p.verified)
 }else{
   part(body,'p','sub',label?'上場銘柄名（Nasdaq Trader・'+directoryData.priceDate+'基準）':'上場銘柄名データが未取得です。')
   part(body,'p','company-description','日本語の事業概要は未登録です。下の企業プロフィール・開示資料から詳細を確認できます。')
 }
 function external(text,url){const a=part(body,'a','company-link',text+' ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer'}
 if(p)external(p.source||'出典',p.url)
 external('企業プロフィール（Yahoo Finance）','https://finance.yahoo.com/quote/'+encodeURIComponent(symbol.replaceAll('.','-'))+'/profile/')
 external('企業開示資料（米SEC）','https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK='+encodeURIComponent(symbol)+'&owner=exclude&count=40')
}

function checkScreen(rows,official,d={universeId:screenVersion}){
 const full=fullMarket(d)
 if(!full&&d.universeId!==screenVersion)throw Error('対象銘柄の更新待ち')
 if(!Array.isArray(rows)||(!full&&rows.length!==screenedNames.length)||(full&&rows.length===0))throw Error('判定銘柄不足')
 const seen=new Set()
 const symbol=s=>typeof s==='string'&&/^[A-Z0-9][A-Z0-9.\/-]{0,19}$/.test(s)
 for(const r of rows){
  if(!r||!(full?symbol(r.symbol):screenedNames.includes(r.symbol))||seen.has(r.symbol)||!Array.isArray(r.failed)||r.failed.length!==new Set(r.failed).size||
     r.failed.some(k=>typeof k!=='string'||!Object.hasOwn(gateLabels,k))||
     (official&&(!Number.isFinite(r.close)||r.close<=0||('match' in r&&r.match!==true)))||
     ('skipped' in r&&(!official||!Object.hasOwn(skipLabels,r.skipped)||(!full&&r.failed.length)))||
     ('blocked' in r&&(!full||official||!['raw_price_unverified','unsupported_order_symbol','budget_or_net_pnl'].includes(r.blocked))))throw Error('判定データ異常')
  seen.add(r.symbol)
 }
 if(full){
  const c=d.coverage
  if(!c||c.universeId!==d.universeId||c.source!=='alpaca_sip_historical'||c.priceDate!==d.priceDate||
    ![c.expectedCount,c.receivedCount,c.rawReceivedCount,c.evaluatedCount,c.orderBlockedCount].every(n=>Number.isSafeInteger(n)&&n>=0)||
    c.expectedCount<5000||c.receivedCount>c.expectedCount||c.rawReceivedCount>c.expectedCount||c.evaluatedCount!==rows.length||
    !Array.isArray(c.excluded)||!Array.isArray(c.missing)||!Array.isArray(c.rawMissing)||
    rows.length+c.excluded.length!==c.expectedCount||c.receivedCount+c.missing.length!==c.expectedCount||
    c.rawReceivedCount+c.rawMissing.length!==c.expectedCount||
    !Number.isFinite(c.coveragePct)||Math.abs(c.coveragePct-100*c.receivedCount/c.expectedCount)>1e-6||
    c.coveragePct<99.5||100*c.rawReceivedCount/c.expectedCount<99.5)throw Error('全市場取得件数の不一致')
  const missing=new Set(c.missing),rawMissing=new Set(c.rawMissing)
  if(missing.size!==c.missing.length||rawMissing.size!==c.rawMissing.length)throw Error('欠損銘柄重複')
  if(rows.some(r=>missing.has(r.symbol)))throw Error('SIP欠損銘柄が判定済み')
  if(c.evaluatedCount>c.receivedCount||c.orderBlockedCount>c.evaluatedCount)throw Error('全市場判定件数の不一致')
  for(const e of c.excluded){
   if(!e||!symbol(e.symbol)||seen.has(e.symbol)||!Object.hasOwn(excludedLabels,e.reason)||
    (e.reason==='missing_sip_daily')!==missing.has(e.symbol))throw Error('除外データ異常')
   seen.add(e.symbol)
  }
  if([...missing,...rawMissing].some(x=>!seen.has(x))||c.excluded.filter(e=>e.reason==='missing_sip_daily').length!==missing.size)throw Error('欠損銘柄不一致')
  const blocked=rows.filter(r=>official?['raw_price_unverified','unsupported_order_symbol','budget_or_net_pnl'].includes(r.skipped):r.blocked).length
  if(blocked!==c.orderBlockedCount)throw Error('注文対象外件数不一致')
  if(rows.some(r=>rawMissing.has(r.symbol)&&(official?r.skipped:r.blocked)!=='raw_price_unverified'))throw Error('未調整日足欠損と注文対象外の不一致')
 }
}
function coverageText(d){
 const c=d.coverage
 return fullMarket(d)&&c?'SIP取得 '+c.receivedCount+'/'+c.expectedCount+'銘柄（'+c.coveragePct.toFixed(4)+'%）・ATR判定 '+c.evaluatedCount+'銘柄・欠損 '+c.missing.length+'・取得後の判定不可 '+(c.excluded.length-c.missing.length):d.screen?d.screen.length+'銘柄を判定':d.checks.length+'銘柄を判定'
}
function showCoverage(parent,d){
 if(!fullMarket(d))return
 const c=d.coverage,details=part(parent,'details','')
 line(details,'summary','取得・除外の詳細')
 line(details,'p','銘柄原本 SHA-256: '+d.universeId.slice(11))
 line(details,'p',coverageText(d))
 line(details,'p','注文条件対象外 '+c.orderBlockedCount+'銘柄・未調整日足取得 '+c.rawReceivedCount+'銘柄')
 for(const [reason,label] of Object.entries(excludedLabels)){
  const symbols=c.excluded.filter(x=>x.reason===reason).map(x=>x.symbol)
  if(symbols.length)line(details,'p',label+' '+symbols.length+'件：'+symbols.join('、'))
 }
}
function validateScreenOrders(d){
 if(!['ready','no_signal'].includes(d.status))return
 if(!fullMarket(d))throw Error('全市場データの更新待ち')
 checkScreen(d.checks,true,d)
 const qualified=d.checks.filter(r=>!r.failed.length&&!r.skipped).map(r=>r.symbol)
 if(qualified.length!==d.orders.length||d.orders.some((o,i)=>o?.symbol!==qualified[i]||o.failed?.length))throw Error('判定と注文の不一致')
}
function showScreen(parent,screen){
 const details=part(parent,'details','')
 line(details,'summary','対象'+screen.length+'銘柄の判定を見る')
 const input=part(details,'input','')
 input.type='search'
 input.placeholder='銘柄コード・企業名で検索'
 input.setAttribute('aria-label',input.placeholder)
 input.style.cssText='width:100%;font:inherit;font-size:16px;border:1px solid #d5dcea;border-radius:12px;padding:11px 14px;margin:5px 0 10px'
 const list=part(details,'div','')
 list.style.cssText='max-height:380px;overflow:auto;background:white;border-radius:14px;padding:0 14px'
 let visibleLimit=100
 function filter(limit=visibleLimit){
  visibleLimit=limit
  list.replaceChildren()
  const q=input.value.trim().toLowerCase()
  const hits=screen.filter(x=>(x.symbol+' '+(issuerLabel(x.symbol)||'')).toLowerCase().includes(q))
  for(const x of hits.slice(0,limit)){
   const row=part(list,'div','row')
   row.style.cssText='padding:12px 0;border-bottom:1px solid #edf0f6;align-items:flex-start'
   const name=part(row,'div','')
   stockButton(name,x.symbol)
   part(name,'div','sub',issuerLabel(x.symbol))
   const info=part(row,'div','')
   info.style.cssText='text-align:right;max-width:54%'
   part(info,'b',x.failed.length?'':'plus',(5-x.failed.length)+' / 5')
   part(info,'div','sub',x.blocked?skipLabels[x.blocked]:x.failed.length?'未達　'+x.failed.map(k=>gateLabels[k]).join('・'):'全条件を通過')
  }
  if(!hits.length)line(list,'p','該当する銘柄はありません')
  if(hits.length>limit){
   line(list,'p','全'+hits.length+'件のうち'+limit+'件を表示')
   const more=part(list,'button','','さらに100件表示')
   more.type='button'
   more.onclick=()=>{const top=list.scrollTop;filter(limit+100);list.scrollTop=top}
  }
 }
 input.oninput=()=>filter(100)
 input.value=''
 filter()
 readCompanyFiles().then(()=>{if(details.isConnected)filter()})
}
function requestSignal(api=typeof AbortSignal==='undefined'?undefined:AbortSignal){return typeof api?.timeout==='function'?api.timeout(12000):undefined;}
function verifiedCoverage(d){return d.externalCoverage===1||fullMarket(d)&&d.coverage?.coveragePct>=99.5&&d.coverage?.expectedCount>0&&100*d.coverage.rawReceivedCount/d.coverage.expectedCount>=99.5;}
function statusLabel(d){const label={ready:'注文候補',no_signal:'全銘柄見送り',error:'取得エラー',unavailable:'未連携'}[d.status];return ['ready','no_signal'].includes(d.status)&&!verifiedCoverage(d)?'暫定・'+label:label;}
// NYSE scheduled full-day closures for 2026 and 2027; fail closed outside coverage.
const closures=new Set(['2026-01-01','2026-01-19','2026-02-16','2026-04-03','2026-05-25','2026-06-19','2026-07-03','2026-09-07','2026-11-26','2026-12-25','2027-01-01','2027-01-18','2027-02-15','2027-03-26','2027-05-31','2027-06-18','2027-07-05','2027-09-06','2027-11-25','2027-12-24']);
function previousSession(session){if(typeof session!=='string'||!/^(2026|2027)-\d{2}-\d{2}$/.test(session))return null;const d=new Date(session+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==session||closures.has(session)||[0,6].includes(d.getUTCDay()))return null;for(let i=0;i<10;i++){d.setUTCDate(d.getUTCDate()-1);const s=d.toISOString().slice(0,10);if(!/^(2026|2027)-/.test(s))return null;if(![0,6].includes(d.getUTCDay())&&!closures.has(s))return s;}return null;}
function checkMarketOpen(d,now){if(!['ready','no_signal'].includes(d.status))return;const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));const date=p.year+'-'+p.month+'-'+p.day;if(d.session===date&&Number(p.hour)*60+Number(p.minute)>=570)throw Error('開場済み・事前注文期限切れ');}
function checkProfitSigns(o){return Number.isFinite(o.netProfitJPY)&&o.netProfitJPY>0&&Number.isFinite(o.netLossJPY)&&o.netLossJPY<0;}
function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const t=Date.parse(s+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s;}
function checkFreshness(d,today){if(!['ready','no_signal'].includes(d.status))return; if(!validDate(d.session)||!validDate(d.priceDate)||d.priceDate>=d.session)throw Error('取引日・株価基準日異常');if(d.session<today)throw Error('過去の注文情報・発注不可');if(d.session!==today)throw Error('本日の取引日ではありません・発注不可');if(d.priceDate>today)throw Error('未来の株価基準日・再取得必要');if(previousSession(d.session)!==d.priceDate)throw Error('直前取引日の株価ではありません・再取得必要');const ahead=(Date.parse(d.session)-Date.parse(today))/86400000;if(ahead>4)throw Error('取引日が遠すぎる');}
function validateOrders(d){if(d.status==='ready'){if(!d.orders.length||d.orders.length>3)throw Error('注文件数異常');const seen=new Set();let totalUSD=0;for(const o of d.orders){if(!o||typeof o.symbol!=='string'||!/^[A-Z][A-Z0-9.-]{0,9}$/.test(o.symbol)||seen.has(o.symbol)||!Number.isSafeInteger(o.shares)||o.shares<=0||![o.buy,o.takeProfit,o.stopLoss,o.netProfitJPY,o.netLossJPY].every(Number.isFinite)||!checkProfitSigns(o)||!(o.stopLoss>0&&o.stopLoss<o.buy&&o.buy<o.takeProfit))throw Error('注文データ異常');if(!Number.isFinite(o.buy*o.shares)||o.buy*o.shares<=0)throw Error('注文金額異常');totalUSD+=o.buy*o.shares;if(!Number.isFinite(totalUSD))throw Error('合計注文金額異常');seen.add(o.symbol)}if(d.session&&totalUSD*150*1.006>1000000)throw Error('正式注文の購入資金上限超過')}else if(d.orders.length)throw Error('判定と注文の不一致');return true;}
function rememberSnapshot(d,storage){if(!['ready','no_signal'].includes(d.status)||!/^\d{4}-\d{2}-\d{2}$/.test(d.session||'')||!Array.isArray(d.orders))return [];let rows=[];try{rows=JSON.parse(storage.getItem('navi-history-v1')||'[]');if(!Array.isArray(rows))rows=[];}catch{}rows=rows.filter(x=>x&&x.session!==d.session);rows.push({session:d.session,priceDate:d.priceDate,status:d.status,externalCoverage:verifiedCoverage(d)?1:d.externalCoverage,orders:d.orders});rows.sort((a,b)=>b.session.localeCompare(a.session));rows=rows.slice(0,90);storage.setItem('navi-history-v1',JSON.stringify(rows));return rows;}function showHistory(){const target=el('history');if(!target)return;target.replaceChildren();try{const rows=JSON.parse(localStorage.getItem('navi-history-v1')||'[]');for(const d of rows){const p=document.createElement('p');p.textContent=d.session+' / '+(!verifiedCoverage(d)?'暫定・':'')+(d.status==='no_signal'?'見送り':d.orders.map(o=>o.symbol+' '+o.shares+'株').join('、'));target.append(p);}if(!rows.length)target.textContent='履歴なし';}catch{target.textContent='履歴を取得できません';}}
function expireDisplayed(snapshot,now,check,clear){if(!snapshot)return false;try{check(snapshot,now);return false}catch(e){clear(e.message);return true}}
let displayedSnapshot=null;function expireCurrent(){if(expireDisplayed(displayedSnapshot,new Date(),(d,n)=>{const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(n);checkFreshness(d,today);checkMarketOpen(d,n)},message=>{el('orders').replaceChildren();resetTitle();el('status').textContent=message;}))displayedSnapshot=null;}
const el=id=>document.getElementById(id);let loadGeneration=0;async function load(){const generation=++loadGeneration;waitingForOrders=false;loadResearch(generation);refreshReview(generation);displayedSnapshot=null;el('orders').replaceChildren();resetTitle();el('status').textContent='判定を確認中';try{const r=await fetch('orders.json',{cache:'no-store',signal:requestSignal()});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(generation!==loadGeneration)return;if(!['ready','no_signal','error','unavailable'].includes(d.status)||!Array.isArray(d.orders))throw Error('invalid schema');validateOrders(d);validateScreenOrders(d);el('status').textContent=(d.session||'対象日未確定')+' / '+statusLabel(d)+' / 株価基準日 '+(d.priceDate||'未確認');const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());checkFreshness(d,today);checkMarketOpen(d,new Date());displayedSnapshot=d;try{rememberSnapshot(d,localStorage);showHistory();}catch{}if(el('hint')&&['ready','no_signal'].includes(d.status)){
 el('today').textContent=d.session.replaceAll('-',' / ')+'　米国市場'
 el('status').textContent=d.status==='no_signal'?'本日は見送り':'仮想注文 '+d.orders.length+'件'
 el('hint').textContent=(verifiedCoverage(d)?'':'暫定判定　')+(d.status==='no_signal'?d.checks.some(x=>x.skipped)?'保有・資金条件で見送り':'全'+d.checks.length+'銘柄が条件未達':d.checks.length+'銘柄を判定')+'　'+d.priceDate.slice(5).replace('-','/')+' 終値基準'
}
if(fullMarket(d)&&['ready','no_signal'].includes(d.status)){line(el('orders'),'p',coverageText(d));showCoverage(el('orders'),d)}if(d.verification&&d.status!=='no_signal'){const p=document.createElement('p');p.textContent=d.verification;el('orders').append(p);}if(d.status==='no_signal'&&Array.isArray(d.checks)){const labels={trend:'トレンド',dip:'押し目',rebound:'反発',atr:'値動き',volume:'出来高'};const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='仮想注文の見送り理由 ('+d.checks.length+'件)';details.append(summary);for(const c of d.checks.slice(0,100)){const p=document.createElement('p');p.textContent=c.symbol+' USD '+c.close+'：'+(c.skipped?skipLabels[c.skipped]:c.failed.map(k=>labels[k]||k).join('・'));details.append(p);}if(d.checks.length>100)line(details,'p','先頭100件を表示。研究候補欄で全判定銘柄を検索できます。');if(d.verification)line(details,'p',d.verification)
el('orders').append(details);}if(d.status!=='ready')return;for(const o of d.orders)quote(el('orders'),o)}catch(e){if(generation!==loadGeneration)return;displayedSnapshot=null;el('orders').replaceChildren();resetTitle();el('status').textContent=e.message.includes('更新待ち')?'仮想注文を更新中':'判定を確認できません';if(el('hint'))el('hint').textContent=e.message;waitingForOrders=e.message.includes('更新待ち');showPendingScreen()}}el('refresh').onclick=load;if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(e=>console.warn('PWA registration failed',e));showHistory();setInterval(expireCurrent,1000);document.addEventListener('visibilitychange',expireCurrent);window.addEventListener('pageshow',expireCurrent);

const panel=el('research')||document.createElement('section')
if(!el('research'))el('status').parentElement.after(panel)
let researchSnapshot=null,waitingForOrders=false
function showPendingScreen(){
 if(!waitingForOrders||!researchSnapshot)return
 const {session,screen}=researchSnapshot
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
 if(session!==today)return
 el('today').textContent=session.replaceAll('-',' / ')+'　米国市場'
 el('status').textContent='全条件通過 '+screen.filter(c=>!c.failed.length).length+'銘柄'
 el('hint').textContent=screen.length+'銘柄を判定　仮想注文は更新待ち'
}
function verifyResearch(d){
 if(d?.paperOnly!==true||!Array.isArray(d.candidates)||(fullMarket(d)?d.candidates.length>3:d.candidates.length!==3))throw Error('候補データ不備')
 checkScreen(d.screen,false,d)
 if(!fullMarket(d)||!previousSession(d.session)||previousSession(d.session)!==d.priceDate||d.session>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date()))throw Error('全市場データの更新待ち')
 const snapshot={status:'ready',session:d.session,priceDate:d.priceDate,orders:d.candidates}
 if(snapshot.orders.length){
   if(snapshot.orders.reduce((sum,o)=>sum+o.buy*o.shares*150*1.006,0)>1000000)throw Error('参考候補の購入資金上限超過')
   validateOrders(snapshot)
 }
 for(const o of snapshot.orders){
   const match=d.screen.find(r=>r.symbol===o.symbol)
   if(!match||match.blocked||JSON.stringify(o.failed)!==JSON.stringify(match.failed))throw Error('候補と判定の不一致')
   if(!Array.isArray(o.failed)||new Set(o.failed).size!==o.failed.length||
      o.failed.some(k=>!['trend','dip','rebound','atr','volume'].includes(k)))throw Error('条件データ不備')
 }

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
  const res=await fetch('research.json',{cache:'no-store',signal:requestSignal()})
  if(!res.ok)throw Error('HTTP '+res.status)
  const data=await res.json()
  if(id!==loadGeneration)return
  verifyResearch(data)
  panel.replaceChildren()
  const top=part(panel,'div','row')
  line(top,'h2',data.session+' 参考候補 '+data.candidates.length+'銘柄')
  line(top,'small',data.priceDate.slice(5).replace('-','/')+' 終値基準・米ドル')
  part(panel,'p','sub',coverageText(data)+' · 全条件通過 '+data.screen.filter(r=>!r.failed.length).length+'銘柄。仮想注文の有無は上の判定欄で確認できます。')
  const grid=part(panel,'div','grid')
  for(const o of data.candidates)quote(grid,o)
  showScreen(panel,data.screen)
  showCoverage(panel,data)
  const info=part(panel,'details','')
  line(info,'summary','計算条件と想定損益について')
  line(info,'p','保有なしで100万円を3等分。1ドル150円、売買費用は片道0.6%と仮定。買い指値で約定し、利確または損切の価格で決済した場合の試算です。実際の損失は表示額を超えることがあります。')
  researchSnapshot=data
  expireResearch()
  showPendingScreen()
 }catch(e){if(id===loadGeneration)panel.textContent='研究候補を表示できません　'+e.message}
}
function expireResearch(){
 if(!researchSnapshot)return
 try{const now=new Date();const snapshot={status:'ready',session:researchSnapshot.session,priceDate:researchSnapshot.priceDate};checkFreshness(snapshot,new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(now));checkMarketOpen(snapshot,now)}catch(e){researchSnapshot=null;part(panel,'p','miss','過去の判定・発注不可　'+e.message)}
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
 const names=issuerNames
 const labels={trend:'トレンド',dip:'押し目',rebound:'反発',atr:'値動き',volume:'出来高'}
 const card=part(grid,'article',''),head=part(card,'div','ticker')
 const tile=part(head,'span','logo',({META:'∞',XOM:'X',JPM:'J.P.'})[o.symbol]||o.symbol[0])
 if(o.symbol==='META')tile.style.cssText='font:bold 36px Arial;color:#0866e8;background:#eaf3ff'
 if(o.symbol==='XOM')tile.style.cssText='font:italic 900 26px Arial;color:#df1836;background:#fff0f1'
 if(o.symbol==='JPM')tile.style.cssText='font:bold 18px Georgia;color:#fff;background:#27334a'
 const name=part(head,'div','')
 const heading=part(name,'h2','');stockButton(heading,o.symbol,true)
 const companyName=part(name,'small','',issuerLabel(o.symbol)||'企業情報を見る')
 readCompanyFiles().then(()=>{companyName.textContent=issuerLabel(o.symbol)||'企業情報を見る'})
 card.className='company-card';card.onclick=e=>{if(!e.target.closest('button,a'))openCompany(o.symbol)}
 line(head,'strong',o.shares+'株')
 const dl=part(card,'dl','prices')
 for(const [k,v,c] of [['買い指値',o.buy,''],['利確',o.takeProfit,'plus'],['損切',o.stopLoss,'minus']]){
 const cell=part(dl,'div','');line(cell,'dt',k);part(cell,'dd',c,'$'+v.toFixed(2))
 }
 const net=part(card,'div','row net')
 line(net,'small','費用込損益')
 part(net,'b','plus','+¥'+o.netProfitJPY.toLocaleString('ja-JP'))
 part(net,'b','minus','−¥'+Math.abs(o.netLossJPY).toLocaleString('ja-JP'))
 if(o.failed)part(card,'p',o.failed.length?'miss':'plus',o.failed.length?'未達　'+o.failed.map(k=>labels[k]).join('・'):'全条件を通過')
}
// Review is separate from paper fills and performance.
const reviewBox=part(document.createElement('div'),'section','box')
panel.after(reviewBox)
async function refreshReview(id){
 reviewBox.textContent='前回の研究候補を確認中'
 try{
 const res=await fetch('review.json',{cache:'no-store',signal:requestSignal()})
 if(!res.ok)throw Error()
 const {session,items}=await res.json()
 if(id!==loadGeneration)return
 if(!previousSession(session)||Date.parse(session+'T20:00:00Z')>Date.now()||!Array.isArray(items)||items.length>3||new Set(items.map(x=>x?.symbol)).size!==items.length||items.some(x=>!x||typeof x.symbol!=='string'||!/^[A-Z]{1,6}$/.test(x.symbol)||![x.buy,x.low].every(v=>Number.isFinite(v)&&v>0)))throw Error()
 reviewBox.replaceChildren()
 line(reviewBox,'h2',session.slice(5).replace('-','/')+' 研究候補の振り返り')
 line(reviewBox,'p','買い指値に到達　'+items.filter(x=>x.low<=x.buy).length+' / '+items.length+'銘柄')
 for(const x of items){
 const row=part(reviewBox,'div','row')
 row.style.cssText='padding:12px 0;border-bottom:1px solid #e1e5ef;flex-wrap:wrap'
 stockButton(row,x.symbol)
 line(row,'small','指値 $'+x.buy.toFixed(2)+'　安値 $'+x.low.toFixed(2))
 part(row,'b',x.low<=x.buy?'tag':'sub',x.low<=x.buy?'到達':'未達')
 }
 line(reviewBox,'small','米国時間の日中安値と比較。約定や利益を示すものではありません。')
 }catch{if(id===loadGeneration)reviewBox.textContent='振り返りデータ未取得'}
}
load()

