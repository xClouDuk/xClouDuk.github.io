const C='paceforge-v1';const A=['./','./index.html', './icon-192.png', './icon-512.png', './favicon.svg','./manifest.webmanifest','./privacy.html','./terms.html'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)).catch(()=>{}));});
self.addEventListener('fetch',e=>{e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});
