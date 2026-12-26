// Service worker: deixa o app funcionar offline (útil na academia sem sinal).
// Responde do cache na hora e atualiza em segundo plano.
// Imagens dos exercícios entram no cache conforme aparecem na tela.
importScripts('versao.js');
const CACHE = 'treino-' + VERSAO;
const ARQUIVOS = ['./', './index.html', './style.css', './versao.js', './exercicios.js', './app.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  // cache: 'reload' ignora o cache HTTP, para a versão nova não pegar arquivos antigos.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const salvo = await cache.match(e.request, { ignoreSearch: true });
      const rede = fetch(e.request)
        .then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; })
        .catch(() => salvo || Response.error());
      return salvo || rede;
    })
  );
});
