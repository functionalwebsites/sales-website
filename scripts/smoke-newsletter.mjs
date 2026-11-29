// Local checks only: no contacts or real email services are used.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { onRequest } from '../functions/api/newsletter.js';
const submit = (data, env = {}, options = {}) => onRequest({
  env,
  request: new Request('https://functionalwebsites.com/api/newsletter', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...options.headers },
    body: JSON.stringify(data),
  }),
});
assert.equal((await submit({ email: 'bad' })).status, 400);
assert.equal((await submit(null)).status, 400);
assert.equal((await submit({ email: 'reader@example.com' })).status, 503);
assert.equal((await submit({ email: 'reader@example.com' }, {}, { headers: { Origin: 'https://other.example' } })).status, 403);
assert.equal((await submit({ company: 'bot' })).status, 200);
const records = new Map();
let writes = 0;
const env = { NEWSLETTER: {
  get: async key => records.get(key)?.value || null,
  put: async (key, value, options) => { writes++; records.set(key, { value, ...options }); },
} };
assert.equal((await submit({ email: ' Reader@example.com ', source: 'homepage' }, env)).status, 200);
assert.equal(records.size, 1);
assert.equal([...records.values()][0].metadata.email, 'reader@example.com');
assert.equal([...records.values()][0].metadata.source, 'homepage');
assert.equal((await submit({ email: 'reader@example.com', source: 'footer' }, env)).status, 200);
assert.equal(writes, 1, 'Duplicate signup must preserve original record');
assert.equal((await submit({ email: 'second@example.com' }, env)).status, 200);
assert.equal(records.size, 2);
assert.equal((await submit({ email: 'reader@example.com' }, { NEWSLETTER: { get: async () => { throw new Error('offline'); } } })).status, 503);
assert.equal((await submit({ email: 'reader@example.com' }, { NEWSLETTER: { get: async () => null, put: async () => { throw new Error('write failed'); } } })).status, 503);
const footer = (await readFile(new URL('../components/footer.html', import.meta.url), 'utf8')).trim();
const components = await readFile(new URL('../components/components.js', import.meta.url), 'utf8');
assert.ok(components.includes(footer), 'Rendered footer must match footer source');
console.log('Newsletter checks passed: validation, origin, configuration, honeypot, storage, duplicates, failures, and shared footer.');
