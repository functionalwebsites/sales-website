// The setup preview and the saved website use the same project factory.
let setupPreviewData = null;
let setupLogoPreview = null;
let setupLogoReadId = 0;
let setupPreviewTimer;
let setupFocusReturn = null;
let setupInertElements = [];
let setupCreating = false;

function setupColorLuminance(hex) {
  const values = String(hex).replace('#', '').match(/.{2}/g);
  if (!/^#[0-9a-f]{6}$/i.test(hex) || !values) return null;
  return values.map(v => parseInt(v, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
}
function setupContrast(first, second) {
  const a = setupColorLuminance(first), b = setupColorLuminance(second);
  return a === null || b === null ? 0 : (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}
function setupReadableText(background) {
  return setupContrast(background, '#ffffff') >= setupContrast(background, '#111111') ? '#ffffff' : '#111111';
}

function readWebsiteSetup() {
  const value = id => document.getElementById(id).value.trim();
  const accent = value('new-project-accent');
  return {
    plain: document.getElementById('website-setup-form').elements?.kind?.value === 'plain',
    name: value('new-project-name') || 'Untitled Site',
    brandName: value('new-project-brand-name'), author: value('new-project-author'),
    description: value('new-project-description'), template: value('new-project-template'),
    brief: getNewProjectSiteBrief(), headline: value('new-project-headline'),
    intro: value('new-project-intro'), typeStyle: value('new-project-type-style'),
    brand: { accent, btnPrimary: accent, accentText: setupReadableText(accent), btnPrimaryText: setupReadableText(accent),
      pageBg: value('new-project-page-bg'), sectionBg: value('new-project-section-bg'), textDark: value('new-project-text-dark') }
  };
}

function buildWebsiteSetupProject(setup, scratch = false) {
  const name = setup.name || 'Untitled Site';
  if (scratch) return createBlankProjectData(name);
  if (setup.plain) {
    const data=createBlankProjectData(name);
    data.projectType='plain';
    data.pages[0].codeHTML=plainDocument(name);
    data.globalCSS=data.globalJS='';
    return data;
  }
  let data = createBlankProjectData(name, { brandName: setup.brandName || name, author: setup.author,
    description: setup.description, brand: setup.brand });
  const previousBrand = _brandContext, previousName = _projectNameContext;
  try {
    _brandContext = data.brand;
    _projectNameContext = data.brandName;
    if (setup.template.startsWith('library:')) {
      const entry = getLibraryData().pageTemplates.find(item => `library:${item.id}` === setup.template);
      if (!entry) throw new Error('That template is no longer available. Choose another starting point.');
      data = applyLibraryProjectTemplate(data, entry, setup.brand);
    } else if (setup.template === 'guided') {
      data = applySiteBriefStarter(data, setup.brief);
    } else {
      data = applyTemplate(data, setup.template);
    }
  } finally { _brandContext = previousBrand; _projectNameContext = previousName; }
  const typeStyles = {
    clean: { fontFamily: 'system-ui, sans-serif', headingFontFamily: 'system-ui, sans-serif' },
    editorial: { fontFamily: 'system-ui, sans-serif', headingFontFamily: 'Georgia, serif' },
    mono: { fontFamily: "'Courier New', monospace", headingFontFamily: "'Courier New', monospace" }
  };
  if (typeStyles[setup.typeStyle]) Object.assign(data.styleSystem, typeStyles[setup.typeStyle]);
  const walk = blocks => (blocks || []).forEach(block => {
    const p = block.props;
    if (!p) return;
    if (block.type === 'nav' && p.navbarId && !data.navbars[p.navbarId]) {
      data.navbars[p.navbarId] = {
        name: 'Main Navigation', brand: data.brandName, logoSrc: data.logo?.src || '',
        logoAlt: data.logo?.alt || data.brandName, logoHeight: '32px', showBrandText: true,
        bgColor: data.brand.navBg, textColor: data.brand.textDark, linkColor: data.brand.textDark,
        align: 'split', mobileLayout: 'hamburger', mobileBreakpoint: 768, pageLinks: 'all', customLinks: []
      };
    }
    if (['hero', 'cta', 'button'].includes(block.type) && /^#[0-9a-f]{6}$/i.test(p.bgColor)) p.textColor = setupReadableText(p.bgColor);
    if (['hero', 'cta', 'form'].includes(block.type) && /^#[0-9a-f]{6}$/i.test(p.btnBg)) {
      const text = p.btnColor === '#fff' ? '#ffffff' : p.btnColor;
      if (setupContrast(p.btnBg, text) < 4.5) {
        p.btnColor = setupReadableText(p.btnBg);
        if (block.brandLinks) delete block.brandLinks.btnColor;
      }
    }
    getBlockChildGroups(block).forEach(walk);
  });
  data.pages.forEach(page => walk(page.blocks));
  const hero = data.pages[0]?.blocks.find(block => block.type === 'hero');
  if (hero) {
    if (setup.headline) hero.props.heading = escapeHtml(setup.headline);
    if (setup.intro) hero.props.subheading = escapeHtml(setup.intro);
  }
  return data;
}

function resetWebsiteSetup() {
  document.getElementById('website-setup-form').reset();
  document.getElementById('setup-learn').checked=LS.get('learning')!==false;
  setupLogoPreview = null;
  setupLogoReadId++;
  document.getElementById('setup-error').hidden = true;
  document.getElementById('setup-logo-status').textContent = '';
  renderNewProjectTemplateOptions();
  document.getElementById('new-project-template').value = 'guided';
  document.getElementById('setup-preview-page').replaceChildren();
}

function onWebsiteSetupOpen() {
  const overlay = document.getElementById('modal-new-project');
  setupFocusReturn = document.activeElement;
  overlay.querySelectorAll('details').forEach(group=>group.open=false);
  overlay.querySelectorAll('.setup-modal,.setup-body,.setup-fields').forEach(el=>el.scrollTop=0);
  setupInertElements = [...document.body.children].filter(el => el !== overlay && !['SCRIPT', 'STYLE', 'LINK'].includes(el.tagName))
    .map(el => ({ el, inert: el.inert }));
  setupInertElements.forEach(({ el }) => { el.inert = true; });
  // Show the starter headline even in short, wide preview panes.
  const stage=document.getElementById('setup-preview-stage');
  const ratio=stage.clientWidth / Math.max(1,stage.clientHeight);
  setupWidth.setWidth(ratio>1.7 ? Math.min(1920,Math.round(ratio*720)) : null);
  updateWebsiteSetupPreview();
  document.getElementById('new-project-name').focus();
}
function onWebsiteSetupClose() {
  clearTimeout(setupPreviewTimer);
  setupLogoReadId++;
  setupInertElements.forEach(({ el, inert }) => { el.inert = inert; });
  setupInertElements = [];
  setupPreviewData = null;
  document.getElementById('setup-preview-frame').removeAttribute('srcdoc');
  if (setupFocusReturn?.isConnected) setupFocusReturn.focus();
}
function queueWebsiteSetupPreview() {
  clearTimeout(setupPreviewTimer);
  setupPreviewTimer = setTimeout(updateWebsiteSetupPreview, 180);
}

function updateWebsiteSetupPreview() {
  if (document.getElementById('modal-new-project').classList.contains('hidden')) return;
  const status = document.getElementById('setup-preview-status');
  try {
    const setup = readWebsiteSetup();
    document.getElementById('setup-fw').hidden = setup.plain;
    const sample = document.getElementById('setup-plain-preview');
    sample.hidden = !setup.plain;
    document.getElementById('setup-kind-note').textContent = setup.plain
      ? 'Start with an empty page. Add your own HTML, CSS and JavaScript.'
      : 'Optional templates, shared colors and type, reusable components and section presets.';
    setupPreviewData = buildWebsiteSetupProject(setup);
    if (setup.plain) {
      // Loading a blank srcdoc while hidden can leave the next preview with no layout.
      sample.querySelector('pre').textContent = setupPreviewData.pages[0].codeHTML;
      document.getElementById('setup-preview-frame').removeAttribute('srcdoc');
      document.getElementById('setup-page-summary').textContent = 'One file · index.html';
      document.getElementById('setup-create-button').textContent = 'Create website';
      status.textContent = '';
      return;
    }
    if (setupLogoPreview) {
      setupPreviewData.images.push({ ...setupLogoPreview });
      applyProjectLogoRef(setupPreviewData, imageRef(setupLogoPreview.id), setupPreviewData.brandName);
    }
    document.getElementById('setup-guided-fields').hidden = setup.template !== 'guided';
    document.getElementById('new-project-template-note').textContent = setup.template === 'guided'
      ? 'Pages based on your site purpose.'
      : setup.template === 'blank' ? 'One empty page with your brand settings.'
      : ({
          landing:'Try a jump link. The opening link takes readers to the route on the same page.',
          portfolio:'Two columns become one on small screens. Try resizing Preview.',
          blog:'Try a different heading font and compare the reading width.',
          docs:'Two linked pages. Follow the guide to see how HTML and CSS work together.'
        })[setup.template] || 'Customize the template, then edit each page in the builder.';
    const hero = setupPreviewData.pages[0]?.blocks.find(block => block.type === 'hero');
    document.getElementById('setup-homepage-fields').disabled = !hero;
    document.getElementById('new-project-headline').placeholder = hero ? 'Use the starter headline' : 'This template has no hero section';
    const recipe = SITE_BRIEF_RECIPES[setup.brief.businessType] || SITE_BRIEF_RECIPES.custom;
    document.getElementById('new-project-primary-cta').placeholder = recipe.cta;
    const count = setupPreviewData.pages.length;
    document.getElementById('setup-page-summary').textContent = `Creates ${count} editable page${count === 1 ? '' : 's'}: ${setupPreviewData.pages.map(page => page.name).join(', ')}.`;
    document.getElementById('setup-create-button').textContent = setup.template === 'blank' ? 'Create empty website' : 'Create website';
    const select = document.getElementById('setup-preview-page');
    const selected = select.value;
    select.replaceChildren(...setupPreviewData.pages.map((page, index) => new Option(page.name, String(index))));
    if ([...select.options].some(option => option.value === selected)) select.value = selected;
    const ratio = Math.min(setupContrast(setup.brand.textDark, setup.brand.pageBg), setupContrast(setup.brand.textDark, setup.brand.sectionBg));
    document.getElementById('setup-contrast-note').textContent = ratio < 4.5
      ? 'Text may be hard to read. Choose a darker text color or a lighter page / section color.'
      : 'Page text contrast passes. Accent text adjusts automatically.';
    status.textContent = '';
    renderSetupPreviewPage();
  } catch (error) {
    setupPreviewData = null;
    document.getElementById('setup-preview-frame').removeAttribute('srcdoc');
    status.textContent = error.message || 'Preview could not load. Choose another template.';
  }
}
function setupPreviewDocument(data, index) {
  const html = compilePageHTML(data, index, true);
  // Isolated, noninteractive preview; imported scripts, frames and remote requests cannot run.
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none';">`;
  return html.replace(/<head>/i, `<head>${policy}`).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}
function renderSetupPreviewPage() {
  if (!setupPreviewData) return;
  const index = Number(document.getElementById('setup-preview-page').value) || 0;
  const page = setupPreviewData.pages[index];
  if (!page) return;
  const empty = !page.blocks.length;
  document.getElementById('setup-preview-empty').hidden = !empty;
  const frame = document.getElementById('setup-preview-frame');
  frame.hidden = empty;
  frame.title = `${page.name} page layout preview`;
  frame.srcdoc = setupPreviewDocument(setupPreviewData, index);
  setupWidth.scan(frame.srcdoc);
}
async function loadSetupLogoPreview() {
  const id = ++setupLogoReadId;
  const file = document.getElementById('new-project-logo').files[0];
  const status = document.getElementById('setup-logo-status');
  setupLogoPreview = null;
  status.textContent = file ? 'Loading logo…' : '';
  if (file) {
    try {
      const dataURL = await readFileAsDataURL(file);
      if (id !== setupLogoReadId) return;
      if (!/^data:image\//.test(dataURL)) throw new Error('Choose an image file.');
      setupLogoPreview = { id: 'setup-logo', name: file.name, type: file.type, dataURL };
      status.textContent = 'Logo ready.';
    } catch (error) { if (id === setupLogoReadId) status.textContent = error.message; }
  }
  if (id === setupLogoReadId) updateWebsiteSetupPreview();
}

function initWebsiteSetup() {
  const form = document.getElementById('website-setup-form');
  form.addEventListener('input',event=>{
    if (!['view','kind'].includes(event.target.name)) queueWebsiteSetupPreview();
  });
  form.addEventListener('change',event=>{
    if (event.target.name==='kind') {
      clearTimeout(setupPreviewTimer);
      updateWebsiteSetupPreview();
    }
  });
  document.getElementById('new-project-logo').addEventListener('change', loadSetupLogoPreview);
  const overlay = document.getElementById('modal-new-project');
  overlay.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeModal('modal-new-project'); return; }
    if (event.key !== 'Tab') return;
    const items = [...overlay.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]')]
      .filter(el => !el.hidden && el.getClientRects().length);
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === overlay.querySelector('.setup-modal'))) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });
}
