import assert from 'node:assert/strict';
import { readFile, access, readdir } from 'node:fs/promises';
import vm from 'node:vm';
import { onRequest } from '../functions/api/pro-extras.js';
import { PRO_EXTRA_FILES, collectProExtras } from '../functions/_utils/pro-extras.js';
import { onRequest as productRoute } from '../funweb/functions/_middleware.js';
import { onRequest as salesRoute } from '../functions/_middleware.js';
const read = path => readFile(path, 'utf8');
const extras = collectProExtras(await Promise.all(PRO_EXTRA_FILES.map(async path => JSON.parse(await read('.' + path)))));
assert.equal(extras.pageTemplates.length, 1);
assert.equal(extras.blocks.length, 2);
const storage = new Map();
const status = { textContent: '' };
const button = {};
let calls = 0;
const context = vm.createContext({
  console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout,
  location: { origin: 'https://audit.test' },
  localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) },
  document: { querySelectorAll: selector => selector.includes('status') ? [status] : [button] },
  renderLibraryModal() {}, renderNewProjectTemplateOptions() {}, renderTemplatesSection() {},
  fetch: async () => { calls++; return Response.json(extras); }
});
context.window = context;
for (const path of ['core', 'pro-extras']) vm.runInContext(await read(`build/js/${path}.js`), context);
await context.initProExtras();
assert.equal(calls, 0, 'Free users must not request premium content');
assert.equal(button.hidden, true);
storage.set('fw_pro_token', 'test-only-not-a-real-customer-token');
await context.initProExtras();
assert.equal(calls, 1);
assert.equal(button.hidden, false);
assert.match(status.textContent, /are ready/);
assert.equal(context.getLibraryData().blocks.length, 2);
assert.equal(context.getLibraryData().pageTemplates.length, 1);
let library = context.getLibraryData();
library.blocks[0].name = 'My edited included block';
library.blocks.push({ ...library.blocks[0], id: 'custom-user-block', name: 'My own block' });
context.saveLibraryData(library);
await context.initProExtras();
assert.equal(context.getLibraryData().blocks.length, 3);
assert.equal(context.getLibraryData().blocks[0].name, 'My edited included block');
library = context.getLibraryData();
library.blocks = library.blocks.filter(item => item.id !== extras.blocks[1].id);
context.saveLibraryData(library);
await context.initProExtras();
assert.equal(context.getLibraryData().blocks.length, 2, 'Do not undo a deliberate deletion on reload');
await context.initProExtras(true);
assert.equal(context.getLibraryData().blocks.length, 3, 'Restore must re-add missing included items');
assert.equal(context.getLibraryData().blocks[0].name, 'My edited included block');
const before = JSON.stringify(context.getLibraryData());
context.fetch = async () => new Response('unavailable', { status: 503 });
await context.initProExtras();
assert.equal(JSON.stringify(context.getLibraryData()), before);
assert.match(status.textContent, /Could not load/);
assert.equal(button.disabled, false);
context.fetch = async () => Response.json({ error: 'bad payload' });
await context.initProExtras();
assert.equal(JSON.stringify(context.getLibraryData()), before);
context.fetch = async () => Response.json(extras);
await context.initProExtras();
assert.match(status.textContent, /are ready/);
// A previously imported pack is recognized by stable ID, without losing edits.
storage.clear();
context.saveLibraryData({ blocks: [{ ...extras.blocks[0], name: 'Previously customized' }], pageTemplates: [] });
context.installProExtras(extras);
assert.equal(context.getLibraryData().blocks.length, 2);
assert.equal(context.getLibraryData().blocks[0].name, 'Previously customized');
// New extras are installed even after earlier IDs have been marked as installed.
context.installProExtras({ ...extras, blocks: [...extras.blocks, { ...extras.blocks[0], id: 'future-extra' }] });
assert.equal(context.getLibraryData().blocks.length, 3);

const token = 'test-only-not-a-real-customer-token';
let assetReads = 0;
const env = {
  TOKENS: { get: async key => key === `token:${token}` ? 'record' : null },
  ASSETS: { fetch: async req => { assetReads++; return new Response(await read('.' + new URL(req.url).pathname)); } }
};
const request = body => new Request('https://audit.test/api/pro-extras', { method: 'POST', body: JSON.stringify(body) });
assert.equal((await onRequest({ request: new Request('https://audit.test/api/pro-extras'), env })).status, 405);
assert.equal((await onRequest({ request: new Request('https://audit.test/api/pro-extras', { method: 'POST', body: 'broken' }), env })).status, 400);
for (const value of [null, 123, {}, 'short', 'x'.repeat(513), 'unrecognized-token-1234567890']) {
  assert.equal((await onRequest({ request: request({ token: value }), env })).status, 401);
}
assert.equal(assetReads, 0, 'Unauthorized requests must not read premium assets');
const response = await onRequest({ request: request({ token }), env });
assert.equal(response.status, 200);
assert.equal(response.headers.get('cache-control'), 'private, no-store');
assert.deepEqual(await response.json(), extras);
assert.equal((await onRequest({ request: request({ token }), env: {} })).status, 503);
assert.equal((await onRequest({ request: request({ token }), env: { ...env, ASSETS: { fetch: async () => new Response('missing', { status: 404 }) } } })).status, 503);

// The downloaded editor installs the same extras with no network or token.
storage.clear();
const portable = await read('dist/portable/index.html');
const portableScript = [...portable.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(match => match[1]).find(js => js.includes('function installProExtras'));
assert.ok(portableScript);
assert.doesNotMatch(portableScript, /\/api\/pro-extras/);
// Fresh context for the script's top-level let.
const local = vm.createContext({ ...context, isProUnlocked: () => true, fetch: () => { throw new Error('Local extras cannot use the network'); } });
vm.runInContext(await read('build/js/core.js'), local);
vm.runInContext('function isProUnlocked() { return true; }', local);
vm.runInContext(portableScript, local);
await local.initProExtras();
assert.equal(context.getLibraryData().blocks.length, 2);
assert.equal(context.getLibraryData().pageTemplates.length, 1);
assert.match(status.textContent, /are ready/);

for (const [route, host] of [[productRoute, 'funweb.dev'], [productRoute, 'build.funweb.dev'], [salesRoute, 'functionalwebsites.com']]) {
  for (const path of ['/marketplace', '/marketplace/', '/marketplace/index.html', '/marketplace/previews/old.png']) {
    const response = await route({ request: new Request(`https://${host}${path}`) });
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), 'https://build.funweb.dev/');
  }
}
async function checkPublic(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory() && entry.name !== 'functions') await checkPublic(path);
    else if (entry.isFile() && /\.(html|xml)$/.test(entry.name)) assert.doesNotMatch(await read(path), /(?:href="[^"]*\/marketplace|>Marketplace<|marketplace access)/i, path);
  }
}
for (const site of ['sales', 'funweb']) {
  await assert.rejects(access(`dist/${site}/marketplace/index.html`));
  await checkPublic(`dist/${site}`);
}
console.log('Pro extras checks passed: automatic installation, edit preservation, deduplication, deletion/restore, retries, authorization, local offline installation, redirects and public links.');
