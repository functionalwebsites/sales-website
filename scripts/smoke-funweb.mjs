// Serve dist/funweb on localhost:8873 after running package-sites.mjs.
// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node scripts/smoke-funweb.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:8873', viewport: { width: 360, height: 800 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/docs/export-selfhost/');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const nav = page.locator('#site-nav');
  const toggle = page.locator('#header-placeholder .menu-toggle');
  assert.ok(await nav.evaluate(el => el.inert));
  await toggle.press('Enter');
  assert.equal(await nav.locator('a:focus').innerText(), 'Home');
  assert.equal(await nav.locator('[aria-current="page"]').innerText(), 'Docs');
  await page.keyboard.press('Escape');
  assert.ok(await toggle.evaluate(el => el.matches(':focus')));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForFunction(() => !document.querySelector('#header-placeholder').shadowRoot.querySelector('nav').inert);

  await page.goto('/qr/');
  await page.fill('#content', 'example.com');
  for (const ext of ['png', 'svg']) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download-' + ext)]);
    const bytes = await readFile(await file.path());
    assert.equal(file.suggestedFilename(), 'qr-code.' + ext);
    assert.ok(ext === 'png' ? bytes.readUInt32BE() === 0x89504e47 : bytes.toString().includes('<svg'));
  }
  await page.fill('#content', 'invalid url');
  await page.waitForSelector('#content[aria-invalid="true"]');
  assert.ok(await page.isDisabled('#download-svg'));

  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/tools/contact-form/');
  await page.click('#addDropdown');
  const label = page.locator('.field-card[open] input[type=text]').first();
  assert.ok(await label.evaluate(input => {
    const rect = input.getBoundingClientRect();
    return input.matches(':focus') && rect.top >= 72 && rect.bottom <= innerHeight;
  }));
  await label.fill('Preferred day');
  await page.selectOption('.field-card[open] select', 'textarea');
  assert.equal(await page.locator('.field-card[open] summary span').textContent(), 'Preferred day');
  await page.click('.field-card[open] button:first-child');
  assert.equal(await page.locator('.field-card').nth(4).locator('summary span').textContent(), 'Preferred day');
  await page.click('#saveForm');
  await page.reload();
  assert.match(await page.inputValue('#code'), /Preferred day/);
  await page.evaluate(() => {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ id: String(i) }))));
  });
  await page.click('#openBuilder');
  assert.match(await page.innerText('#status'), /Library full/);
  assert.equal(await page.evaluate(() => getLibrary().at(-1).id), '39');

  await page.goto('/build/');
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  // A warm HTTP cache can hide missing URLs in the service worker cache.
  const session = await context.newCDPSession(page);
  await session.send('Network.clearBrowserCache');
  await context.setOffline(true);
  page.on('response', res => { if (res.status() >= 400) errors.push(res.url()); });
  await page.reload();
  await page.waitForFunction(() => typeof ProjectStorage !== 'undefined' && ProjectStorage.db);
  await page.click('.new-project-card');
  await page.fill('#new-project-name', 'Offline test');
  await page.click('#setup-create-button');
  await page.waitForSelector('#view-editor:visible');
  assert.equal(await page.textContent('#editor-project-name'), 'Offline test');
  assert.deepEqual(errors, []);
  console.log('PASS mobile keyboard navigation, hosting table, QR downloads, form editing and storage, offline project creation');
} finally {
  await browser.close();
}
