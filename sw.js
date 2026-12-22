/* Bov Control — funcionamento sem internet. Guarda os arquivos do app no aparelho.
   Os dados ficam no próprio app (IndexedDB); este arquivo só cuida das telas e bibliotecas. */
const VERSAO = 'bov-2026-12-22b';
const ARQUIVOS = ['./', './index.html', './app.js?v=20261222-6', './config.js', './logo.png', './manifest.webmanifest',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => Promise.all(ARQUIVOS.map(u => c.add(u[0] === '.' ? new Request(u, { cache: 'reload' }) : u).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || /supabase\.co$/.test(u.hostname)) return; // dados sempre direto do banco
  const proprio = u.origin === location.origin;
  if (proprio) {
    // arquivos do app: tenta a internet primeiro (para receber atualizações), usa a cópia guardada se estiver sem rede
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(VERSAO).then(c => c.put(r, cp)); } return res; })
      .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('./index.html'))));
    return;
  }
  // bibliotecas e fontes: usa a cópia guardada; se não tiver, baixa e guarda
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(VERSAO).then(c => c.put(r, cp)); } return res; })));
});
