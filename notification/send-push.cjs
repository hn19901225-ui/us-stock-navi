const fs=require('node:fs');
const webpush=require('web-push');
const {shouldSend,previousSession}=require('./push-window.cjs');
async function main(){
 const d=JSON.parse(fs.readFileSync('orders.json','utf8'));
 const now=new Date();
 if(!shouldSend(now,d.session)){console.log('Outside notification window');return;}
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 if(d.session!==today||!['ready','no_signal'].includes(d.status))throw Error('No valid current-session snapshot');
 if(!previousSession(d.session)||d.priceDate!==previousSession(d.session))throw Error('Stale or invalid price date; notification blocked');
 if(!Array.isArray(d.orders)||d.orders.length>3||(d.status==='ready'&&!d.orders.length)||(d.status==='no_signal'&&d.orders.length))throw Error('Invalid snapshot');
 let subscriptions;try{subscriptions=JSON.parse(process.env.NAVI_SUBSCRIPTIONS||'[]')}catch{throw Error('Invalid subscription JSON')}
 if(!Array.isArray(subscriptions)||!subscriptions.length)throw Error('No private subscriptions configured');
 try{webpush.setVapidDetails(process.env.NAVI_VAPID_SUBJECT,process.env.NAVI_VAPID_PUBLIC,process.env.NAVI_VAPID_PRIVATE)}catch{throw Error('Invalid VAPID settings')}
 const body=d.status==='no_signal'?'本日は全銘柄見送り': '本日の注文候補 '+d.orders.length+'件。アプリで確認してください。';
 let failures=0;
 for(const sub of subscriptions){try{await webpush.sendNotification(sub,JSON.stringify({body,session:d.session}),{TTL:900,topic:'navi-'+d.session});}catch(e){failures++;console.error('Push failed:',Number(e.statusCode)||'unknown');}}
 if(failures)throw Error('Failed deliveries: '+failures);
 console.log('Delivered: '+subscriptions.length);
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
