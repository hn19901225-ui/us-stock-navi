// Explicit, one-device test only; no trading data or scheduled execution.
const MESSAGE = '米国株ナビのテスト通知です。';
async function sendTest(push, env) {
  const names = ['NAVI_VAPID_SUBJECT','NAVI_VAPID_PUBLIC','NAVI_VAPID_PRIVATE','NAVI_SUBSCRIPTIONS'];
  const missing = names.filter(name => !env[name]);
  if (missing.length) throw Error('Missing settings: '+missing.join(', '));
  let subs;
  try { subs = JSON.parse(env.NAVI_SUBSCRIPTIONS); } catch { throw Error('Invalid subscription JSON'); }
  if (!Array.isArray(subs) || subs.length !== 1) throw Error('Test requires exactly one subscription');
  const sub = subs[0];
  try {
    if (new URL(sub.endpoint).protocol !== 'https:' || !sub.keys?.p256dh || !sub.keys?.auth) throw Error();
  } catch { throw Error('Invalid subscription'); }
  try { push.setVapidDetails(env.NAVI_VAPID_SUBJECT,env.NAVI_VAPID_PUBLIC,env.NAVI_VAPID_PRIVATE); }
  catch { throw Error('Invalid VAPID settings'); }
  try { await push.sendNotification(sub,JSON.stringify({body:MESSAGE,test:true}),{TTL:60}); }
  catch (e) { throw Error('Test push rejected: '+(Number(e?.statusCode)||'unknown')); }
  return 'Test push accepted by push service; confirm on iPhone';
}
async function selfTest() {
  const assert = require('node:assert/strict');
  const env = {NAVI_VAPID_SUBJECT:'mailto:test@example.test',NAVI_VAPID_PUBLIC:'test',NAVI_VAPID_PRIVATE:'test',NAVI_SUBSCRIPTIONS:JSON.stringify([{endpoint:'https://example.test/test',keys:{p256dh:'test',auth:'test'}}])};
  let calls=0;
  const push={setVapidDetails(){},async sendNotification(s,p,o){calls++;assert.equal(JSON.parse(p).test,true);assert.equal(o.TTL,60);}};
  await assert.rejects(sendTest(push,{}),/Missing settings/);
  await assert.rejects(sendTest(push,{...env,NAVI_SUBSCRIPTIONS:'bad'}),/Invalid subscription JSON/);
  await assert.rejects(sendTest(push,{...env,NAVI_SUBSCRIPTIONS:'[]'}),/exactly one/);
  await assert.rejects(sendTest(push,{...env,NAVI_SUBSCRIPTIONS:'[{"endpoint":"http://example.test"}]'}),/Invalid subscription/);
  assert.equal(calls,0);
  await assert.rejects(sendTest({...push,setVapidDetails(){throw Error('SECRET')}},env),/^Error: Invalid VAPID settings$/);
  await assert.rejects(sendTest({...push,async sendNotification(){throw Object.assign(Error('SECRET'),{statusCode:410})}},env),/^Error: Test push rejected: 410$/);
  assert.match(await sendTest(push,env),/accepted by push service/);assert.equal(calls,1);
  console.log('7/7 test cases passed (mock transport; no delivery)');
}
if(require.main===module){
  const task=process.argv.includes('--self-test') ? selfTest() : Promise.resolve().then(()=>sendTest(require('web-push'),process.env)).then(console.log);
  task.catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={sendTest};
