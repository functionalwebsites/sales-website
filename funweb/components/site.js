// The packager supplies the header, footer and versioned styles for the product.
(() => {
  const { header, footer, version } = PRODUCT_SHELL;
  const host = document.querySelector('#header-placeholder');
  const page = document.body.dataset.funwebPage;
  const dashboard = page === 'build';
  const main = document.querySelector('main');
  const root = host.attachShadow({mode: 'open'});
  host.toggleAttribute('data-dashboard', dashboard);
  root.innerHTML = `<link rel="stylesheet" href="/styles/appearance.css?v=${version}">
    <link rel="stylesheet" href="/styles/funweb.css?v=${version}">
    <link rel="stylesheet" href="/styles/navigation.css?v=${version}">${header}`;
  const mast = root.querySelector('.mast');
  const nav = root.querySelector('nav');
  const menu = root.querySelector('.menu-toggle');
  const mobile = matchMedia('(max-width: 768px)');
  if (dashboard) {
    // Keep the desktop controls (and their current sign-in state) in the light DOM.
    const account = document.createElement('button');
    account.type = 'button';
    const control = () => document.getElementById(isProUnlocked() ? 'btn-settings' : 'btn-unlock-pro');
    account.onclick = () => {
      toggle(false);
      menu.focus();
      control().click();
    };
    function positionAccount() {
      if (mobile.matches) nav.append(account);
      else account.remove();
    }
    positionAccount();
    mobile.addEventListener('change', positionAccount);
    menu.addEventListener('click', () => { account.textContent = control().textContent; });
  }
  const inTools = page === 'qr' || page.startsWith('tools');
  const current = page === 'download' ? '/download/' : inTools ? '/tools/' : page.startsWith('docs') ? '/docs/' :
    page.endsWith('pricing') ? '/pricing/' : page === 'home' ? '/' : '';
  for (const link of nav.querySelectorAll('a')) {
    if (link.pathname === current) link.setAttribute('aria-current', 'page');
  }
  function toggle(open) {
    nav.inert = mobile.matches && !open;
    nav.dataset.open = String(open);
    menu.setAttribute('aria-expanded', String(open));
    menu.textContent = open ? 'close' : 'menu';
    if (open) nav.querySelector('a').focus({ preventScroll: true });
  }
  toggle(false);
  mobile.addEventListener('change', () => toggle(false));
  menu.addEventListener('click', () => toggle(nav.inert));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.dataset.open === 'true') {
      toggle(false);
      menu.focus();
    }
  });
  for (const type of ['pointerdown','focusin']) {
    document.addEventListener(type, event => {
      if (nav.dataset.open === 'true' && !event.composedPath().includes(nav) &&
          !event.composedPath().includes(menu)) toggle(false);
    });
  }

  // Keep the review server self-contained across the two product origins.
  const preview = ['localhost','127.0.0.1'].includes(location.hostname);
  function localize(container) {
    if (!preview) return;
    for (const link of container.querySelectorAll('a[href]')) {
      if (link.hostname === 'funweb.dev') link.href = link.pathname + link.search + link.hash;
      else if (link.hostname === 'qr.funweb.dev') link.href = '/qrweb/' + link.search + link.hash;
      else if (link.hostname === 'build.funweb.dev') link.href = (link.pathname === '/' ? '/build/' : link.pathname) + link.search + link.hash;
    }
  }
  localize(root);
  let parent = mast;
  if (!dashboard) {
    const end = document.querySelector('#footer-placeholder');
    end.innerHTML = footer + '<div class="dock"><nav class="actions" aria-label="Next steps"></nav></div>';
    parent = end.querySelector('.dock');
    localize(document);
    const build = ['open builder', 'https://build.funweb.dev/'];
    const destinations = {
      build, guide: ['getting started','/docs/getting-started/'], pricing: ['see pricing','https://funweb.dev/pricing/'],
      docs: ['all docs','/docs/'], tools: ['all tools','/tools/'], qr: ['make a QR code','/qr/'],
      form: ['build a form','/tools/contact-form/'], faq: ['questions','#faq'],
      deploy: ['hosting guide','/docs/export-selfhost/'], home: ['home', '/']
    };
    const defaults = {
      download:'build pricing', docs:'guide build', tools:'qr form', pricing:'build faq', 'build/pricing':'build faq',
      'tools/contact-form':'tools build', qr:'tools build', 'docs/getting-started':'docs build', 'docs/components':'docs build',
      'docs/export-selfhost':'docs build'
    };
    const actions = parent.querySelector('.actions');
    const sections = Array.from(main.querySelectorAll('[data-actions]'));
    const fallback = defaults[page] || (page.startsWith('docs/') ? 'docs deploy' : 'home build');
    let active;
    function update() {
      if (actions.matches(':focus-within')) return;
      const line = mast.offsetHeight + (innerHeight - mast.offsetHeight) * .4;
      const section = sections.findLast(el => el.getBoundingClientRect().top <= line);
      const keys = section?.dataset.actions || fallback;
      if (keys === active) return;
      active = keys;
      actions.replaceChildren(...keys.split(' ').map(key => {
        const a = document.createElement('a');
        [a.textContent, a.href] = destinations[key];
        return a;
      }));
      localize(actions);
    }
    const measure = () => {
      document.body.style.setProperty('--mast', mast.offsetHeight + 'px');
      document.body.style.setProperty('--dock', parent.offsetHeight + 'px');
      document.documentElement.style.scrollPadding = (mast.offsetHeight + 12) + 'px 0 ' + (parent.offsetHeight + 12) + 'px';
      update();
    };
    // Resizing the dock can also change main's height. Write the new spacing
    // after the current resize pass, as on the sales site.
    const observer = new ResizeObserver(() => requestAnimationFrame(measure));
    for (const el of [mast, parent, main]) observer.observe(el);
    addEventListener('scroll', update, {passive:true});
    actions.addEventListener('focusout', () => requestAnimationFrame(update));
    measure();
  } else {
    mast.setAttribute('role', 'group');
    mast.querySelector('.open-builder').remove();
  }
  FWColors.mountPicker(parent, root, host);
})();
