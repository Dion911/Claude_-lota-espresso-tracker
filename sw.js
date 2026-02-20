const CACHE_NAME = 'lota-espresso-v2';
const BASE = '/Claude_-lota-espresso-tracker';
const ASSETS = [
  BASE + '/',
  BASE + '/index.html',
  BASE + '/styles.css',
  BASE + '/app.js',
  BASE + '/icons/portafilter.png',
  BASE + '/icons/coffee_guy.png',
  BASE + '/icons/helmet_girl.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
});

self.addEventListener('fetch', e => {
  e.respondWith(
    caches.match(e.request).then(res => res || fetch(e.request))
  );
});
