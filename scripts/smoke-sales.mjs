// Serve dist/sales locally on port 8793. All form submissions are intercepted.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  const baseURL = 'http://127.0.0.1:8793';
  const page = await browser.newPage({ baseURL, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url());
  });
  page.setDefaultTimeout(5000);
  const requests = new Map();
  await page.route('**/*', route => {
    const request = route.request();
    const { pathname, origin } = new URL(request.url());
    if (origin !== baseURL) return route.abort();
    if (request.method() === 'GET') return route.continue();
    requests.set(pathname, request.postDataJSON());
    return route.fulfill({ json: { ok: true, checkoutUrl: baseURL + '/pay/?success=true' } });
  });

  // Cross closing time with the contact view open, then check weekend and opening hours.
  const phone = await browser.newPage({ baseURL, reducedMotion: 'reduce', timezoneId: 'UTC' });
  await phone.clock.install({ time: new Date('2026-07-10T16:59:45-07:00') });
  await phone.goto('/');
  await phone.click('.utility [data-phone-contact]');
  const call = phone.locator('#contact a[href="tel:+17149883466"]');
  const text = phone.locator('#contact a[href="sms:+17149883466"]');
  assert.ok(await call.isVisible() && await text.isVisible());
  await call.focus();
  await phone.clock.fastForward(30000);
  assert.equal(await call.count(), 0);
  assert.match(await phone.innerText('#contact'), /Text preferred/);
  assert.ok(await text.evaluate(link => document.activeElement === link));
  await phone.click('[data-close]');
  await phone.clock.setFixedTime(new Date('2026-07-11T12:00:00-07:00'));
  await phone.click('.footer-contact [data-phone-contact]');
  assert.equal(await call.count(), 0);
  assert.ok(await text.isVisible());
  await phone.click('[data-close]');
  await phone.clock.setFixedTime(new Date('2026-07-13T09:00:00-07:00'));
  await phone.click('.utility [data-phone-contact]');
  assert.ok(await call.isVisible() && await text.isVisible());
  assert.doesNotMatch(await phone.innerText('#contact'), /Text preferred/);
  await phone.close();

  await page.goto('/blog/');
  const notePaths = await page.locator('.blog-card').evaluateAll(cards => cards.map(card => card.pathname));
  assert.ok(notePaths.length > 1);
  const xml = await readFile('sitemap.xml', 'utf8');
  const pages = Array.from(xml.matchAll(/<loc>https:\/\/functionalwebsites\.com(.*?)<\/loc>/g), match => match[1]);
  for (const route of pages) {
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('main:visible').count(), 1, route);
    assert.equal(await page.locator('.wordmark').count(), 1, route);
    const numberedHeadings = await page.locator('main :is(h2, h3, .section-label, .section-heading p, .blog-toc a)')
      .evaluateAll(nodes => nodes.map(el => el.textContent.trim()).filter(text => /^\d+\s*[./]\s+/.test(text)));
    assert.deepEqual(numberedHeadings, [], route + ' should have unnumbered headings');
    assert.ok(await page.locator('.process-grid > li').evaluateAll(items =>
      items.every(item => getComputedStyle(item).listStyleType === 'none')),
      route + ' should have no visible process markers');
    assert.equal(await page.locator('[data-pixel]:not(:has(> svg.pixel))').count(), 0, route + ' has an unknown drawing');
    assert.ok(await page.locator('svg.pixel').evaluateAll(icons => icons.length && icons.every(icon =>
      icon.getAttribute('aria-hidden') === 'true' && icon.getAttribute('focusable') === 'false' &&
      icon.getAttribute('fill') === 'currentColor' && icon.parentElement.textContent.trim()
    )), route + ' icons should be decorative, with text labels');
    if (await page.locator('main [data-actions]').count()) {
      assert.ok(await page.isVisible('main.section-actions'), route + ' has unresolved section links');
    }
    const drawings = page.locator('.ascii-art');
    const artCount = await drawings.count();
    if (artCount) {
      assert.ok(await drawings.evaluateAll(items => items.every(item => {
          const art = item.firstElementChild;
          if (getComputedStyle(art).clipPath !== 'none' || art.getAnimations().length) return false;
        const columns = Math.max(...item.firstElementChild.textContent.split('\n').map(row => row.length));
        return columns === Number(item.style.getPropertyValue('--columns')) &&
          (item.getAttribute('aria-hidden') === 'true' ||
           item.querySelector('pre[role="img"][aria-label] > [aria-hidden="true"]'));
        })), route + ' should show complete, labeled drawings with reduced motion');
    }
    if (route.startsWith('/blog/')) {
      assert.ok(await page.isVisible('.focus-toggle[aria-pressed=true]'), route);
      assert.ok(await page.isHidden('.mast') && await page.isHidden('.site-footer'), route);
      assert.ok(await page.isVisible('.reading-nav a[href="/"]'), route);
      if (route !== '/blog/') {
        const i = notePaths.indexOf(route);
        assert.ok(i >= 0 && await page.isVisible('.reading-nav a[href="/blog/"]'), route);
        const pager = page.locator('.reading-pager a');
        await pager.first().waitFor();
        const expected = [['prev', notePaths[i - 1]], ['next', notePaths[i + 1]]].filter(([, href]) => href);
        assert.deepEqual(await pager.evaluateAll(links => links.map(a => [a.rel, a.pathname])), expected, route);
      }
    }
    for (const width of [320, 390, 1366]) {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 768 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route + ' overflows at ' + width);
      if (artCount) assert.ok(await drawings.evaluateAll(items => items.every(item =>
        item.firstElementChild.scrollWidth <= item.clientWidth + 1
      )), route + ' drawing overflows at ' + width);
    }
  }

  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const wordmark = page.locator('.wordmark');
    const logoAtTop = await wordmark.boundingBox();
    const heading = await page.locator('#home-heading').boundingBox();
    assert.ok(Math.abs(heading.y + heading.height / 2 - page.viewportSize().height / 2) < 1);
    assert.ok(await wordmark.evaluate(el => el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))));
    assert.equal(await page.locator('#home-heading').evaluate(el => el.getAnimations({ subtree: true }).length), 0);
    assert.equal(await page.locator('.site-footer [data-newsletter-form]').count(), 1);
    assert.ok(await page.locator('.site-footer').evaluate(footer => {
      const button = getComputedStyle(footer.querySelector('button[type=submit]'));
      const field = getComputedStyle(footer.querySelector('input[type=email]'));
      return button.color === getComputedStyle(footer).backgroundColor &&
        button.backgroundColor === getComputedStyle(footer).color &&
        field.borderWidth === '1px' && field.borderRadius === '3px';
    }));
    const linkSize = () => page.locator('.actions a').first().evaluate(el => getComputedStyle(el).fontSize);
    const landingSize = await linkSize();
    assert.equal(landingSize, await page.locator('.utility a').evaluate(el => getComputedStyle(el).fontSize));
    assert.equal(await wordmark.evaluate(el => getComputedStyle(el).fontSize), landingSize);
    assert.equal(await wordmark.evaluate(el => getComputedStyle(el).fontWeight), '700');
    const mask = await page.locator('.palette').evaluate(el => getComputedStyle(el, '::before').maskImage);
    assert.ok(mask.includes(await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute('href')));
    const palette = page.locator('.palette');
    const original = await palette.boundingBox();
    for (const dot of await palette.locator('span').all()) {
      const { x, y, width: size } = await dot.boundingBox();
      const clickHere = () => page.mouse.click(x + size / 2, y + size / 2);
      await clickHere();
      assert.equal(await palette.getAttribute('aria-label'), 'Close color picker');
      assert.deepEqual(await palette.boundingBox(), original);
      assert.equal(await page.isVisible('[data-close]'), false);
      if (width === 390) {
        const tools = await page.locator('.color-tools').boundingBox();
        assert.ok(tools.y + tools.height <= original.y);
      }
      await clickHere();
      assert.equal(await page.isVisible('#colors'), false);
    }
    await page.locator('.palette').press('Enter');
    await page.click('[data-color="green"]');
    await page.click('[data-part="background"]');
    await page.click('[data-color="black"]');
    assert.equal(await page.textContent('#colors [role=status]'), 'green on black');
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('.palette').evaluate(el => el === document.activeElement));
    await page.reload();
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).color), 'rgb(0, 255, 0)');
    const [paper, ink, dockBg, footerBg, footerInk] = await page.evaluate(() => [
      getComputedStyle(document.documentElement).backgroundColor,
      getComputedStyle(document.body).color,
      getComputedStyle(document.querySelector('.dock')).backgroundColor,
      getComputedStyle(document.querySelector('.site-footer')).backgroundColor,
      getComputedStyle(document.querySelector('.site-footer')).color,
    ]);
    assert.deepEqual([dockBg, footerBg, footerInk], [paper, ink, paper]);
    assert.equal(await page.locator('.actions .pixel').first().evaluate(el => getComputedStyle(el).fill), ink);
    assert.equal(await page.locator('#newsletter-heading .pixel').evaluate(el => getComputedStyle(el).fill), paper);
    await page.click('.palette');
    await page.click('[data-reset]');
    await page.click('[data-part="text"]');
    await page.click('[data-color="green"]');
    assert.match(await page.textContent('#colors [role=status]'), /adjusted for contrast/);
    await page.click('[data-reset]');
    await page.getByRole('button', { name: 'Close color picker' }).click();
    const checkSection = async (section, paths) => {
      await page.locator(section).evaluate(el => el.scrollIntoView());
      await page.waitForFunction(expected => {
        const links = Array.from(document.querySelectorAll('.actions a'), a => a.getAttribute('href'));
        return links.length === expected.length && links.every((href, i) => href === expected[i]);
      }, paths);
    };
    const tel = 'tel:+17149883466';
    const mail = 'mailto:cooper@functionalwebsites.com';
    assert.ok(await page.isVisible('.home-intro + #static'), 'explain ownership directly after the homepage headline');
    assert.equal(await page.locator('.home-intro a').count(), 0);
    assert.equal(await page.locator('#static').getAttribute('tabindex'), null);
    await checkSection('#static', ['/services/300-website-clone/', '/services/300-website-clone/#renewal']);
    assert.equal(await page.textContent('#static [data-type-in]'), '$0/month');
    assert.ok(await page.isVisible('#static a[href="/blog/the-rv-krew/"]'));
    await checkSection('#work', ['/services/300-website-clone/', '/pricing/#new-site']);
    assert.equal(await page.locator('#work .type-detail').count(), 0);
    await checkSection('#about', [mail, tel]);
    const art = await page.locator('#about .ascii-art').boundingBox();
    const bio = await page.locator('.home-bio').boundingBox();
    if (width >= 960) {
      assert.ok(art.x + art.width < bio.x && bio.y < art.y, 'bio should sit beside the heading and drawing');
    } else {
      assert.ok(art.y + art.height <= bio.y, 'the drawing should stack above the bio');
    }
    assert.ok(await page.evaluate(() => {
      const available = innerHeight - parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)
        - document.querySelector('.dock').offsetHeight;
      return [...document.querySelectorAll('#work,#about,#static,#get-in-touch')].every(s => s.offsetHeight <= available);
    }), 'homepage sections fit the reading area at ' + width);
    const actions = page.locator('.actions a');
    const rows = await actions.evaluateAll(links => links.map(a => a.offsetTop));
    assert.equal(rows[0], rows[1], 'short links should share a row');
    await page.locator('.palette').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.locator(':focus').getAttribute('href'), mail);
    await page.locator('#static').evaluate(el => el.scrollIntoView());
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('href'), tel);
    await page.keyboard.press('Tab');
    await checkSection('#static', ['/services/300-website-clone/', '/services/300-website-clone/#renewal']);
    await checkSection('#get-in-touch', []);
    const renewal = page.locator('#get-in-touch nav a');
    assert.deepEqual((await renewal.allTextContents()).map(s => s.trim()), ['get a quote', 'text', 'call']);
    assert.equal(await renewal.locator('svg[aria-hidden=true]').count(), 3);
    assert.ok(await renewal.first().evaluate(el => {
      const style = getComputedStyle(el);
      return style.backgroundColor === getComputedStyle(document.body).color &&
        style.color === getComputedStyle(document.documentElement).backgroundColor;
    }));
    assert.deepEqual(await renewal.evaluateAll(links => links.map(a => a.getAttribute('href'))),
      ['/get-a-quote/?service=simple-clone', 'sms:+17149883466', tel]);
    assert.ok(await renewal.evaluateAll(links => links.every((link, i) => {
      const r = link.getBoundingClientRect();
      return r.width <= innerWidth && r.height >= 40 && (!i || r.top >= links[i-1].getBoundingClientRect().bottom - 1);
    })));
    assert.equal(await page.locator('.home-contact-actions').evaluate(el => getComputedStyle(el).transform), 'none');
    const dockTop = (await page.locator('.dock').boundingBox()).y;
    for (const pixels of [-2, 2, -2]) {
      await page.evaluate(async visible => {
        const footer = document.querySelector('.site-footer').getBoundingClientRect();
        const dock = document.querySelector('.dock').getBoundingClientRect();
        scrollBy(0, footer.top - dock.top + visible);
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, pixels);
      assert.equal((await page.locator('.dock').boundingBox()).y, dockTop);
      assert.deepEqual(await actions.allTextContents(), pixels > 0 ? ['back to top'] : []);
    }
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await actions.first().waitFor();
    assert.deepEqual(await actions.allTextContents(), ['back to top']);
    await actions.first().press('Enter');
    await page.waitForFunction(() => scrollY === 0 && document.activeElement === document.querySelector('main'));
    await page.waitForSelector('.actions [href="/get-a-quote/"]');
    await checkSection('#about', [mail, tel]);
    assert.equal(await linkSize(), landingSize);
    assert.deepEqual(await wordmark.boundingBox(), logoAtTop);
    const y = await page.evaluate(() => scrollY);
    await page.click('.utility [data-phone-contact]');
    assert.equal(await page.locator('main:visible').getAttribute('id'), 'view');
    assert.equal(await page.locator('#contact a[href^="sms:"]').count(), 1);
    await page.mouse.wheel(0, 150);
    await page.click('#contact .number');
    await page.keyboard.press('Escape');
    assert.ok(await page.isVisible('#contact'));
    await page.click('.utility [data-phone-contact]');
    assert.ok(await page.isVisible('#contact'));
    await page.click('[data-close]');
    await page.waitForSelector('#contact', { state: 'hidden' });
    assert.equal(await page.evaluate(() => scrollY), y);
    await page.click('[data-open="menu"]');
    assert.ok(await page.locator('.directory').evaluate(nav =>
      nav.scrollWidth <= nav.clientWidth + 1 &&
      [...nav.children].every(el => el.querySelector('svg.pixel') && el.textContent.trim())
    ), 'menu icons should fit next to their labels');
    const current = page.locator('#menu [aria-current]');
    assert.equal(await current.getAttribute('href'), '/');
    assert.ok(await current.evaluate(link => {
      const style = getComputedStyle(link);
      return style.backgroundColor === getComputedStyle(document.body).color &&
        style.color === getComputedStyle(document.documentElement).backgroundColor &&
        getComputedStyle(link, '::before').content === 'none';
    }), 'current menu item inverts the theme without a prefix');
    await page.click('.directory [data-open="search"]');
    await page.fill('#query', 'website ownership');
    await page.click('#search a[href="/#static"]');
    await page.waitForURL('**/#static');
    await page.waitForSelector('.actions a[href="/services/300-website-clone/"]');
    await page.click('[data-open="menu"]');
    await page.click('.directory [data-open="search"]');
    await page.fill('#query', 'branding');
    await page.click('#search a[href="/blog/fw2027/"]');
    await page.waitForURL('**/blog/fw2027/');
    assert.ok(await page.isHidden('.mast'));
    await page.goto(notePaths[0]);
    await page.locator('.reading-pager [rel=next]').press('Enter');
    await page.waitForURL('**' + notePaths[1]);
    await page.locator('.reading-pager [rel=prev]').press('Enter');
    await page.waitForURL('**' + notePaths[0]);
    await page.click('.reading-nav a[href="/blog/"]');
    await page.waitForURL('**/blog/');
    await page.click('.reading-nav a[href="/"]');
    await page.waitForURL(baseURL + '/');
    await page.goto('/blog/fw2027/');
    await page.click('.focus-toggle');
    assert.ok(await page.isHidden('.reading-nav') && await page.isHidden('.reading-pager'));
    await page.click('.actions [href="#contents"]');
    assert.ok(await page.locator('#contents a').count() > 0);
    await page.click('.actions a[href="/blog/"]');
    await page.waitForURL('**/blog/');
    assert.ok(await page.isVisible('.blog-cards') && await page.isHidden('.mast'));
    await page.keyboard.press('Escape');
    assert.ok(await page.isVisible('.mast'));
    await page.click('.focus-toggle');
    assert.ok(await page.isHidden('.mast'));
    await page.click('.blog-card[href="/blog/prevent-spam-on-website-forms/"]');
    await page.waitForURL('**/blog/prevent-spam-on-website-forms/');
    assert.ok(await page.isHidden('#contents') && await page.isHidden('.mast'));
    await page.click('.focus-toggle');
    await page.evaluate(() => document.fonts.ready);
    const toc = page.locator('#contents');
    const article = page.locator('[data-blog-article]');
    const content = await article.boundingBox();
    if (width >= 960) assert.ok((await toc.boundingBox()).x > content.x + content.width);
    await page.evaluate(() => scrollTo(0, 1600));
    const top = (await article.boundingBox()).y;
    await page.click('.focus-toggle');
    assert.ok(await page.isHidden('.mast') && await page.isHidden('.actions a') && await page.isHidden('.site-footer'));
    assert.ok(Math.abs((await article.boundingBox()).y - top) < 2);
    await page.keyboard.press('Escape');
    assert.ok(await page.isVisible('.mast') && await page.isVisible('.actions a'));
    assert.ok(Math.abs((await article.boundingBox()).y - top) < 2);
  }

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.waitForFunction(() => document.querySelector('#home-heading span').getAnimations().length);
  await page.waitForFunction(() => !document.querySelector('#home-heading').getAnimations({ subtree: true }).length);
  assert.equal(await page.textContent('#home-heading'), 'own your website.');
  await page.locator('#static').evaluate(el => el.scrollIntoView({block:'center'}));
  await page.waitForFunction(() => document.querySelector('#static pre').getAnimations().length &&
    document.querySelector('#static [data-type-in]').getAnimations().length);
  const work = page.locator('#work');
  const priceBoxes = () => work.locator('[data-type-in]').evaluateAll(nodes =>
    nodes.map(n => [n.textContent, n.offsetWidth, n.offsetHeight]));
  const prices = await priceBoxes();
  assert.deepEqual(prices.map(([price]) => price), ['$300', '$1,500*']);
  await page.evaluate(() => {
    window.typed = [];
    document.querySelector('#work').addEventListener('animationstart', e => {
      if (e.animationName === 'type-line') window.typed.push(e.target.textContent);
    });
  });
  await work.evaluate(el => el.scrollIntoView({block:'center'}));
  await page.waitForFunction(() => window.typed.length === 2);
  assert.deepEqual(await priceBoxes(), prices);
  await page.waitForFunction(() => !document.querySelector('#work .type-detail'));
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForFunction(() => document.querySelector('#work').getBoundingClientRect().top >= innerHeight - 1);
  await work.evaluate(el => el.scrollIntoView({block:'center'}));
  await page.waitForFunction(() => document.querySelector('.actions a[href="/services/300-website-clone/"]'));
  assert.deepEqual(await page.evaluate(() => window.typed.sort()), ['$1,500*', '$300']);
  assert.deepEqual(await priceBoxes(), prices);
  const drawing = page.locator('#about .ascii-art pre');
  const drawingLayout = () => drawing.evaluate(el => [el.textContent, el.offsetWidth, el.offsetHeight]);
  const initial = await drawingLayout();
  await drawing.evaluate(el => el.scrollIntoView({block:'center'}));
  await page.waitForFunction(() => document.querySelector('#about pre').getAnimations().length);
  const clip = await drawing.evaluate(el => {
    const animation = el.getAnimations()[0];
    animation.pause();
    animation.currentTime = animation.effect.getTiming().duration * .48;
    return getComputedStyle(el).clipPath;
  });
  assert.match(clip, /^polygon/);
  assert.deepEqual(await drawingLayout(), initial);
  await drawing.evaluate(el => el.getAnimations()[0].finish());
  assert.equal(await drawing.evaluate(el => getComputedStyle(el).clipPath), 'none');
  const contactLinks = page.locator('.home-contact-actions');
  await contactLinks.evaluate(el => {
    window.contactLabels = [];
    el.addEventListener('animationstart', event => {
      if (event.animationName === 'type-line') window.contactLabels.push(event.target.textContent);
    });
  });
  await contactLinks.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - innerHeight / 2));
  const sizes = () => contactLinks.locator('a').evaluateAll(links => links.map(a => {
    const { width, height } = a.getBoundingClientRect();
    return [width, height];
  }));
  const initialSizes = await sizes();
  await page.evaluate(() => scrollBy(0, document.querySelector('.site-footer').getBoundingClientRect().top -
    document.querySelector('.dock').getBoundingClientRect().top + 2));
  await page.waitForFunction(() => document.querySelector('.site-footer').getBoundingClientRect().top <=
    document.querySelector('.dock').getBoundingClientRect().top);
  assert.deepEqual(await sizes(), initialSizes);
  await page.waitForFunction(() => window.contactLabels.length === 3);
  assert.deepEqual(await page.evaluate(() => window.contactLabels), ['get a quote', 'text', 'call']);
  const hops = () => contactLinks.locator('svg').evaluateAll(icons => icons.flatMap(icon =>
    icon.getAnimations().filter(a => a.animationName === 'pixel-hop').map(a => {
      const {delay, duration, iterations} = a.effect.getTiming();
      return [delay, duration, iterations === Infinity];
    })));
  assert.deepEqual(await hops(), [[1500, 3000, true], [2500, 3000, true], [3500, 3000, true]]);
  await page.getByRole('button', {name:'Pause icon animation'}).press('Enter');
  assert.deepEqual(await hops(), []);
  await page.getByRole('button', {name:'Resume icon animation'}).press('Space');
  assert.equal((await hops()).length, 3);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.ok(await page.locator('.contact-motion').isHidden());
  await contactLinks.locator('a').last().hover();
  assert.equal(await contactLinks.evaluate(el => el.getAnimations({subtree: true}).length), 0);
  await page.goto('/services/');
  await page.click('.actions a[href="#web-design-services"]');
  await page.waitForSelector('.actions a[href="#project-flow"]');
  await page.locator('.service-card summary').first().press('Enter');
  assert.ok(await page.locator('.service-features').first().isVisible());
  await page.click('.utility [data-open=search]');
  for (const term of ['clone', 'relocate', 'move my website']) {
    await page.fill('#query', term);
    await page.getByRole('link', { name: 'Move your website for $300' }).waitFor();
  }
  await page.getByRole('link', { name: 'Move your website for $300' }).click();
  await page.click('.actions a[href="#renewal"]');
  await page.waitForURL('**/300-website-clone/#renewal');
  const comparison = page.locator('[data-calculator] output');
  assert.match(await comparison.textContent(), /Example at .*420 saved.*15 months/);
  assert.equal(await page.inputValue('#bill'), '');
  await page.fill('#bill', '200');
  await page.selectOption('#period', 'yearly');
  assert.match(await comparison.textContent(), /300 saved.*18 months/);
  await page.click('[data-calculator] summary');
  await page.fill('#ongoing', '50');
  await page.fill('#extra', '150');
  assert.match(await comparison.textContent(), /Even after three years/);
  await page.fill('#ongoing', '250');
  assert.match(await comparison.textContent(), /600 extra.*stay put/);
  await page.click('[data-reset-costs]');
  assert.equal(await page.inputValue('#bill'), '');
  assert.equal(await page.inputValue('#extra'), '0');
  assert.equal(await page.inputValue('#ongoing'), '0');
  await page.fill('#bill', '20');
  await page.locator('#bill').press('Enter');
  assert.ok(!requests.has('/api/quote'));
  await page.fill('#existing-url', 'example.com');
  await page.fill('#email', 'test@example.com');
  await page.fill('#notes', 'Preserve this draft');
  await page.click('.utility [data-phone-contact]');
  await page.click('[data-close]');
  assert.equal(await page.inputValue('#notes'), 'Preserve this draft');
  await page.click('#quote-form [type=submit]');
  await page.getByText('Sent. Check your email', {exact: false}).waitFor();
  assert.deepEqual(requests.get('/api/quote'), {
    email: 'test@example.com', phone: '', notes: 'Preserve this draft', company: '',
    existingUrl: 'https://example.com/', service: 'simple-clone',
    renewal: { bill: '20', period: 'monthly', ongoing: '0', extra: '0' },
  });

  await page.goto('/get-a-quote/?service=simple-clone');
  assert.equal(await page.inputValue('#service'), 'simple-clone');
  assert.ok(await page.isHidden('#project') && await comparison.isVisible());
  assert.ok(await page.locator('#bill').evaluate(el => el.validity.valueMissing));
  await page.fill('#bill', '12.50');
  await page.selectOption('#service', 'new-static-site');
  assert.ok(await page.isVisible('#project') && await comparison.isHidden());
  assert.equal(await page.textContent('#quote-price'), '$1,500–$3,750');
  await page.selectOption('#pages', '10');
  assert.equal(await page.textContent('#quote-price'), '$6,000–$12,000');
  await page.fill('#email', 'test@example.com');
  await page.click('#quote-form [type=submit]');
  await page.getByText('Sent. Check your email', {exact: false}).waitFor();
  assert.equal(requests.get('/api/quote').service, 'new-static-site');
  assert.ok(!('renewal' in requests.get('/api/quote')));
  await page.selectOption('#service', 'simple-clone');
  assert.equal(await page.inputValue('#bill'), '12.50');
  await page.goto('/get-a-quote/?service=simple-clone&easyToEdit=yes');
  assert.equal(await page.inputValue('#service'), 'cleanup');
  assert.ok(await page.isVisible('#project') && await comparison.isHidden());

  await page.goto('/services/web-design-for-contractors/#demo');
  await page.selectOption('#town', 'other');
  assert.ok(await page.isDisabled('#repair'));
  await page.selectOption('#town', 'Costa Mesa');
  await page.selectOption('#repair', { index: 1 });
  await page.click('#estimate-demo [type=submit]');
  assert.match(await page.textContent('#estimate-demo output'), /Costa Mesa.*deck boards.*Nothing was sent/);

  await page.goto('/pay/?amount=25&for=Testing');
  await page.click('#pay-form [type=submit]');
  await page.waitForURL('**/pay/?success=true');
  assert.equal(requests.get('/webhook/stripe/create-payment-session').amount, '25');
  assert.ok(await page.isVisible('#pay-success'));

  await page.goto('/');
  await page.fill('#newsletter-email', 'test@example.com');
  await page.click('[data-newsletter-form] [type=submit]');
  await page.waitForSelector('.newsletter-status:not(:empty)');
  assert.equal(requests.get('/api/newsletter').source, 'homepage');
  await page.goto('/blog/#newsletter');
  await page.fill('#newsletter-email', 'test@example.com');
  await page.click('[data-newsletter-form] [type=submit]');
  await page.waitForSelector('.newsletter-status:not(:empty)');
  assert.equal(requests.get('/api/newsletter').source, 'footer');

  await page.goto('/qr/');
  await page.fill('#content', 'example.com');
  await page.waitForSelector('#preview svg');
  for (const type of ['svg', 'png']) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download-' + type)]);
    assert.equal(download.suggestedFilename(), 'qr-code.' + type);
  }
  assert.deepEqual(errors, []);
  console.log(`Sales checks passed on ${pages.length} pages. Forms used mock responses.`);
} finally {
  await browser.close();
}
