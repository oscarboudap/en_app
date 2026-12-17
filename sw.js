const V='setlist-v15';
const FILES=["./", "index.html", "README.md", "tests.html", "css/app.css", "js/app.js", "js/scheduler.js", "js/storage.js", "js/answer-checking.js", "data/support.json", "data/vocab.json", "data/grammar-lessons.json", "data/transformations.json", "data/cloze.json", "data/multiple-choice-cloze.json", "data/word-formation.json", "data/dictations.json", "data/idioms.json", "data/collocations.json", "data/phrasal-verbs.json", "data/word-order.json", "data/listening-texts.json", "data/writing-prompts.json", "data/curriculum.json", "manifest.webmanifest", "mespeak.js", "mespeak_config.json", "voices/en/en-rp.json", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon.png", "fonts/anton-latin-400-normal.woff2", "fonts/archivo-latin-400-normal.woff2", "fonts/archivo-latin-500-normal.woff2", "fonts/archivo-latin-700-normal.woff2", "fonts/space-mono-latin-400-normal.woff2", "fonts/space-mono-latin-700-normal.woff2"];
FILES.push("js/ai.js");
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(res=>{const cp=res.clone();if(res.ok&&new URL(e.request.url).origin===location.origin)caches.open(V).then(c=>c.put(e.request,cp));return res}).catch(()=>caches.match('index.html'))));
});
