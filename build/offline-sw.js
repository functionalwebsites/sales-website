const FW_BUILDER_CACHE = 'fw-builder-offline-2027-01-01-move-css';
const FW_IS_ROOT_WORKER = new URL(self.location.href).pathname === '/sw.js';

const FW_APP_ASSETS = [
  '/build/vendor/jszip.min.js',
  '/build/js/core.js',
  '/build/js/renderers.js',
  '/build/js/dashboard-import.js',
  '/build/js/editor-canvas.js',
  '/build/js/props-panel.js',
  '/build/js/image-library.js',
  '/build/js/library.js',
  '/build/js/pro-extras.js',
  '/build/js/export.js',
  '/build/js/settings.js',
  '/build/js/deploy/ui.js',
  '/build/js/deploy/github.js',
  '/build/js/deploy/cloudflare.js',
  '/build/js/section-source.js',
  '/build/js/section-code.js',
  '/build/js/site-files.js',
  '/build/vendor/editor-kit.min.js',
  '/build/js/code-editor.js',
  '/build/js/html-source.js',
  '/build/js/element-editor.js',
  '/build/js/element-library.js',
  '/build/js/css-browser.js',
  '/build/js/html-layers.js',
  '/build/js/file-properties.js',
  '/build/js/code-workspace.js',
  '/build/js/preview-tabs.js',
  '/build/js/components.js',
  '/build/js/preview-width.js',
  '/build/js/code-scope.js',
  '/build/js/css-move.js',
  '/build/js/context-menu.js',
  '/build/js/learn.js',
  '/build/js/live-source.js',
  '/build/js/selection.js',
  '/build/js/svg-editor.js',
  '/build/js/animation-editor.js',
  '/build/js/grid-editor.js',
  '/build/learn.css',
  '/qr/vendor/qrcode.js',
  '/build/js/project-versions.js',
  '/build/js/site-transfer.js',
  '/build/js/app.js',
  '/build/js/project-setup.js',
  '/build/setup.css',
  '/build/js/site-settings.js',
  '/build/js/design-tools.js',
  '/build/js/project-storage.js',
  '/styles/shared.css',
];

const FW_BUILDER_ASSETS = [
  ...(FW_IS_ROOT_WORKER ? ['/'] : []),
  '/build/',
  '/build/index.html',
  ...FW_APP_ASSETS,
  '/components/phone-contact.js',
  '/styles/phone-contact.css',
  '/styles/fonts/JetBrainsMono-Regular.woff2',
  '/styles/fonts/JetBrainsMono-Bold.woff2',
  '/styles/fonts/JetBrainsMono-ExtraBold.woff2',
  '/img/favicon/apple-touch-icon.png',
  '/img/favicon/favicon-32x32.png',
  '/img/favicon/favicon-16x16.png',
  '/img/favicon/site.webmanifest',
  '/img/favicon/safari-pinned-tab.svg',
  '/img/favicon/browserconfig.xml',
];

const shouldHandle = request => {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  return (
    request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname === '/build/' ||
    url.pathname.startsWith('/build/') ||
    url.pathname === '/qr/vendor/qrcode.js' ||
    url.pathname.startsWith('/styles/') ||
    url.pathname.startsWith('/components/') ||
    url.pathname.startsWith('/img/favicon/')
  );
};

const cacheResponse = async (request, response) => {
  if (!response || (!response.ok && response.type !== 'opaque')) return response;
  const cache = await caches.open(FW_BUILDER_CACHE);
  await cache.put(request, response.clone());
  return response;
};

const precacheAsset = async (cache, asset) => {
  try {
    // Cache navigation under its normal URL, but fetch the HTML for this release.
    const version = new URL(self.location.href).searchParams.get('v');
    const page = asset === '/' || asset === '/build/' || asset === '/build/index.html';
    const response = await fetch(page && version ? asset + '?v=' + encodeURIComponent(version) : asset);
    if (response.ok) await cache.put(asset, response);
  } catch {
    // Optional offline assets should not block service worker installation.
  }
};

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(FW_BUILDER_CACHE)
      .then(cache => Promise.all(FW_BUILDER_ASSETS.map(asset => precacheAsset(cache, asset))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('fw-builder-offline-') && key !== FW_BUILDER_CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (!shouldHandle(event.request)) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(event.request);
      return await cacheResponse(event.request, response);
    } catch {
      const cached = await caches.match(event.request);
      if (cached) return cached;

      if (event.request.mode === 'navigate') {
        return await caches.match(FW_IS_ROOT_WORKER ? '/' : '/build/') ||
          await caches.match('/build/index.html');
      }

      return new Response('Offline asset not cached.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  })());
});
