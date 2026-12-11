import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { onRequest } from '../funweb/functions/_middleware.js';
import { onRequest as salesRoute } from '../functions/_middleware.js';
const context = url => ({request: new Request(url), env: {ASSETS: {fetch: req => new Response(new URL(req.url).pathname)}}, next: () => new Response('next')});
assert.equal(await (await salesRoute(context('https://build.functionalwebsites.com/'))).text(), '/build/');
assert.equal(await (await salesRoute(context('https://build.functionalwebsites.com/pricing/'))).text(), '/build/pricing/');
assert.equal(await (await salesRoute(context('https://functionalwebsites.com/pricing/'))).text(), 'next');
assert.equal((await onRequest(context('https://funweb.dev/build/templates/plumber-website-template.json'))).status, 404);
assert.equal(await (await onRequest(context('https://funweb.dev/api/arbitrary'))).text(), 'next');
const originalFetch = globalThis.fetch;
let upstream;
globalThis.fetch = async req => { upstream = req; return new Response('{"valid":false}', {status: 404}); };
try {
  const ctx = context('https://funweb.dev/api/validate-token');
  ctx.request = new Request(ctx.request, {method: 'POST', body: '{"token":"example"}', headers: {'Content-Type':'application/json'}});
  const result = await onRequest(ctx);
  assert.equal(upstream.url, 'https://functionalwebsites.com/api/validate-token');
  assert.equal(upstream.method, 'POST');
  assert.equal(await upstream.text(), '{"token":"example"}');
  assert.equal(result.status, 404);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
} finally { globalThis.fetch = originalFetch; }
for (const site of ['sales', 'funweb']) {
  const html = await readFile(`dist/${site}/index.html`, 'utf8');
  for (const [, path] of html.matchAll(/(?:src|href)="(\/(?:build|styles|img)\/[^"?#]+)"/g)) {
    if (path.endsWith('/')) continue;
    await access(`dist/${site}${path}`);
  }
}
const salesHome = await readFile('dist/sales/index.html', 'utf8');
const staticGuide = await readFile('dist/sales/static-websites/index.html', 'utf8');
assert.match(salesHome, /href="\/static-websites\/"/);
assert.match(staticGuide, /rel="canonical" href="https:\/\/functionalwebsites.com\/static-websites\/"/);
for (const id of ['features', 'comparison', 'services']) {
  assert.match(staticGuide, new RegExp(`id="${id}"`));
  assert.doesNotMatch(salesHome, new RegExp(`id="${id}"`));
}
await access('dist/sales/styles/static-websites.css');
await assert.rejects(access('dist/funweb/static-websites/index.html'));
assert.doesNotMatch(salesHome, /<h2[^>]*>DIY Site Builder/);
const salesPricing = await readFile('dist/sales/pricing/index.html', 'utf8');
assert.doesNotMatch(salesPricing, /onclick="startStripeCheckout/);
const builder = await readFile('dist/funweb/build/index.html', 'utf8');
assert.doesNotMatch(builder, /Moving to funweb.dev/);
assert.match(builder, /'build.funweb.dev'/);
assert.match(await readFile('dist/funweb/pricing/index.html', 'utf8'), /9.99/);
await assert.rejects(access('dist/funweb/tools/invoice/index.html'));
// Sales appearance controls must not leak into the separately deployed builder.
for (const page of ['index.html','services/index.html','get-a-quote/index.html','static-websites/index.html','qr/index.html']) {
  assert.match(await readFile(`dist/sales/${page}`, 'utf8'), /src="\/components\/appearance.js"/);
}
for (const page of ['index.html','docs/index.html','tools/index.html','build/index.html']) {
  assert.doesNotMatch(await readFile(`dist/funweb/${page}`, 'utf8'), /src="\/components\/appearance.js"/);
}
for (const asset of ['ink.css','dark.css','ink-dark.css','assets/frame-light.svg','assets/button-light.svg','assets/frame.svg','assets/button.svg','assets/handdrawn-logo.jpg','assets/PermanentMarker-Regular.ttf']) {
  await access(`dist/sales/styles/themes/${asset}`);
}
console.log('Site split checks passed: host routes, backend forwarding, assets, pricing, and builder routing.');
