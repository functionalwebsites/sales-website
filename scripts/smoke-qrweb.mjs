// Serve dist/funweb on port 8873, or set FUNWEB_URL to your local preview.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const previewURL = process.env.FUNWEB_URL || 'http://127.0.0.1:8873';

for (const engine of [chromium, webkit]) {
  // Switching Playwright WebKit offline can intercept navigations ahead of
  // the worker. Shut down this disposable origin to really lose the network.
  const server = createServer(async (request, response) => {
    try {
      const result = await fetch(previewURL + request.url);
      response.writeHead(result.status, {
        'content-type':result.headers.get('content-type'), 'cache-control':'no-store'
      });
      response.end(Buffer.from(await result.arrayBuffer()));
    } catch { response.writeHead(502).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  const browser = await engine.launch(engine === chromium ? {channel:'chrome'} : {});
  try {
    const context = await browser.newContext({baseURL});
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const $ = id => page.locator('#' + id);
    const tab = name => page.click('[data-tab="' + name + '"]');
    const ready = () => page.waitForSelector('#symbol canvas', {state:'attached'});
    async function checkPalette() {
      const originalBackground = await $('bg').inputValue();
      const palette = page.getByRole('button', {name:'Change text and background colors'});
      const dialog = page.getByRole('dialog', {name:'Choose colors'});
      await palette.press('Enter');
      await dialog.waitFor();
      const circles = dialog.locator('.swatches [data-color]');
      await circles.evaluateAll(elements => Promise.all(elements.flatMap(el => el.getAnimations().map(a => a.finished))));
      assert.ok(await dialog.locator('[data-color=white]').isVisible());
      assert.equal(await circles.count(), 4);
      assert.ok(await circles.evaluateAll(elements => elements.every(el => {
        const rect = el.getBoundingClientRect();
        return rect.width > 80 && Math.abs(rect.width - elements[0].getBoundingClientRect().width) < 1 &&
          Math.abs(rect.width - rect.height) < 1 &&
          rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
      })));
      await dialog.locator('[data-color=green]').click();
      await dialog.locator('[data-part=background]').click();
      await dialog.locator('[data-color=black]').click();
      assert.equal(await dialog.getByRole('status').textContent(), 'green on black');
      assert.equal(await $('bg').inputValue(), originalBackground);
      await page.keyboard.press('Escape');
      await page.waitForSelector('.palette:focus');
      await palette.click();
      await dialog.locator('[data-reset]').click();
      assert.equal(await dialog.getByRole('status').textContent(), 'black on white');
      await dialog.locator('[data-close]').click();
    }
    const test = async () => {
      await ready();
      await page.evaluate(() => document.getElementById('notice').textContent = '');
      await $('test').click();
      await page.waitForFunction(() => document.getElementById('notice').textContent);
      assert.match(await $('notice').textContent(), /Image decoded here/);
    };
    await page.goto('/tools/');
    await page.click('a[href="/qrweb/"]');
    await page.waitForFunction(() => document.getElementById('offline')?.textContent === 'offline ready');
    assert.match(await $('readerOffline').textContent(), /offline ready in this browser/);
    // A registered worker alone doesn't guarantee that the scanner is saved.
    const evictScanner = () => page.evaluate(async () => {
      const cache = await caches.open((await caches.keys()).find(key => key.startsWith('qrweb-')));
      return cache.delete('./vendor/jsQR.js');
    });
    assert.ok(await evictScanner());
    await $('recheck').evaluate(button => button.click());
    await page.waitForFunction(() => document.getElementById('offline').textContent === 'offline ready');
    assert.ok(await page.evaluate(async () => !!(await caches.match('./vendor/jsQR.js'))));
    await test();
    assert.equal(await $('format').inputValue(), 'link');
    await checkPalette();
    assert.ok((await $('payload').inputValue()).startsWith('https://qr.funweb.dev/#q1.h.'));
    const scanLarge = () => page.locator('#bigCode canvas').evaluate(canvas =>
      QRWeb.scan(canvas, canvas.width, canvas.height));
    const original = await $('payload').inputValue();
    await $('checkCamera').click();
    assert.equal(await scanLarge(), 'https://qr.funweb.dev/');
    await page.click('[data-sample=tiny]');
    await page.waitForSelector('[data-sample=tiny][aria-pressed=true]');
    const tiny = await scanLarge();
    assert.ok(tiny.startsWith('https://qr.funweb.dev/#q1.t.'));
    assert.equal(await page.evaluate(async link => (await QRWeb.decode(link)).value, tiny),
      'You just opened a message from inside a QR code.');
    await page.keyboard.press('Escape');
    await $('enlarge').click();
    assert.equal(await scanLarge(), original);
    await $('closeScan').click();
    assert.equal(await $('payload').inputValue(), original);
    await $('run').click();
    await page.frameLocator('#preview').getByText('Hello, human!').waitFor();
    await $('sizeValue').fill('40');
    assert.equal(await $('size').inputValue(), '40');
    await $('size').press('ArrowLeft');
    assert.equal(await $('sizeValue').inputValue(), '39');
    await $('bgValue').fill('f0f0f0');
    assert.equal(await $('bg').inputValue(), '#f0f0f0');
    await $('bgValue').fill('invalid');
    assert.equal(await $('bg').inputValue(), '#f0f0f0');
    await $('bgValue').blur();
    assert.equal(await $('bgValue').inputValue(), '#f0f0f0');
    await $('fg').fill('#123456');
    assert.equal(await $('fgValue').inputValue(), '#123456');
    await tab('css');
    assert.match(await $('code').inputValue(), /background: #f0f0f0;[\s\S]*color: #123456;[\s\S]*font-size: 39px/);
    await tab('design');
    await $('heading').fill('你好 · 🌎 <Hello> & ☀');
    await page.frameLocator('#preview').getByText('你好 · 🌎 <Hello> & ☀').waitFor();
    for (const format of ['auto','percent','base64','packed','link']) {
      await $('format').selectOption(format);
      await test();
    }
    const link = await $('payload').inputValue();
    const exports = {};
    for (const type of ['png','svg']) {
      const [download] = await Promise.all([page.waitForEvent('download'), $(type).click()]);
      exports[type] = await download.path();
    }
    if (engine === chromium) {
      // Exercise the video path with a locally generated stream. No hardware required.
      await page.evaluate(() => {
        const code = document.querySelector('#symbol canvas');
        navigator.mediaDevices.getUserMedia = async () => {
          const stream = code.captureStream(10);
          window.testStream = stream;
          const paint = setInterval(() => {
            if (!stream.active) return clearInterval(paint);
            const ctx = code.getContext('2d');
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, 1, 1);
          }, 100);
          return stream;
        };
      });
    }
    await page.click('[data-view=reader]');
    if (engine === chromium) {
      await $('scan').click();
      await page.frameLocator('#result').getByText('你好 · 🌎 <Hello> & ☀').waitFor();
      assert.equal(await page.evaluate(() => window.testStream.active), false);
    }
    for (const type of ['png','svg']) {
      await $('paste').fill('');
      await $('photo').setInputFiles({name:'qr.'+type,mimeType:type==='svg'?'image/svg+xml':'image/png',
        buffer:await readFile(exports[type])});
      await page.frameLocator('#result').getByText('你好 · 🌎 <Hello> & ☀').waitFor();
    }
    await $('paste').fill('data:text/html,' + encodeURIComponent('<body style="background:navy"><h1>Original</h1><script>document.querySelector("h1").textContent="Changed"</script></body>'));
    await $('read').click();
    await page.frameLocator('#result').getByText('Original').waitFor();
    assert.equal(await page.frameLocator('#result').locator('body').evaluate(el => el.style.background), 'navy');
    await $('execute').click();
    await page.frameLocator('#result').getByText('Changed').waitFor();
    await $('paste').fill('#q1.h.bad');
    await $('read').click();
    await page.getByText(/Can’t read this code/).waitFor();
    await page.click('[data-view=studio]');
    await tab('text');
    await $('format').selectOption('raw');
    await $('code').fill('Café ☀');
    await test();
    for (const [level, limit] of Object.entries({L:2953,M:2331,Q:1663,H:1273})) {
      await $('level').selectOption(level);
      await $('code').fill('x'.repeat(limit));
      await ready();
      assert.equal(await $('percent').textContent(), '100.0%');
      await test();
      await $('code').fill('x'.repeat(limit + 1));
      await page.waitForFunction(() => document.getElementById('symbol').textContent.includes('over'));
      assert.ok(await $('png').isDisabled());
    }
    await tab('html');
    await $('code').fill('<p>Hello</p>');
    await tab('css');
    await $('code').fill('p { color: red }');
    await tab('js');
    await $('code').fill("document.querySelector('p').textContent='Done'");
    await test();
    await $('run').click();
    await page.frameLocator('#preview').getByText('Done').waitFor();
    for (const width of [320,390,768,1024,1366]) {
      await page.setViewportSize({width,height:768});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow ' + width);
      if (width === 320) await checkPalette();
    }
    const standalone = await context.newPage();
    standalone.setDefaultTimeout(6000);
    standalone.on('pageerror', e => errors.push(e.message));
    await standalone.goto('/qrweb/');
    await standalone.click('#scannerLink');
    await standalone.getByText('offline ready', {exact:true}).waitFor();
    assert.equal(standalone.url(), baseURL + '/qrweb/scan/');
    await standalone.click('#install');
    await standalone.locator('#help').waitFor();
    await standalone.click('#install');
    for (const [width,height] of [[320,568],[390,844],[844,390],[1366,768]]) {
      await standalone.setViewportSize({width,height});
      assert.ok(await standalone.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight + 1), 'Scanner overflow at ' + width);
    }
    await standalone.setViewportSize({width:390,height:844});
    const pasteScan = async raw => {
      await standalone.click('#pasteToggle');
      await standalone.fill('#paste', raw);
      await standalone.click('#manual button');
    };
    await pasteScan('data:text/html,' + encodeURIComponent('<h1>Inside</h1><script>document.body.textContent="Ran"</script>'));
    await standalone.frameLocator('iframe').getByText('Inside').waitFor();
    assert.equal(standalone.url(), baseURL + '/qrweb/scan/#page');
    assert.equal(await standalone.locator('iframe').getAttribute('sandbox'), '');
    const [otherTab] = await Promise.all([
      standalone.waitForEvent('popup'), standalone.getByText('open in new tab').click()
    ]);
    otherTab.setDefaultTimeout(6000);
    await otherTab.frameLocator('iframe').getByText('Inside').waitFor();
    assert.equal(new URL(otherTab.url()).pathname, '/qrweb/view/');
    assert.equal(await otherTab.evaluate(() => window.opener), null);
    await otherTab.close();
    await standalone.goBack();
    await standalone.locator('#scan').waitFor();
    await pasteScan('data:text/plain;base64,SGVsbG8=');
    await standalone.frameLocator('iframe').getByText('Hello').waitFor();
    await standalone.getByText('back', {exact:true}).click();
    await standalone.locator('#scan').waitFor();
    if (engine === chromium) {
      await standalone.evaluate(() => {
        navigator.mediaDevices.getUserMedia = async () => {
          const {canvas} = QRWeb.symbol('data:text/html,%3Ch1%3EVideo%3C%2Fh1%3E','M');
          const stream = canvas.captureStream(10);
          window.testStream = stream;
          const repaint = setInterval(() => {
            if (!stream.active) return clearInterval(repaint);
            canvas.getContext('2d').fillRect(0,0,1,1);
          },100);
          return stream;
        };
      });
      await standalone.click('#scan');
      await standalone.frameLocator('iframe').getByText('Video').waitFor();
      assert.equal(await standalone.evaluate(() => window.testStream.active), false);
      await standalone.getByText('back', {exact:true}).click();
    }
    if (engine === chromium) await (await context.newCDPSession(page)).send('Network.clearBrowserCache');
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    server.close();
    server.closeAllConnections();
    if (engine === chromium) await context.setOffline(true);
    const reader = await context.newPage();
    reader.setDefaultTimeout(6000);
    await standalone.goto('/qrweb/scan/');
    await standalone.getByText('offline ready', {exact:true}).waitFor();
    await standalone.locator('#photo').setInputFiles({name:'link.png',mimeType:'image/png',
      buffer:await readFile(exports.png)});
    await standalone.frameLocator('iframe').getByText('你好 · 🌎 <Hello> & ☀').waitFor();
    await standalone.getByText('back', {exact:true}).click();
    await standalone.locator('#scan').waitFor();
    // Replay the public link's exact fragment on this disposable offline origin.
    await reader.goto(baseURL + '/qrweb/' + new URL(link).hash);
    await reader.frameLocator('#result').getByText('你好 · 🌎 <Hello> & ☀').waitFor();
    await reader.getByText(/offline ready in this browser/).waitFor();
    // Scan a saved QR from another origin with the network gone.
    const scanner = await context.newPage();
    scanner.setDefaultTimeout(6000);
    await scanner.goto('/qrweb/' + (engine === chromium ? '' : '#reader'));
    await scanner.getByText(/offline ready in this browser/).waitFor();
    await scanner.locator('#photo').setInputFiles({name:'link.png',mimeType:'image/png',
      buffer:await readFile(exports.png)});
    await scanner.frameLocator('#result').getByText('你好 · 🌎 <Hello> & ☀').waitFor();
    assert.equal(await scanner.inputValue('#paste'), link);
    await page.reload();
    await page.click('[data-view=studio]');
    await test();
    assert.ok(await evictScanner());
    await page.click('[data-view=reader]');
    await page.click('#offlineHelp summary');
    await $('recheck').click();
    await $('readerOffline').getByText(/Couldn’t verify/).waitFor();
    await page.goto(pathToFileURL('dist/funweb/qrweb/qrweb.html').href);
    await test();
    await checkPalette();
    await $('format').selectOption('link');
    await test();
    assert.match(await $('payload').inputValue(), /^https:\/\/qr\.funweb\.dev\/#q1\.h\./);
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'PASS QR round trips, exports, limits, scripts, offline link, reload and portable file');
  } finally {
    if (server.listening) server.close();
    await browser.close();
  }
}
