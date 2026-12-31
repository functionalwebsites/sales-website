// Shared sales shell. The document stays mounted during every view change.
(() => {
  const $ = selector => document.querySelector(selector);
  const body = document.body;
  const main = $('main');
  const path = location.pathname.replace(/(?:\/index\.html|\/)?$/, '/');
  const home = path === '/';
  const article = main.querySelector('[data-blog-article]');
  const readingContent = article || main.querySelector('.blog-cards');
  const header = $('#header-placeholder');
  const footer = $('#footer-placeholder');
  const quote = ['get a quote', '/get-a-quote/'];
  const services = ['explore services', '/services/'];
  const phone = ['call now', 'tel:+17149883466'];
  const pricing = ['see pricing', '/pricing/'];
  const email = ['email me', 'mailto:cooper@functionalwebsites.com'];
  const license = '<a href="https://aca-prod.accela.com/COHB/Cap/CapDetail.aspx?Module=Licenses&amp;TabName=Licenses&amp;capID1=26LIC&amp;capID2=00000&amp;capID3=16112&amp;agencyCode=COHB&amp;IsToShowInspection=">Huntington Beach license A326075</a>';
  const notes = ['all notes', '/blog/'];
  const destinations = [
    ['home', '/'], ['quote', quote[1]], ['services', services[1]],
    ['pricing', pricing[1]], ['hosting', '/hosting/'], ['notes', notes[1]], ['pay', '/pay/']
  ];
  const link = ([label, href]) =>
    `<a href="${href}"${path === href ? ' aria-current="page"' : ''}>${label}</a>`;
  main.id ||= 'main';
  main.tabIndex = -1;

  header.innerHTML = `
    <a class="skip" href="#${main.id}">Skip to content</a>
    <header class="mast">
      <div class="utility">
        <a href="/huntington-beach-web-design/">huntington beach, ca</a>
        <div class="commands">
          <button data-open="menu">menu</button>
          <button data-open="search">search</button>
          <button data-close aria-label="Close view" hidden>×</button>
        </div>
        <button data-phone-contact aria-label="7149883466, call or text">7149883466</button>
      </div>
      <a class="wordmark" href="/" aria-label="Functional Websites home">functional <span>(websites)</span></a>
    </header>`;
  footer.innerHTML = `
    <footer class="site-footer" id="newsletter">
      <div class="signup">
        <div>
          <h2 id="newsletter-heading">stay in the loop.</h2>
          <p>Website tips, new tools, and Functional Websites updates.</p>
        </div>
        <form class="newsletter-form" data-newsletter-form action="/api/newsletter" method="post" aria-labelledby="newsletter-heading">
          <label for="newsletter-email">Email address</label>
          <div class="newsletter-fields">
            <input id="newsletter-email" name="email" type="email" autocomplete="email" maxlength="254" required aria-describedby="newsletter-note">
            <button type="submit">sign me up</button>
          </div>
          <input type="hidden" name="source" value="${home ? 'homepage' : 'footer'}">
          <div class="newsletter-trap" aria-hidden="true"><label>Leave this empty<input name="company" type="text" tabindex="-1" autocomplete="off"></label></div>
          <p class="newsletter-note" id="newsletter-note">By signing up, you agree to receive emails from Functional Websites. <a href="mailto:cooper@functionalwebsites.com?subject=Unsubscribe">Unsubscribe by email</a> anytime.</p>
          <p class="newsletter-status" role="status" aria-atomic="true"></p>
        </form>
      </div>
      <div class="footer-info">
        <details>
          <summary>site directory</summary>
          <nav aria-label="Site directory">
            <a href="/services/">custom sites</a>
            <a href="/static-websites/">static websites</a>
            <a href="/services/#website-cloning">move your website</a>
            <a href="/hosting/">hosting</a>
            <a href="/pricing/">pricing</a>
            <a href="/get-a-quote/">get a quote</a>
            <a href="/blog/">notes</a>
            <a href="/pricing/#faq">FAQ</a>
            <a href="/qr/">QR code generator</a>
            <a href="https://funweb.dev/">builder</a>
            <a href="https://funweb.dev/docs/getting-started/">getting started</a>
            <a href="https://funweb.dev/tools/contact-form/">contact form builder</a>
            <a href="https://funweb.dev/docs/">docs</a>
          </nav>
        </details>
        <div class="footer-contact">
          <button data-phone-contact aria-label="714-988-3466, call or text">714-988-3466</button>
          <a href="mailto:cooper@functionalwebsites.com">email</a>
          <a href="/pay/">pay</a>
        </div>
      </div>
      <div class="footer-info small">
        <div>© ${new Date().getFullYear()} Functional Websites<br>${license}</div>
        <div><a href="/huntington-beach-web-design/">Huntington Beach, CA</a> · <time></time> · <span data-hours></span><br>Mon–Fri, 9 AM–5 PM Pacific</div>
      </div>
    </footer>
    <div class="dock">
      ${article ? '<nav class="reading-pager" aria-label="Adjacent notes"></nav>' : ''}
      ${readingContent ? `<nav class="reading-nav" aria-label="Notes navigation">
        <a href="/">home</a>${article ? link(notes) : ''}
      </nav>` : ''}
      <nav aria-label="Next steps" class="actions"></nav>
      <div class="color-tools"></div>
      <button class="palette" data-open="colors" aria-label="Change text and background colors"></button>
    </div>`;
  const panel = document.createElement('main');
  panel.id = 'view';
  panel.tabIndex = -1;
  panel.hidden = true;
  main.after(panel);
  panel.innerHTML = `
    <section id="menu" aria-label="Menu" hidden>
      <h1 class="sr-only">Menu</h1>
      <nav aria-label="Main" class="directory">${destinations.map(link).join('')}<button data-open="search">search</button></nav>
      <nav aria-label="More" class="resources">
        <a href="/#about">about Cooper</a>
        ${link(['$300 website move', '/services/300-website-clone/'])}
        ${link(['static websites', '/static-websites/'])}
        <a href="/pricing/#faq">FAQ</a>
        ${link(['QR generator', '/qr/'])}
        <a href="https://funweb.dev/">Funweb builder</a>
        <a href="https://funweb.dev/docs/">docs</a>
        <a href="https://funweb.dev/tools/contact-form/">contact form builder</a>
        <a href="#newsletter">newsletter</a>
        <a href="mailto:cooper@functionalwebsites.com">email</a>
        <button data-read hidden>read page aloud</button>
      </nav>
      <p class="small">© Functional Websites · ${license}</p>
    </section>
    <section id="contact" aria-label="Call or text" hidden>
      <h1 aria-live="polite"></h1>
      <p class="number">714-988-3466</p>
      <p>Monday–Friday, 9 AM–5 PM Pacific<br>Local time <time></time></p>
      <p><a href="tel:+17149883466">Call</a> or <a href="sms:+17149883466">text</a> and I’ll get back to you as soon as I can.</p>
    </section>
    <section id="colors" aria-label="Theme colors" hidden>
      <h1 class="sr-only">Theme colors</h1>
    </section>
    <section id="search" aria-label="Site search" hidden>
      <h1 class="sr-only">Site search</h1>
      <form role="search">
        <label for="query">search</label>
        <input id="query" type="search" enterkeyhint="search" autocomplete="off">
        <button type="submit">go</button>
      </form>
      <div class="search-tools">
        <button data-voice hidden aria-describedby="voice-note">voice search</button>
        <button data-local hidden>ask local AI</button>
      </div>
      <p id="voice-note" class="small" hidden>Your browser may send audio to its speech service.</p>
      <p role="status"></p>
      <nav aria-label="Search results"></nav>
    </section>`;

  // On detail pages, highlight the parent only if the menu has no direct link.
  if (!$('#menu [aria-current]')) {
    const parent = [...panel.querySelectorAll('.directory a')].find(a =>
      a.pathname !== '/' && path.startsWith(a.pathname));
    parent?.setAttribute('aria-current', 'location');
  }

  const actions = $('.actions');
  const hasContents = article?.querySelector('h2[id], h3[id]');
  const focusToggle = document.createElement('button');
  focusToggle.type = 'button';
  focusToggle.className = 'focus-toggle';
  function updateFocusToggle() {
    const enabled = body.classList.contains('reading');
    focusToggle.setAttribute('aria-pressed', String(enabled));
    focusToggle.textContent = enabled ? 'exit focus mode' : 'focus mode';
  }
  // Explicit links to controls outside the reading column still need to work.
  function revealLinkedSection() {
    if (readingContent && ['#contents', '#newsletter'].includes(location.hash)) {
      body.classList.remove('reading');
      updateFocusToggle();
    }
  }
  if (readingContent) {
    revealLinkedSection();
    updateFocusToggle();
    addEventListener('hashchange', revealLinkedSection);
  }
  const palette = $('.palette');
  const picker = window.FWColors.createPicker(palette, $('#colors'), $('.color-tools'));
  const paletteLabel = palette.getAttribute('aria-label');
  const close = $('[data-close]');
  const skip = $('.skip');
  const sections = Array.from(panel.children);
  const dock = $('.dock');
  const mast = $('.mast');
  const contactTime = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', weekday: 'short', hour: 'numeric', minute: '2-digit', hourCycle: 'h23'
  });
  let view = '';
  let origin, savedY, lastActions = '';

  function updateClock() {
    const now = new Date();
    const { weekday, hour, minute } = Object.fromEntries(contactTime.formatToParts(now).map(p => [p.type, p.value]));
    const open = !['Sat', 'Sun'].includes(weekday) && +hour >= 9 && +hour < 17;
    $('.site-footer time').textContent = `${hour}:${minute}`;
    $('.site-footer time').dateTime = now.toISOString();
    $('[data-hours]').textContent = open ? 'open' : 'closed';
    if (view !== 'contact') return;
    const title = $('#contact h1');
    const label = open ? 'We’re open.' : 'We’re closed.';
    if (title.textContent !== label) title.textContent = label;
    $('#contact time').textContent = `${weekday} ${hour}:${minute}`;
    $('#contact time').dateTime = now.toISOString();
  }
  updateClock();
  setInterval(updateClock, 30000);

  // Sections can reuse common links or a destination from their own HTML.
  const topLink = ['back to top', '#' + main.id];
  const actionLinks = new Map(Object.entries({
    quote, services, pricing, email, phone, notes,
    text: ['text me', 'sms:+17149883466'],
    hosting: ['hosting options', '/hosting/'],
    static: ['why static?', '/static-websites/'],
    faq: ['questions', '#faq'],
  }));
  for (const anchor of main.querySelectorAll('a[data-action]')) {
    actionLinks.set(anchor.dataset.action, [anchor.dataset.label, anchor.getAttribute('href')]);
  }
  const steps = Array.from(main.querySelectorAll('[data-actions]'), element => ({
    element,
    links: element.dataset.actions.split(/\s+/).filter(Boolean).map(key => actionLinks.get(key)),
  }));
  const hasSteps = steps.length > 0 && steps.every(step => step.links.every(Boolean));
  if (hasSteps) main.classList.add('section-actions');
  const siteFooter = $('.site-footer');

  function sectionLinks(y, line, offset) {
    if (y <= 0 || steps[0].element.getBoundingClientRect().top + offset >= mast.offsetHeight) return steps[0].links;
    const current = steps.findLast(step => step.element.getBoundingClientRect().top + offset <= line);
    return (current || steps[0]).links;
  }

  function contextLinks(y) {
    if (view === 'menu') return [email, phone];
    if (view === 'search') return [services, pricing];
    if (view === 'contact') return [email, home ? quote : ['home', '/']];
    if (!view && !body.classList.contains('reading')) {
      const line = mast.offsetHeight + (innerHeight - mast.offsetHeight) * .4;
      const offset = scrollY - y;
      const bounds = siteFooter.getBoundingClientRect();
      // The homepage has its own contact links. Other pages keep their last
      // section's controls until the footer takes over the reading area.
      const footerActive = home
        ? bounds.top + offset < dock.getBoundingClientRect().top
        : bounds.top + offset <= mast.offsetHeight + 16 || bounds.bottom + offset <= innerHeight - dock.offsetHeight + 2;
      if (y > 0 && footerActive) return [topLink];
      if (hasSteps) return sectionLinks(y, line, offset);
    }
    if (path === '/get-a-quote/') return [pricing, phone];
    if (path === '/pay/') return [email, phone];
    if (readingContent && !article) return [quote, ['services', services[1]]];
    if (path === '/qr/') return [['QR tips', '/blog/qr-codes/'], notes];
    if (article) return hasContents ? [notes, ['contents', '#contents']] : [notes];
    return [quote, phone];
  }

  function layout(y = scrollY) {
    // Keep the destination stable while someone tabs through the links.
    if (!view && actions.querySelector('a:focus-visible')) return;
    const links = contextLinks(y);
    const key = JSON.stringify([view, links]);
    if (key !== lastActions) {
      actions.replaceChildren(...links.map(([label, href]) => {
        const anchor = document.createElement('a');
        anchor.textContent = label;
        anchor.href = href;
        return anchor;
      }));
      actions.setAttribute('aria-label', hasSteps && !view ? 'Section actions' : 'Next steps');
      if (readingContent && !view && links[0] !== topLink) actions.append(focusToggle);
      lastActions = key;
    }
  }
  // Reveal complete, selectable text once it clears the fixed navigation.
  // The text keeps its full width and accessible name throughout.
  const drawing = '.ascii-art > :is(pre, span)';
  const details = new Set(main.querySelectorAll(`[data-type-in], ${drawing}`));
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const contactLinks = main.querySelector('.home-contact-actions');
  const motionButton = main.querySelector('.contact-motion');
  if (contactLinks) {
    details.add(contactLinks);
    motionButton.addEventListener('click', () => {
      const paused = contactLinks.classList.toggle('paused');
      motionButton.title = paused ? 'Resume icon animation' : 'Pause icon animation';
      motionButton.setAttribute('aria-label', motionButton.title);
    });
  }

  function typeDetail(target, delay = 0) {
    const length = target.textContent.trim().length;
    if (!length) return 0;
    const duration = Math.min(650, length * 74);
    target.style.setProperty('--letters', length);
    target.style.setProperty('--duration', duration + 'ms');
    target.style.setProperty('--delay', delay + 'ms');
    target.classList.add('type-detail');
    const finish = () => target.classList.remove('type-detail');
    target.addEventListener('animationend', finish, {once: true});
    target.addEventListener('animationcancel', finish, {once: true});
    return duration;
  }

  function typeDrawing(target) {
    // Keep the original drawing intact. Each pair of keyframes exposes the
    // completed rows plus one more line, advancing in monospace character cells.
    const lines = target.textContent.split('\n');
    const frames = [];
    lines.forEach((line, row) => {
      const top = 100 * row / lines.length + '%';
      const bottom = 100 * (row + 1) / lines.length + '%';
      const clip = x => `polygon(0 0, 100% 0, 100% ${top}, ${x} ${top}, ${x} ${bottom}, 0 ${bottom})`;
      const columns = Math.max(1, line.trimEnd().length);
      frames.push(
        { offset: row / lines.length, clipPath: clip('0ch'), easing: `steps(${columns})` },
        { offset: (row + 1) / lines.length, clipPath: clip(columns + 'ch') }
      );
    });
    target.animate(frames, Math.min(1450, lines.length * 75));
  }

  let reveal, revealMargin;
  function observeDetails() {
    if (!details.size || !('IntersectionObserver' in window)) return;
    const rootMargin = `-${mast.offsetHeight}px 0px -${dock.offsetHeight}px`;
    if (rootMargin === revealMargin) return;
    revealMargin = rootMargin;
    reveal?.disconnect();
    reveal = new IntersectionObserver((entries, observer) => {
      for (const {target, isIntersecting} of entries) {
        if (!isIntersecting || !details.delete(target)) continue;
        observer.unobserve(target);
        target.classList.remove('drawing-pending');
        if (target === contactLinks) {
          target.classList.add('ready');
          motionButton.hidden = false;
          if (!motion.matches || target.matches(':focus-within')) continue;
          let delay = 0;
          for (const label of target.querySelectorAll('a span')) {
            delay += typeDetail(label, delay) + 60;
          }
          continue;
        }
        if (!motion.matches) continue;
        if (target.matches(drawing)) typeDrawing(target);
        else typeDetail(target);
      }
    }, {rootMargin});
    for (const detail of details) {
      if (detail.matches(drawing)) detail.classList.add('drawing-pending');
      reveal.observe(detail);
    }
  }
  function measure() {
    body.style.setProperty('--mast', mast.offsetHeight + 'px');
    body.style.setProperty('--dock', dock.offsetHeight + 'px');
    document.documentElement.style.scrollPadding = `${mast.offsetHeight + 12}px 0 ${dock.offsetHeight + 12}px`;
    observeDetails();
  }
  function setFocusMode(enabled) {
    // Keep the same line in view when the fixed header disappears.
    const oldTop = readingContent.getBoundingClientRect().top;
    const preservePosition = scrollY > 0;
    body.classList.toggle('reading', enabled);
    updateFocusToggle();
    measure();
    if (preservePosition) scrollBy(0, readingContent.getBoundingClientRect().top - oldTop);
    focusToggle.focus({ preventScroll: true });
  }
  focusToggle.addEventListener('click', () => setFocusMode(!body.classList.contains('reading')));

  // Changing the reserved space can resize main, and changing the links can
  // resize the dock. Finish the current resize pass before writing either.
  const observer = new ResizeObserver(() => requestAnimationFrame(() => {
    measure();
    layout();
  }));
  observer.observe(dock);
  observer.observe(mast);
  observer.observe(main);
  observer.observe(siteFooter);
  addEventListener('resize', () => layout());
  actions.addEventListener('focusout', () => requestAnimationFrame(() => layout()));
  addEventListener('scroll', () => layout(), { passive: true });

  function switchView(next, trigger) {
    if (view === 'contact' && next === 'contact') return;
    if (view === next) next = '';
    if (next) body.classList.add('intro-played');
    if (!view) { savedY = scrollY; origin = trigger; }
    if (view === 'search') window.FWSearch?.stop();
    const start = next === 'colors' ? picker.capture() : null;
    view = next;
    body.dataset.view = view;
    main.hidden = !!view;
    siteFooter.hidden = !!view;
    panel.hidden = !view;
    for (const section of sections) section.hidden = section.id !== view;
    skip.href = '#' + (view ? panel.id : main.id);
    close.hidden = !view || view === 'colors';
    palette.setAttribute('aria-label', view === 'colors' ? 'Close color picker' : paletteLabel);
    close.setAttribute('aria-label', view === 'contact' ? 'Close call details' : 'Close view');
    for (const el of triggers) el.setAttribute('aria-expanded', el.getAttribute('aria-controls') === view);
    const y = view ? 0 : savedY;
    layout(y);
    measure();
    scrollTo(0, y);
    if (!view) {
      origin?.focus({ preventScroll: true });
      return;
    }
    if (view === 'contact') updateClock();
    if (view === 'search') window.FWSearch?.open();
    if (start) picker.expand(start);
    const target = { search: '#query', menu: '.directory a', contact: '[data-close]', colors: '#colors [aria-pressed=true]' }[view];
    panel.setAttribute('aria-label', $('#' + view).getAttribute('aria-label'));
    $(target).focus({ preventScroll: true });
  }

  document.addEventListener('click', event => {
    const el = event.target.closest('a, button');
    if (!el) return;
    if (el.matches('[data-open], [data-phone-contact]')) {
      event.preventDefault();
      switchView(el.dataset.open || 'contact', el);
    } else if (el === close) switchView('');
    else if (view && el.hash && el.origin === location.origin && el.pathname === location.pathname && el !== skip) {
      switchView('');
    }
  });
  addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (body.classList.contains('reading')) setFocusMode(false);
    else if (view && view !== 'contact') switchView('');
  });

  addEventListener('pageshow', () => layout());
  addEventListener('pagehide', () => { if (view === 'search') window.FWSearch?.stop(); });
  layout();
  measure();
  for (const number of main.querySelectorAll('a[href="tel:+17149883466"]')) {
    if (number.textContent.includes('714')) number.dataset.phoneContact = '';
  }
  const triggers = document.querySelectorAll('[data-open], [data-phone-contact]');
  for (const el of triggers) {
    el.setAttribute('aria-expanded', 'false');
    el.setAttribute('aria-controls', el.dataset.open || 'contact');
  }

  const readButton = $('[data-read]');
  if ('speechSynthesis' in window) {
    const speech = window.speechSynthesis;
    readButton.hidden = false;
    const stop = document.createElement('button');
    stop.dataset.stop = '';
    stop.textContent = 'stop reading';
    stop.hidden = true;
    $('.commands').prepend(stop);
    const cancel = () => { stop.hidden = true; speech.cancel(); };
    stop.onclick = cancel;
    addEventListener('pagehide', cancel);
    readButton.onclick = () => {
      switchView('');
      cancel();
      let text = main.innerText;
      for (const art of main.querySelectorAll('.ascii-art[aria-hidden], pre[role="img"][aria-label]')) {
        text = text.replace(art.innerText, () => art.getAttribute('aria-label') || '');
      }
      const chunks = text.match(/[\s\S]{1,180}(?:\s|$)|\S+/g) || [];
      stop.hidden = false;
      stop.focus({ preventScroll: true });
      function speak() {
        if (!chunks.length || stop.hidden) { stop.hidden = true; return; }
        const line = new SpeechSynthesisUtterance(chunks.shift());
        line.lang = 'en-US';
        line.onend = speak;
        line.onerror = () => { stop.hidden = true; };
        speech.speak(line);
      }
      speak();
    };
  }
  for (const file of ['search', 'newsletter']) {
    const script = document.createElement('script');
    script.src = `/components/${file}.js`;
    document.head.append(script);
  }
})();
