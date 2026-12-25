// Network first, so updates show right away; the saved copy is used offline.
const C='axa-guide-v11',F=['./','index.html','data.js','store.js','files.js','sync.js','ask.js','coach.js','ai.js','study.js','guide.js','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs','manifest.webmanifest','icon-180.png','icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('axa-guide-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!(u.origin===location.origin||/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)))return;
 // Asks the site every time, so an old saved page is not shown after an update.
 e.respondWith((u.origin===location.origin&&!u.pathname.includes('/vendor/')?fetch(e.request.url,{cache:'no-cache'}):fetch(e.request)).then(r=>{if(r.ok||r.type==='opaque'){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:u.origin===location.origin}).then(r=>r||Response.error())))});
