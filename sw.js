/* يحفظ ملفات الموقع نفسها على الجهاز لتعمل دون إنترنت. لا يحفظ أي بيانات للطالب. */
const CACHE = 'tma2-v2';
const FILES = ['./', 'assets/css/style.css', 'assets/js/common.js', 'assets/js/prefs.js',
  ...['arabic-400', 'arabic-700', 'latin-400', 'latin-700'].map(f => `assets/fonts/tajawal-${f}-normal.woff2`),
  'activity-1/', 'activity-1/activity.js', 'activity-2/', 'activity-2/activity.js', 'activity-3/', 'activity-3/activity.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('tma2-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // الشبكة أولاً ليصل أي تحديث، ثم النسخة المحفوظة عند انقطاعها
  e.respondWith(fetch(e.request).then(r => {
    if (r.status === 200) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
