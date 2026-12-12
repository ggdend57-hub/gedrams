// gedram service worker. Меняйте CACHE_VERSION при каждом обновлении файлов,
// чтобы у пользователей подтянулась новая версия.
const CACHE_VERSION = 'gedram-v1';
const SHELL_CACHE = CACHE_VERSION + '-shell';
const RUNTIME_CACHE = CACHE_VERSION + '-runtime';

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

// Эти запросы никогда не кэшируем и не перехватываем: Firebase Auth, база данных, reCAPTCHA.
// Иначе вход и онлайн-сообщения могут сломаться.
function shouldBypass(url) {
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return false;
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) return false;
  return /firebase|firebaseio|identitytoolkit|securetoken|recaptcha|google\.com|googleapis\.com/.test(url.hostname + url.pathname);
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(cache => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !k.startsWith(CACHE_VERSION)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (shouldBypass(url)) return;

  // Навигация (открытие страницы): сначала сеть, при отсутствии сети — кэш
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then(c => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  // Остальное (свои файлы, CDN, шрифты, Firebase SDK): отдаём из кэша сразу и обновляем в фоне
  event.respondWith(
    caches.open(RUNTIME_CACHE).then(cache =>
      cache.match(req).then(cached => {
        const network = fetch(req).then(res => {
          if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    )
  );
});
