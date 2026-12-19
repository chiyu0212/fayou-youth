const CACHE_NAME = 'fayou-youth-v4-demo'
const APP_URL = new URL('./', self.location.href).href
const STATIC_URLS = [
  APP_URL,
  new URL('./manifest.webmanifest', self.location.href).href,
  new URL('./icon.svg', self.location.href).href
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_URLS))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('fayou-youth-') && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return

  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match(APP_URL).then((cached) => {
        if (cached) return cached
        return fetch(event.request).then((response) => {
          const copy = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(APP_URL, copy))
          return response
        })
      })
    )
    return
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  )
})
