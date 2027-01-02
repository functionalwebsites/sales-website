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
        <button data-phone-contact>7149883466</button>
      </div>
      <a class="wordmark" href="/" aria-label="Functional Websites home">functional <span>(websites)</span></a>
    </header>`;
  footer.innerHTML = `
    <footer class="site-footer" id="newsletter">
      <div class="signup">
        <div>
          <h2 id="newsletter-heading" data-pixel="mailbox">stay in the loop.</h2>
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
            <a href="/services/300-website-clone/">move your website</a>
            <a href="/services/300-website-clone/#renewal">check my renewal</a>
            <a href="/hosting/">hosting</a>
            <a href="/pricing/">pricing</a>
            <a href="/get-a-quote/">get a quote</a>
            <a href="/blog/">notes</a>
            <a href="/services/300-website-clone/#renewal">check my renewal</a>
        <a href="/pricing/#faq">FAQ</a>
            <a href="/qr/">QR code generator</a>
            <a href="https://funweb.dev/">builder</a>
            <a href="https://funweb.dev/docs/getting-started/">getting started</a>
            <a href="https://funweb.dev/tools/contact-form/">contact form builder</a>
            <a href="https://funweb.dev/docs/">docs</a>
          </nav>
        </details>
        <div class="footer-contact">
          <button data-phone-contact>714-988-3466</button>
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
      <nav aria-label="Main" class="directory">${destinations.map(link).join('')}<button data-open="search" data-pixel="find">search</button></nav>
      <nav aria-label="More" class="resources">
        <a href="/#about">about Cooper</a>
        ${link(['$300 website move', '/services/300-website-clone/'])}
        ${link(['static websites', '/static-websites/'])}
        <a href="/services/300-website-clone/#renewal">check my renewal</a>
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
    <section id="contact" aria-label="Contact options" hidden>
      <h1 aria-live="polite"></h1>
      <p class="number">714-988-3466</p>
      <p>Monday–Friday, 9 AM–5 PM Pacific<br>Local time <time></time></p>
      <p data-contact-options></p>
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

  // One path per drawing. Keep the original 16px contact sprites from the homepage.
  const sprites = {
    move: 'M0 6H2V2H13V5H17V7H18V8H19V9H20V15H18V17H17V14H13V17H12V15H9V17H8V14H4V17H3V15H2V13H0V12H2V10H0V9H2V7H0ZM4 4V11H11V4ZM4 12V13H17V12H18V11H13V12ZM4 17H5V15H7V17H8V18H4ZM5 7H6V6H8V7H9V8H8V10H6V8H5ZM13 7V10H17V9H16V8H15V7ZM13 17H14V15H16V17H17V18H13Z',
    window: 'M0 2H1V1H19V2H20V17H19V18H15V17H14V16H18V5H2V16H6V7H8V8H9V9H10V10H11V11H12V12H13V13H14V14H11V15H12V16H13V17H14V19H12V18H11V17H10V16H9V15H8V16H6V18H1V17H0ZM2 3V4H4V3ZM5 3V4H7V3Z',
    hosting: 'M0 2H1V1H19V2H20V7H19V8H20V13H19V14H11V15H13V16H20V17H13V18H7V17H0V16H7V15H9V14H1V13H0V8H1V7H0ZM2 3V6H18V3H17V5H15V3ZM2 9V12H15V10H17V12H18V9ZM3 4H9V5H3ZM3 7V8H17V7ZM3 10H9V11H3Z',
    folder: 'M0 2H1V1H8V2H9V3H10V4H19V5H20V7H19V8H20V11H19V14H18V17H17V18H1V17H0ZM2 3V11H3V8H4V7H18V6H9V5H8V4H7V3ZM3 14V16H16V14H17V11H18V9H5V11H4V14Z',
    toolbox: 'M0 6H1V5H6V3H7V2H13V3H14V5H19V6H20V17H19V18H1V17H0ZM2 7V10H3V8H7V10H13V8H17V10H18V7ZM2 12V16H18V12H17V14H13V12H7V14H3V12ZM4 10V12H6V10ZM8 4V5H12V4ZM14 10V12H16V10Z',
    wrench: 'M1 15H2V14H3V13H4V12H5V11H6V10H7V9H8V8H9V7H10V2H11V1H12V0H17V1H16V2H15V3H14V5H15V6H16V5H17V4H18V3H20V8H19V9H18V10H14V9H13V10H12V11H11V12H10V13H9V14H8V15H7V16H6V18H5V16H3V18H5V19H2V18H1Z',
    rocket: 'M2 12H3V11H4V10H5V5H6V3H7V2H8V1H9V0H11V1H12V2H13V3H14V5H15V10H16V11H17V12H18V16H17V15H16V13H15V14H14V15H6V14H5V13H4V15H3V16H2ZM7 5V13H13V5H12V4H8V5ZM7 16H13V17H12V19H11V20H9V19H8V17H7ZM8 7H9V6H11V7H12V8H11V9H9V8H8Z',
    pen: 'M0 18H1V15H2V13H3V12H4V11H5V10H6V9H7V8H8V7H9V6H10V5H11V4H12V3H13V2H14V1H15V0H18V1H19V2H20V4H19V5H18V6H17V7H15V6H14V5H12V6H13V7H14V8H15V9H14V10H13V11H12V12H11V13H10V14H9V15H8V16H7V17H5V18H3V19H0ZM3 14V15H4V16H5V14H6V13H7V12H8V11H9V10H10V9H11V8H9V9H8V10H7V11H6V12H5V13H4V14ZM8 18H20V19H8Z',
    plug: 'M4 5H7V1H9V5H11V1H13V5H16V7H15V10H14V11H13V12H11V17H16V14H18V17H17V18H16V19H11V18H10V17H9V12H7V11H6V10H5V7H4ZM7 7V10H13V7Z',
    find: 'M0 5H1V3H2V2H4V1H11V2H13V3H14V5H15V10H14V12H13V13H15V14H16V15H17V16H18V17H19V19H16V18H15V17H14V16H13V15H12V13H11V14H4V13H2V12H1V10H0ZM2 5V10H3V11H4V12H11V11H12V10H13V5H12V4H11V3H4V4H3V5ZM4 6H5V5H8V6H6V7H5V8H4Z',
    check: 'M2 3H6V2H7V1H13V2H14V3H18V18H2ZM4 5V16H16V5H14V6H6V5ZM6 10H8V11H10V10H11V9H12V8H13V7H15V9H14V10H13V11H12V12H11V13H10V14H8V13H7V12H6ZM7 3V4H13V3H12V2H8V3Z',
    receipt: 'M3 3H5V4H7V3H11V4H13V3H15V4H17V17H15V16H14V15H12V16H11V17H9V16H8V15H6V16H5V17H3ZM5 5V14H15V5ZM6 6H11V7H6ZM6 8H11V9H6ZM6 10H14V11H6ZM9 12H13V13H9ZM12 6H14V7H12ZM12 8H14V9H12Z',
    clock: 'M0 7H1V5H2V4H3V3H4V2H6V1H14V2H16V3H17V4H18V5H19V7H20V13H19V15H18V16H17V17H16V18H14V19H6V18H4V17H3V16H2V15H1V13H0ZM2 7V13H3V14H4V15H5V16H6V17H14V16H15V15H16V14H17V13H18V7H17V6H16V5H15V4H14V3H6V4H5V5H4V6H3V7ZM9 5H11V10H12V11H13V12H14V14H12V13H11V12H10V11H9Z',
    coins: 'M0 9H1V8H3V7H9V2H11V1H17V2H19V17H17V18H13V17H12V16H11V17H9V18H3V17H1V16H0ZM2 9V10H10V9ZM2 12V13H10V12ZM2 15V16H10V15ZM9 7V8H11V7ZM11 3V4H17V3ZM11 6V7H17V6ZM11 8V9H12V8ZM12 9V16H17V15H13V13H17V12H13V10H17V9Z',
    card: 'M0 4H1V3H19V4H20V16H19V17H1V16H0ZM2 5V6H18V5ZM2 9V15H18V9ZM5 10H8V12H5ZM10 13H13V14H10ZM14 13H16V14H14Z',
    mail: 'M0 3H1V2H19V3H20V16H19V17H1V16H0ZM2 6V13H3V12H4V11H5V10H6V9H5V8H4V7H3V6ZM3 4V5H4V6H5V7H6V8H7V9H8V10H12V9H13V8H14V7H15V6H16V5H17V4ZM3 14V15H17V14H16V13H15V12H14V11H12V12H8V11H6V12H5V13H4V14ZM14 9V10H15V11H16V12H17V13H18V6H17V7H16V8H15V9Z',
    mailbox: 'M0 13H1V6H2V5H3V4H10V10H14V4H18V5H19V6H20V15H12V19H9V15H0ZM3 7V13H9V7H8V6H4V7ZM11 1H18V3H13V9H11Z',
    note: 'M2 3H4V2H6V3H9V2H11V3H14V2H16V3H18V18H2ZM3 5V7H17V5H16V6H14V5H11V6H9V5H6V6H4V5ZM4 8V16H16V8ZM5 9H15V10H5ZM5 11H15V12H5ZM5 13H11V14H5Z',
    shop: 'M0 6H1V4H2V2H18V4H19V6H20V9H19V10H18V17H19V18H1V17H2V10H1V9H0ZM3 9V16H11V11H16V16H17V9H16V5H14V9H11V5H9V9H6V5H4V9ZM4 9H6V10H4ZM4 11H10V15H4ZM9 9H11V10H9ZM12 12V14H13V15H12V17H15V12ZM14 9H16V10H14Z',
    tag: 'M0 9H1V8H2V7H3V6H4V5H5V4H6V3H7V2H8V1H9V0H19V10H18V11H17V12H16V13H15V14H14V15H13V16H12V17H11V18H10V19H7V18H6V17H5V16H4V15H3V14H2V13H1V12H0ZM2 10V11H3V12H4V13H5V14H6V15H7V16H10V15H11V14H12V13H13V12H14V11H15V10H16V9H17V2H10V3H9V4H8V5H7V6H6V7H5V8H4V9H3V10ZM13 3H15V5H13Z',
    disk: 'M0 2H1V1H17V2H18V3H19V4H20V18H19V19H1V18H0ZM3 10V17H17V10ZM4 3V7H15V3H14V6H12V3ZM5 11H15V12H5ZM5 13H15V14H5ZM5 15H15V16H5Z',
    bolt: 'M2 9H3V8H4V7H5V6H6V5H7V4H8V3H9V2H10V1H11V0H16V1H15V2H14V3H13V4H12V5H11V6H10V7H17V8H16V9H15V10H14V11H13V12H12V13H11V14H10V15H9V16H8V17H7V18H5V19H3V18H4V16H5V14H6V13H7V11H8V10H2Z',
    shield: 'M1 4H3V3H7V2H9V1H11V2H13V3H17V4H19V10H18V13H17V14H16V15H15V16H14V17H12V18H11V19H9V18H8V17H6V16H5V15H4V14H3V13H2V10H1ZM3 6V10H4V12H5V13H6V14H7V15H8V16H12V15H13V14H14V13H15V12H16V10H17V6H14V5H11V4H9V5H6V6ZM6 10H8V11H10V10H11V9H12V8H13V7H15V9H14V10H13V11H12V12H11V13H10V14H8V13H7V12H6Z',
    sprout: 'M0 5H4V6H6V7H8V11H7V10H6V9H5V8H4V9H5V10H6V11H7V12H4V11H2V10H1V9H0ZM3 17H5V16H8V13H7V12H8V11H9V10H10V3H11V2H13V1H20V5H19V7H18V8H17V9H15V10H12V9H11V11H10V16H13V17H15V18H3ZM12 8V9H13V8ZM13 7V8H14V7ZM14 6V7H15V6ZM15 5V6H16V5ZM16 4V5H17V4Z',
    beach: 'M0 7H2V8H0ZM0 10H4V9H5V6H6V5H4V4H3V3H5V4H6V5H8V4H12V5H14V4H15V3H17V4H16V5H14V6H15V9H16V10H20V11H16V12H14V13H3V12H11V11H0ZM0 14H8V15H15V14H20V15H16V17H14V16H5V15H0ZM0 17H10V18H0ZM9 1H11V3H9ZM18 7H20V8H18Z',
    reeds: 'M0 12H2V9H1V5H2V4H3V5H4V9H3V13H4V12H5V11H7V8H6V3H7V2H8V3H9V8H8V13H7V14H6V16H7V15H8V14H9V13H11V15H10V16H14V15H13V13H12V11H11V9H13V11H14V13H15V7H14V2H15V1H16V2H17V7H16V10H17V9H18V8H20V10H19V11H18V12H17V13H16V16H20V17H13V18H10V19H2V18H7V17H0V16H3V15H2V14H1V13H0Z',
    books: 'M0 3H1V2H5V1H12V2H13V4H2V6H14V7H19V8H20V12H19V13H17V19H2V18H1V17H0V14H1V13H2V12H4V8H1V7H0ZM2 14V17H15V14ZM6 9V11H18V8H16V9Z',
    person: 'M0 4H1V3H19V4H20V16H19V17H1V16H0ZM2 5V15H18V5ZM3 12H4V11H9V12H10V14H3ZM4 7H5V6H8V7H9V9H8V10H5V9H4ZM11 7H16V8H11ZM11 9H16V10H11ZM11 11H14V12H11Z',
    rv: 'M0 3H1V2H16V3H17V4H18V5H19V6H20V15H18V17H17V14H13V17H12V15H8V17H7V14H3V17H2V15H0ZM2 4V8H11V4ZM2 9V13H3V10H4V13H6V10H10V13H11V9ZM3 5H6V7H3ZM3 17H4V15H6V17H7V18H3ZM7 5H10V7H7ZM13 5V7H18V6H17V5H16V4H14V5ZM13 8V11H19V8ZM13 12V13H19V12ZM13 17H14V15H16V17H17V18H13ZM15 9H17V10H15Z',
    dollar: 'M7 0h2v2h3v1h1v1h1v2h-3V5h-1V4H6v1H5v1h1v1h6v1h1v1h1v3h-1v1h-1v1H9v2H7v-2H4v-1H3v-1H2v-2h3v1h1v1h4v-1h1v-1h-1V9H4V8H3V7H2V4h1V3h1V2h3z',
    text: 'M1 1h14v1h1v10h-1v1H7v1H6v1H5v1H2v-3H1v-1H0V2h1zm1 2v8h2v2h1v-1h1v-1h8V3zM3 6h2v2H3zm4 0h2v2H7zm4 0h2v2h-2z',
    phone: 'M2 0h3v1h1v2h1v2H6v1H5v2h1v1h1v1h1v1h2v-1h1V9h2v1h2v1h1v3h-1v1h-1v1h-4v-1H8v-1H6v-1H5v-1H4v-1H3v-1H2V8H1V6H0V2h1V1h1z',
  };

  function addPixel(element, name) {
    if (!Object.hasOwn(sprites, name)) return;
    const size = ['dollar', 'text', 'phone'].includes(name) ? 16 : 20;
    element.insertAdjacentHTML('afterbegin',
      `<svg class="pixel" aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 ${size} ${size}" fill="currentColor" fill-rule="evenodd" shape-rendering="crispEdges"><path d="${sprites[name]}"/></svg>`);
  }

  // Give a destination the same mark in the menu and the changing action row.
  const linkPixels = new Map(Object.entries({
    '/': 'shop', '/get-a-quote/': 'dollar', '/services/': 'toolbox',
    '/pricing/': 'tag', '/hosting/': 'hosting', '/blog/': 'note', '/pay/': 'card',
    '/services/300-website-clone/': 'move', '/blog/the-rv-krew/': 'rv',
    '/static-websites/': 'folder', '/blog/qr-codes/': 'note', '/build/': 'window',
    'https://funweb.dev/': 'window', 'https://docs.functionalwebsites.com/': 'books',
    '#web-design-services': 'window', '#website-cloning': 'move', '#find-your-fit': 'shop',
    '#project-flow': 'check', '#services': 'toolbox', '#setup': 'wrench',
    '#renewal': 'coins', '#review': 'person', '#new-site': 'window',
    '/services/300-website-clone/#renewal': 'coins', '/pricing/#new-site': 'window',
    '#features': 'bolt', '#what-changes': 'check', '#faq': 'find',
    '#hosting-features': 'receipt', '#compare': 'coins', '#comparison': 'check',
    'mailto:': 'mail', 'tel:': 'phone', 'sms:': 'text',
  }));
  function markLink(anchor) {
    const href = anchor.getAttribute('href').split('?')[0];
    addPixel(anchor, linkPixels.get(href) || linkPixels.get(anchor.protocol));
  }

  for (const el of document.querySelectorAll('[data-pixel]')) addPixel(el, el.dataset.pixel);
  for (const a of panel.querySelectorAll('.directory a')) markLink(a);
  if ($('.blog-toc h2')) addPixel($('.blog-toc h2'), 'books');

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
  for (const number of main.querySelectorAll('a[href="tel:+17149883466"]')) {
    if (number.textContent.includes('714')) number.dataset.phoneContact = '';
  }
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
    const title = $('#contact h1');
    const label = open ? 'We’re open.' : 'We’re closed.';
    if (title.textContent !== label) {
      title.textContent = label;
      for (const number of document.querySelectorAll('[data-phone-contact]')) {
        number.setAttribute('aria-label', `${number.textContent.trim()}, ${open ? 'call or text' : 'text preferred'}`);
      }
      const options = $('[data-contact-options]');
      const restoreFocus = options.contains(document.activeElement);
      options.innerHTML = open
        ? '<a href="tel:+17149883466">Call</a> or <a href="sms:+17149883466">text</a> and I’ll get back to you as soon as I can.'
        : '<a href="sms:+17149883466">Text</a> preferred. I’ll get back to you as soon as I can.';
      for (const link of options.querySelectorAll('a')) markLink(link);
      if (restoreFocus) options.querySelector('a[href^="sms:"]').focus({ preventScroll: true });
    }
    if (view !== 'contact') return;
    $('#contact time').textContent = `${weekday} ${hour}:${minute}`;
    $('#contact time').dateTime = now.toISOString();
  }
  updateClock();
  document.addEventListener('visibilitychange', updateClock);
  setInterval(updateClock, 30000);

  // Sections can reuse common links or a destination from their own HTML.
  const topLink = ['back to top', '#' + main.id];
  const actionLinks = new Map(Object.entries({
    quote, services, pricing, email, phone, notes,
    renewal: ['check my renewal', '/services/300-website-clone/#renewal'],
    newSite: ['new site details', '/pricing/#new-site'],
    newQuote: ['new site quote', '/get-a-quote/?service=new-static-site'],
    rvCase: ['RV Krew story', '/blog/the-rv-krew/'],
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
        markLink(anchor);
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
    close.setAttribute('aria-label', view === 'contact' ? 'Close contact options' : 'Close view');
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
