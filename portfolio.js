/* Personal portfolio: manual records stay on this device. No brokerage access. */
(function(root){
'use strict'
const KEY='navi-personal-portfolio-v1'
const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k)
const validSymbol=s=>typeof s==='string'&&/^[A-Z0-9][A-Z0-9.\/-]{0,19}$/.test(s)
function normalize(symbol,shares,price){
 symbol=typeof symbol==='string'?symbol.trim().toUpperCase():'';shares=typeof shares==='number'||(typeof shares==='string'&&/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(shares.trim()))?Number(shares):NaN;price=typeof price==='number'||(typeof price==='string'&&/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(price.trim()))?Number(price):NaN
 if(!validSymbol(symbol))throw Error('銘柄コードを入力してください（例：AAPL）')
 if(!Number.isFinite(shares)||shares<=0||shares>1e9)throw Error('株数は0より大きい数値を入力してください')
 if(!Number.isFinite(price)||price<=0||price>1e9||shares*price===0)throw Error('購入単価は0より大きい米ドル金額を入力してください')
 return {symbol,shares,price}
}
function readLots(storage){
 const raw=storage.getItem(KEY)
 if(raw===null)return []
 const rows=JSON.parse(raw)
 if(!Array.isArray(rows)||rows.length>500)throw Error('保存データの形式が不正です')
 const seen=new Set()
 return rows.map(r=>{
  if(!r||typeof r.id!=='string'||!r.id.trim()||seen.has(r.id.trim()))throw Error('保存データの形式が不正です')
  seen.add(r.id.trim());return {id:r.id.trim(),...normalize(r.symbol,r.shares,r.price)}
 })
}
function saveLots(storage,rows){
 if(!Array.isArray(rows)||rows.length>500)throw Error('保存データの形式が不正です')
 const serialized=JSON.stringify(rows)
 const validated=readLots({getItem:()=>serialized})
 storage.setItem(KEY,JSON.stringify(validated))
}
const validDate=s=>{if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s}
function verifyPrices(p,today){
 if(typeof today!=='string'||!validDate(today)||!p||p.currency!=='USD'||p.source!=='Alpaca SIP raw daily close'||typeof p.priceDate!=='string'||typeof p.session!=='string'||!/^\d{4}-\d\d-\d\d$/.test(p.priceDate)||!/^\d{4}-\d\d-\d\d$/.test(p.session)||p.priceDate>=p.session||p.priceDate>today||!validDate(p.priceDate)||!validDate(p.session)||!p.prices||typeof p.prices!=='object'||Array.isArray(p.prices)||!Number.isInteger(p.expectedCount)||p.expectedCount<5000||!Number.isInteger(p.receivedCount)||p.receivedCount/p.expectedCount<.995||p.receivedCount>p.expectedCount)throw Error('株価データを確認できません')
 const entries=Object.entries(p.prices)
 if(entries.length!==p.receivedCount||entries.some(([s,n])=>!validSymbol(s)||typeof n!=='number'||!Number.isFinite(n)||n<=0))throw Error('株価データに異常があります')
 return p
}
function calculate(lots,quotes){
 let totalCost=0,valuedCost=0,value=0,unpriced=0
 const rows=lots.map(l=>{
  const cost=l.shares*l.price
  totalCost+=cost
  const close=quotes&&own(quotes,l.symbol)&&typeof quotes[l.symbol]==='number'&&Number.isFinite(quotes[l.symbol])&&quotes[l.symbol]>0?quotes[l.symbol]:null
  if(close===null){unpriced++;return {...l,cost,close:null,value:null,pnl:null,rate:null}}
  const marketValue=l.shares*close,pnl=marketValue-cost
  if(marketValue===0||!Number.isFinite(marketValue)||!Number.isFinite(value+marketValue)){unpriced++;return {...l,cost,close:null,value:null,pnl:null,rate:null}}
  valuedCost+=cost;value+=marketValue
  return {...l,cost,close,value:marketValue,pnl,rate:finiteRate(pnl,cost)}
 })
 return {rows,totalCost,valuedCost,value,pnl:value-valuedCost,rate:valuedCost?finiteRate(value-valuedCost,valuedCost):null,unpriced}
}
const finiteRate=(pnl,cost)=>{const rate=pnl/cost*100;return Number.isFinite(rate)?rate:null}
const api={normalize,readLots,saveLots,verifyPrices,calculate,KEY}
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
const document=root.document,$=id=>document.getElementById(id)
const form=$('pf-form'),list=$('pf-list'),summary=$('pf-summary'),status=$('pf-status'),msg=$('pf-message')
if(!form||!list||!summary||!status||!msg)return
const num=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const quantity=new Intl.NumberFormat('en-US',{maximumFractionDigits:8})
const usd=n=>'$'+num.format(n)
const signed=n=>(n<0?'−':n>0?'+':'')+'$'+num.format(Math.abs(n))
const pct=n=>n===null?'—':(n<0?'−':n>0?'+':'')+num.format(Math.abs(n))+'%'
const tone=n=>n<0?'minus':n>0?'plus':''
function add(parent,tag,cls,text){
 const n=document.createElement(tag);if(cls)n.className=cls
 if(text!==undefined)n.textContent=text
 parent.append(n);return n
}
let lots=[],quotes=null,editing=null,storageOK=true,loadId=0
function setMessage(t,error=false){msg.textContent=t;msg.className=error?'pf-message minus':'pf-message'}
function clearForm(){
 form.reset();editing=null;$('pf-submit').textContent='保有株を登録';$('pf-cancel').hidden=true
}
function store(next){
 if(!storageOK){setMessage('端末に保存できないため変更できません。ブラウザの保存設定を確認してください。',true);return false}
 try{saveLots(root.localStorage,next);lots=readLots(root.localStorage);return true}catch{setMessage('保存できませんでした。端末の保存容量・設定を確認してください。',true);return false}
}
function render(){
 list.replaceChildren();summary.replaceChildren()
 const x=calculate(lots,quotes?.prices)
 const priced=x.rows.length-x.unpriced
 const pnl=add(summary,'div','pf-pnl')
 add(pnl,'span','sub','評価損益'+(x.unpriced&&priced?'（株価取得済み分）':''))
 add(pnl,'strong',priced?tone(x.pnl):'',priced?signed(x.pnl):'—')
 add(pnl,'span',priced?tone(x.pnl):'sub',priced?pct(x.rate):'—')
 const metrics=add(summary,'div','pf-metrics')
 for(const [name,val] of [['購入総額',usd(x.totalCost)],['評価額'+(x.unpriced&&priced?'（取得済み分）':''),priced?usd(x.value):'—']]){
  const cell=add(metrics,'div','');add(cell,'span','sub',name);add(cell,'b','',val)
 }
 $ ('pf-count').textContent=lots.length+'件'+(x.unpriced?' ／ 株価未取得 '+x.unpriced+'件':'')
 if(!lots.length){add(list,'p','pf-empty','まだ保有株が登録されていません。銘柄コード・株数・購入単価を入力してください。');return}
 for(const r of x.rows){
  const card=add(list,'article','pf-position')
  const head=add(card,'div','row')
  const ticker=add(head,'div','pf-title')
  const sym=add(ticker,'button','company-symbol',r.symbol+' ⓘ');sym.type='button';sym.setAttribute('aria-label',r.symbol+' の企業情報')
  sym.onclick=()=>{if(typeof root.openCompany==='function')root.openCompany(r.symbol)}
  add(ticker,'small','sub',quantity.format(r.shares)+'株')
  const actions=add(head,'div','pf-actions')
  const edit=add(actions,'button','','編集');edit.type='button';edit.setAttribute('aria-label',r.symbol+' の登録を編集');edit.onclick=()=>{
   editing=r.id;$('pf-symbol').value=r.symbol;$('pf-shares').value=r.shares;$('pf-price').value=r.price;$('pf-submit').textContent='変更を保存';$('pf-cancel').hidden=false;setMessage('');$('pf-symbol').focus()
  }
  const del=add(actions,'button','','削除');del.type='button';del.setAttribute('aria-label',r.symbol+' の登録を削除');del.onclick=()=>{
   if(!root.confirm(r.symbol+' '+quantity.format(r.shares)+'株の登録を削除しますか？'))return
   try{lots=readLots(root.localStorage)}catch{setMessage('端末内の保存データを読み込めません。',true);return}
   if(store(lots.filter(l=>l.id!==r.id))){if(editing===r.id)clearForm();render();setMessage('登録を削除しました')}
  }
  const values=add(card,'div','pf-position-values')
  for(const [label,val,cls] of [['購入単価',usd(r.price),''],['直近終値',r.close===null?'未取得':usd(r.close),''],['評価額',r.value===null?'—':usd(r.value),''],['評価損益',r.pnl===null?'—':signed(r.pnl)+' ('+pct(r.rate)+')',r.pnl===null?'':tone(r.pnl)]]){
   const cell=add(values,'div','');add(cell,'span','sub',label);add(cell,'b',cls,val)
  }
  if(r.close===null)add(card,'p','sub','対象外または直近日足が未取得です。損益集計には含めていません。')
 }
}
async function refresh(){
 const id=++loadId;status.textContent='終値を取得中…'
 try{
  const r=await root.fetch('portfolio-prices.json',{cache:'no-store',signal:typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(12000):undefined})
  if(!r.ok)throw Error('HTTP '+r.status)
  const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date())
  const data=verifyPrices(await r.json(),now)
  if(id!==loadId)return
  if(quotes&&(data.priceDate<quotes.priceDate||data.session<quotes.session))throw Error('古い株価データです')
  quotes=data;status.textContent='米国 '+quotes.priceDate+' 終値基準 ／ '+Object.keys(quotes.prices).length.toLocaleString('ja-JP')+'銘柄取得'
 }catch{if(id!==loadId)return;status.textContent=quotes?'更新失敗 ／ '+quotes.priceDate+' 終値を表示中':'株価を取得できませんでした。更新ボタンで再試行してください。'}
 render()
}
try{lots=readLots(root.localStorage)}catch{storageOK=false;setMessage('端末内の保存データを読み込めません。既存データ保護のため登録を停止しました。',true)}
form.addEventListener('submit',e=>{
 e.preventDefault()
 try{
  const v=normalize($('pf-symbol').value,$('pf-shares').value,$('pf-price').value)
  lots=readLots(root.localStorage)
  const existed=Boolean(editing)
  if(existed&&!lots.some(l=>l.id===editing))throw Error('編集対象の登録が見つかりません')
  if(!existed&&lots.length>=500)throw Error('登録上限は500件です')
  const id=editing||(root.crypto?.randomUUID?.()||Date.now()+'-'+Math.random())
  const item={id,...v}
  const next=existed?lots.map(l=>l.id===editing?item:l):[...lots,item]
  if(store(next)){clearForm();render();setMessage(existed?'変更を保存しました':'保有株を登録しました')}
 }catch(e){setMessage(e.message,true)}
})
$('pf-cancel').onclick=()=>{clearForm();setMessage('')}
$('pf-update').onclick=refresh
$('refresh')?.addEventListener('click',refresh)
root.addEventListener('storage',e=>{
 if(e.key!==KEY&&e.key!==null)return
 try{lots=readLots(root.localStorage);storageOK=true;$('pf-submit').disabled=false;if(editing&&!lots.some(l=>l.id===editing))clearForm();render()}catch{storageOK=false;$('pf-submit').disabled=true;setMessage('端末内の保存データを読み込めません。',true)}
})
root.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
$('pf-submit').disabled=!storageOK
render();refresh()
})(typeof window!=='undefined'?window:globalThis);
