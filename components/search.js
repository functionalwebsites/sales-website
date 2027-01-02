// A small local directory keeps typed searches private and works on static hosts.
(() => {
  const pages = [
    ['Get a quote', '/get-a-quote/', 'estimate request project calculator cost budget'],
    ['Check my renewal', '/services/300-website-clone/#renewal', 'calculator hosting bill savings cost compare monthly yearly break even payback'],
    ['What does a $1,500 site include?', '/pricing/#new-site', 'new website design pages timeline revisions handoff'],
    ['Pricing', '/pricing/', 'prices how much cost rates budget new website 1500 pricing plans'],
    ['Website services', '/services/', 'design development new build move custom work'],
    ['Hosting options', '/hosting/', 'free cloudflare pages domain setup custodian monthly fees'],
    ['Notes', '/blog/', 'blog articles guides branding projects'],
    ['Pay online', '/pay/', 'stripe payment card invoice deposit balance zelle'],
    ['Call or text', '/#contact-title', 'contact phone email 7149883466'],
    ['Same site. Bigger bill?', '/#static', 'website ownership renting builder copy files portable hosting costs price increase annual renewal bill stuck'],
    ['About Cooper', '/#about', 'contact freelance designer owner developer'],
    ['Home', '/', 'functional websites own your website small business'],
    ['Email newsletter', '/#newsletter', 'subscribe tips updates signup'],
    ['Move your website for $300', '/services/300-website-clone/', 'clone cloning copy as is migration relocate transfer switch hosts reduce hosting cost price renewal annual bill cancel subscription'],
    ['Hosting setup and custodian service', '/hosting/#setup', 'cost price annual 60'],
    ['Pricing FAQ', '/pricing/#faq', 'frequently asked questions'],
    ['Project flow', '/services/#project-flow', 'process design steps planning launch review'],
    ['Compare hosting costs', '/hosting/#compare', 'cloudflare pages static website builder plan bill renewal email'],
    ['Static websites', '/static-websites/', 'advantages comparison speed features guide'],
    ['Huntington Beach web design', '/huntington-beach-web-design/', 'orange county california ca local surf city'],
    ['Web design for contractors', '/services/web-design-for-contractors/', 'trade construction'],
    ['Web design for therapists', '/services/web-design-for-therapists/', 'practice therapy counseling'],
    ['Web design for consultants', '/services/web-design-for-consultants/', 'consulting'],
    ['Templates for freelancers', '/services/website-templates-for-freelancers/', 'portfolio'],
    ['WordPress to static rebuilds', '/services/wordpress-to-static-rebuilds/', 'migrate migration redesign'],
    ['Fast websites for local businesses', '/services/fast-websites-for-local-businesses/', 'speed small business'],
    [document.body.classList.contains('home') ? 'Website move case study' : 'The RV Krew’s $300 website move', '/blog/the-rv-krew/', 'rvkrew thervkrew case study wordpress hosting savings static rentals wheelbase booking huntington beach'],
    ['You can vibe code your website', '/blog/you-can-vibe-code-your-website/', 'vibe coding ai chatgpt web design dryer taste'],
    ['Four circles and a pair of parentheses', '/blog/fw2027/', 'branding brand rebrand design colors themes fw2027'],
    ['A QR code you can keep', '/blog/qr-codes/', 'side projects printing links'],
    ['Rice v. Jack’s Surfboards', '/blog/rice-v-jacks-surfboards-accessibility-lawsuit/', 'accessibility lawsuit ada widgets'],
    ['WordPress security tips', '/blog/wordpress-security-tips-small-business/', 'security passwords backups plugins'],
    ['How to prevent spam on a website', '/blog/prevent-spam-on-website-forms/', 'forms contact captcha turnstile'],
    ['What is a static website?', '/blog/what-is-a-static-website/', 'basics html'],
    ['Dynamic vs static websites', '/blog/dynamic-vs-static-websites/', 'comparison'],
    ['Free QR code generator', '/qr/', 'create download png svg tool'],
    ['Funweb builder', 'https://funweb.dev/', 'diy build yourself'],
    ['Contact form builder', 'https://funweb.dev/tools/contact-form/', 'tools mailto'],
    ['Funweb docs', 'https://funweb.dev/docs/', 'documentation guide tutorial']
  ];
  const search = document.querySelector('#search');
  const input = search.querySelector('input');
  const results = search.querySelector('nav');
  const status = search.querySelector('[role=status]');
  const voice = search.querySelector('[data-voice]');
  const local = search.querySelector('[data-local]');
  let recognition, pending;
  const normalize = value => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function show(matches) {
    results.replaceChildren(...matches.map(([name, href]) => {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = name;
      return link;
    }));
    status.textContent = !matches.length ? 'No matches. Try “hosting”, “quote” or “design”.'
      : input.value.trim() ? `${matches.length} result${matches.length === 1 ? '' : 's'}` : 'Popular pages';
  }
  function find() {
    pending?.abort();
    const query = normalize(input.value);
    if (!query) return show(pages.slice(0, 6));
    const words = query.split(' ').filter(w => !['a','the','my','for','i','is','can','to','do','you'].includes(w));
    const hits = pages.map(page => {
      const title = normalize(page[0]);
      const entry = title + ' ' + page[2];
      const score = words.reduce((n, word) => n + (title.includes(word) ? 3 : entry.includes(word) ? 1 : 0), 0);
      return { page, score: score + (title.includes(query) ? 10 : 0) };
    }).filter(hit => hit.score).sort((a, b) => b.score - a.score);
    show(hits.map(hit => hit.page));
  }
  input.addEventListener('input', find);
  search.querySelector('form').onsubmit = e => {
    e.preventDefault();
    find();
    results.querySelector('a')?.focus();
  };

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Recognition) {
    voice.hidden = false;
    search.querySelector('#voice-note').hidden = false;
    voice.onclick = () => {
      if (recognition) return recognition.abort();
      const session = new Recognition();
      recognition = session;
      session.lang = 'en-US';
      session.onstart = () => { voice.textContent = 'stop listening'; status.textContent = 'Listening…'; };
      session.onresult = event => {
        input.value = event.results[0][0].transcript;
        find();
      };
      session.onerror = () => { status.textContent = 'Voice search stopped. You can type your search.'; };
      session.onend = () => { recognition = null; voice.textContent = 'voice search'; };
      try { session.start(); } catch { session.onerror(); session.onend(); }
    };
  }
  // Offer semantic matching only if the browser already has a local model.
  // Only existing directory links can be returned, never generated URLs.
  const model = window.LanguageModel;
  async function checkModel() {
    try { local.hidden = !model || await model.availability() !== 'available'; } catch { local.hidden = true; }
  }
  local.onclick = async () => {
    if (!input.value.trim()) return input.focus();
    pending?.abort();
    pending = new AbortController();
    const { signal } = pending;
    let session;
    try {
      status.textContent = 'Searching on this device…';
      session = await model.create({ signal });
      const directory = pages.map(([name, , terms], i) => `${i} ${name} ${terms}`).join('\n');
      const answer = await session.prompt(`Select up to three matching pages. Return only comma-separated page numbers.\n${directory}\nSearch: ${input.value.slice(0, 300)}`, { signal });
      if (signal.aborted) return;
      const matches = [...new Set(answer.match(/\d+/g))].map(i => pages[i]).filter(Boolean).slice(0, 3);
      if (matches.length) show(matches);
      else find();
    } catch {
      if (!signal.aborted) find();
    } finally { session?.destroy(); }
  };
  window.FWSearch = {
    open() { find(); checkModel(); },
    stop() { recognition?.abort(); pending?.abort(); }
  };
  if (!search.hidden) window.FWSearch.open();
})();
