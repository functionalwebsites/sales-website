// Exercise the Pages Function without sending any email.
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/quote.js';
import { compareRenewal, websiteAddress } from '../get-a-quote/estimate.js';

const bill = { bill: '20', period: 'monthly', ongoing: '0', extra: '0' };
assert.equal(compareRenewal(bill).headline, '$420 saved over three years');
assert.equal(compareRenewal({ ...bill, bill: '100', period: 'yearly' }).headline, 'Even after three years');
assert.equal(compareRenewal({ ...bill, bill: '220.50', period: 'yearly', ongoing: '60', extra: '150' }).headline, '$31.50 saved over three years');
assert.equal(compareRenewal({ ...bill, bill: '0' }).headline, '$300 extra over three years');
assert.equal(compareRenewal({ ...bill, bill: '10.01' }).headline, '$60.36 saved over three years');
assert.match(compareRenewal({ ...bill, ongoing: '240' }).payback, /stay put/);
assert.match(compareRenewal({ ...bill, bill: '200', period: 'yearly' }).payback, /18 months/);
assert.equal(websiteAddress('example.com/project'), 'https://example.com/project');
assert.equal(websiteAddress('http://example.org/'), 'http://example.org/');

const env = { EMAIL_FROM: 'sender@example.org', CLOUDFLARE_ACCOUNT_ID: 'test', CLOUDFLARE_API_TOKEN: 'test' };
const inquiry = {
  service: 'simple-clone', existingUrl: 'example.org', email: 'customer@example.org',
  renewal: bill, notes: 'Keep <booking> & email',
};
const submit = data => onRequest({
  request: new Request('https://example.org/api/quote', { method: 'POST', body: JSON.stringify(data) }),
  env,
});
const fetch = globalThis.fetch;
const messages = [];
globalThis.fetch = async (url, request) => {
  assert.match(url, /\/email\/sending\/send$/);
  messages.push(JSON.parse(request.body));
  return Response.json({ success: true, result: { id: 'local' } });
};
try {
  for (const patch of [
    { renewal: null }, { renewal: { ...bill, period: 'weekly' } },
    ...['', ' ', null, -1, '10.001', 'Infinity', 'NaN', true].map(value => ({ renewal: { ...bill, bill: value } })),
    { renewal: { ...bill, extra: -10 } }, { renewal: { ...bill, ongoing: -10 } },
    { existingUrl: '' }, { existingUrl: 'invalid' }, { existingUrl: 'javascript:alert(1)' },
    { phone: '123' }, { email: 'missing' }, { service: 'unknown' },
  ]) assert.equal((await submit({ ...inquiry, ...patch })).status, 400, JSON.stringify(patch));
  assert.equal((await submit({ ...inquiry, company: 'trap' })).status, 200);
  assert.equal(messages.length, 0);

  const response = await submit({ ...inquiry, renewal: { ...bill, savings: 'fake' } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).estimate.priceLow, 300);
  assert.equal(messages.length, 2);
  assert.equal(messages[1].to, inquiry.email);
  for (const { text, html } of messages) {
    assert.match(text, /https:\/\/example.org\//);
    assert.match(text, /\$20 per month/);
    assert.match(text, /\$420 saved over three years/);
    assert.match(html, /Keep &lt;booking&gt; &amp; email/);
    assert.doesNotMatch(html, /fake|<booking>|Content status/);
  }
  const project = await submit({ email: inquiry.email, service: 'new-static-site', pages: '1' });
  assert.equal((await project.json()).estimate.priceLow, 1500);
  assert.equal(messages.length, 4);
  assert.match(messages[3].text, /\$1,500-\$3,750/);
  assert.doesNotMatch(messages[3].text, /renewal check/);
} finally {
  globalThis.fetch = fetch;
}
console.log('Quote API, renewal math, validation and both email recaps passed using mock transport.');
