// Network-only PWA navigation: never show cached trading decisions.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  if(e.request.mode!=='navigate'){
    if(/\.(?:js|json|css|webmanifest)$/.test(e.request.url.split(/[?#]/)[0]))e.respondWith(fetch(e.request,{cache:'no-store'}));
    return;
  }
  e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>new Response('<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>米国株ナビ</title><h1>通信できません</h1><p>注文情報の鮮度を確認できないため表示を停止しました。</p><button onclick="location.reload()">再試行</button></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
