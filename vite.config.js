import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** Lists the built files inside the service worker, so the whole app works offline after one visit. */
const offline = () => ({
  name: 'offline-list',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !/\.woff$/.test(f));
    const list = ['/', '/manifest.webmanifest', '/icon.svg', ...files.filter((f) => f !== 'index.html').map((f) => `/${f}`)];
    // File names carry content hashes, so this changes exactly when the app does.
    let h = 0;
    for (const c of list.join('|') + String(bundle['index.html']?.source || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: SW.replace('__FILES__', JSON.stringify(list)).replace('__VERSION__', h.toString(36)) });
  },
});
const SW = `const CACHE = 'daily-grind-__VERSION__';
const FILES = __FILES__;
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('daily-grind-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? '/' : e.request;
  e.respondWith(caches.match(key, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(e.request)));
});
`;

export default defineConfig({
  plugins: [react(), offline()],
  build: { target: 'es2022' },
  test: { environment: 'node', testTimeout: 20000 },
});
