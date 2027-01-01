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
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const heading = await page.locator('#home-heading').boundingBox();
  assert.ok(Math.abs(heading.y + heading.height / 2 - 400) < 1);
  const next = page.locator('.dock .actions a');
  assert.deepEqual(await next.allTextContents(), ['open builder', 'getting started']);
  await page.locator('.file-demo').evaluate(el => el.scrollIntoView());
  await page.waitForSelector('.dock a[href="/pricing/"]');
  await page.locator('.palette').press('Enter');
  await page.click('[data-color="green"]');
  await page.click('[data-part="background"]');
  await page.click('[data-color="black"]');
  assert.equal(await page.locator('.product-colors [role=status]').textContent(), 'green on black');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('.palette').evaluate(el => el.matches(':focus')));
  await page.goto('/docs/cloudflare/');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).color), 'rgb(0, 255, 0)');
  await page.click('.palette');
  await page.click('[data-reset]');
  await page.click('[data-close]');
  await page.goto('/docs/export-selfhost/');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const nav = page.locator('#site-nav');
  const toggle = page.locator('#header-placeholder .menu-toggle');
  assert.ok(await nav.evaluate(el => el.inert));
  await toggle.press('Enter');
  assert.equal(await nav.locator('a:focus').textContent(), 'Home');
  assert.equal(await nav.locator('[aria-current="page"]').textContent(), 'Docs');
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
  // The offline dashboard should animate from the actual trigger, even inside its shadow root.
  await page.setViewportSize({width: 710, height: 820});
  const trigger = page.locator('.palette');
  const timings = await trigger.evaluate(button => {
    button.click();
    return [...button.getRootNode().querySelectorAll('.swatches button')].map(el => {
      const animation = el.getAnimations()[0];
      animation.finish();
      return animation.effect.getTiming().duration;
    });
  });
  assert.deepEqual(timings, [340, 340, 340, 340]);
  await page.click('[data-part=background]');
  const blue = await page.locator('.swatches [data-color=blue]').boundingBox();
  assert.ok(blue.x + blue.width < (await page.locator('.color-tools').boundingBox()).x);
  await page.click('[data-part=text]');
  await page.click('[data-color=white]');
  assert.equal(await page.locator('.product-colors [role=status]').textContent(), 'white on black');
  await page.click('.product-colors [data-reset]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.palette:focus');
  await page.setViewportSize({width: 360, height: 800});
  await page.emulateMedia({reducedMotion:'reduce'});
  const dot = await trigger.locator('span').first().boundingBox();
  const again = () => page.mouse.click(dot.x + dot.width / 2, dot.y + dot.height / 2);
  await again();
  await page.waitForSelector('.product-colors[open]');
  assert.equal(await page.locator('.swatches').evaluate(el => el.getAnimations({subtree:true}).length), 0);
  await again();
  await page.waitForSelector('.product-colors', {state:'hidden'});
  await page.getByRole('button', {name: 'Create New Website', exact: true}).click();
  await page.fill('#new-project-name', 'Offline test');
  await page.click('#setup-create-button');
  await page.waitForSelector('#view-editor:visible');
  assert.equal(await page.textContent('#editor-project-name'), 'Offline test');
  await page.click('.builder-menu-toggle');
  await page.click('#mob-overflow-menu .send-site');
  await page.waitForSelector('.transfer-scan svg');
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);

  // Compare the rendered text, since different header controls can shift the
  // baseline even if the links have the same font size.
  await context.setOffline(false);
  const wordmarks = new Map();
  const check = await context.newPage();
  for (const route of ['/', '/build/', '/qrweb/']) {
    await check.goto(route);
    const mark = check.locator('.product-mast .wordmark');
    await mark.waitFor();
    await check.evaluate(() => document.fonts.ready);
    for (const width of [390, 768, 1024, 1366, 2560]) {
      await check.setViewportSize({width, height: 800});
      const bounds = await mark.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const {x, y, width, height} = range.getBoundingClientRect();
        return [x, y, width, height, getComputedStyle(el).fontSize];
      });
      if (route === '/') wordmarks.set(width, bounds);
      else assert.deepEqual(bounds, wordmarks.get(width), route + ' wordmark at ' + width);
    }
  }
  await check.close();
  console.log('PASS mobile keyboard navigation, hosting table, QR downloads, form editing and storage, offline project creation');
} finally {
  await browser.close();
}
