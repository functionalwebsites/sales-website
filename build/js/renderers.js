// Site builder renderers. Loaded by build/index.html in dependency order.
function inlineEditAttrs(block, prop, mode = 'text') {
  if (!block?.id || !prop) return '';
  return ` data-inline-edit="true" data-inline-prop="${escAttr(prop)}" data-inline-mode="${escAttr(mode)}" title="Double-click to edit text"`;
}

function inlineItemEditAttrs(block, list, index, key, mode = 'text') {
  if (!block?.id || !list || !key) return '';
  return ` data-inline-edit="true" data-inline-list="${escAttr(list)}" data-inline-index="${Number(index)}" data-inline-key="${escAttr(key)}" data-inline-mode="${escAttr(mode)}" title="Double-click to edit text"`;
}

function blockResizeHandles(block) {
  const type = block?.type || '';
  const heightTypes = new Set(['hero', 'section', 'columns2', 'columns3', 'spacer', 'image', 'cards', 'features', 'testimonialWall', 'cta', 'form', 'youtubeEmbed']);
  return heightTypes.has(type) ? '<div class="block-resize-handle block-resize-y" data-resize-axis="y" title="Drag to resize height. Hold Shift to snap to nearby edges or 10px steps."></div>' : '';
}

function getColumnRatios(block, count) {
  const fallback = Array.from({ length: count }, () => 1);
  const raw = String(block?.props?.columnTemplate || '').trim();
  if (!raw) return fallback;
  const values = raw.split(/\s+/).map(part => Number.parseFloat(part));
  if (values.length !== count || values.some(value => !Number.isFinite(value) || value <= 0)) return fallback;
  return values;
}

function columnTemplateFromRatios(ratios) {
  return ratios.map(value => `${Math.max(0.5, Number(value) || 1).toFixed(2)}fr`).join(' ');
}

function columnResizeHandles(block, count, editing) {
  if (!editing || count < 2) return '';
  const ratios = getColumnRatios(block, count);
  const total = ratios.reduce((sum, value) => sum + value, 0) || count;
  let running = 0;
  return ratios.slice(0, -1).map((value, index) => {
    running += value;
    const left = (running / total) * 100;
    return `<div class="column-width-handle" data-column-resize-index="${index}" data-column-ratios="${escAttr(ratios.join(','))}" style="left:${left}%;" title="Drag to resize columns. Hold Shift for equal widths, common splits or 10px steps."></div>`;
  }).join('');
}

// Each copy gets a new selector, even when the HTML came from a shared preset.
function renderSectionSource(block, editing, project, children = '') {
  const source = block.props.sectionCode;
  let html = String(source.html);
  for (const [i, id] of (source.ids || []).entries()) {
    if (id) html = html.replaceAll(id, block.id + '-part-' + i);
  }
  if (!project?._imageMap) {
    for (const image of project?.images || []) {
      if (image.dataURL) html = html.replaceAll(imageRef(image.id), () => image.dataURL);
    }
  }
  if (editing) {
    // The visual editor only needs a static rendering. The isolated preview runs scripts.
    const fragment = document.createElement('template');
    fragment.innerHTML = html;
    fragment.content.querySelectorAll('script,iframe,object,embed,base,meta,link').forEach(el => el.remove());
    fragment.content.querySelectorAll('*').forEach(el => {
      for (const attr of [...el.attributes]) {
        if (/^on/i.test(attr.name) || /^javascript:/i.test(attr.value.trim())) el.removeAttribute(attr.name);
      }
    });
    html = fragment.innerHTML;
  }
  // Insert separately rendered child controls only after sanitizing authored HTML.
  const end = html.lastIndexOf('</');
  if (children && end>=0) html = html.slice(0,end)+children+html.slice(end);
  if (block.type==='element' && !editing) return html;
  return `<div data-fw-block="${escAttr(block.id)}" class="fw-block fw-custom">${html}</div>`;
}

function renderBlock(block, editing = false, ctx = null, formatSource = false) {
  const code = block.props.sectionCode;
  let html = code?.html ? renderSectionSource(block, editing, ctx || _projectData)
    : renderEnhancedBlock(block, editing, ctx) ?? _renderBlockInner(block, editing, ctx);
  if (!code?.html && (code?.replaceStyles || code?.replaceScript)) {
    html=generatedComponentParts(html,block,!!code.replaceStyles,!!code.replaceScript).html;
  }
  if (!code?.html && block.props.htmlAttrs) html = applyVisualAttributes(block,html);
  const selector = `[data-fw-block="${escAttr(block.id)}"]`;
  let responsiveCSS = block.type==='element' ? '' : buildBlockResponsiveCSS(block,html.includes('fw-grid'),editing) + buildVisualEffectsCSS(block, editing);
  if (block.type==='nav' && (code?.replaceStyles || code?.html)) {
    responsiveCSS+='\nhtml:has(dialog.nav-panel[open]) { overflow:hidden; }';
  }
  let css = code?.css;
  if ((formatSource || code?.rules || code?.css) && !code?.html && !['element','html'].includes(block.type)) {
    const source = sectionSource(html,editing,block);
    html = source.html;
    css = sectionStyles(source.rules,code,source.rootSelector);
  }
  // Plain HTML has no generated root for scoped styles. Match the canvas
  // wrapper in preview and export only when the author adds scoped CSS.
  if (css && !editing && block.type==='element') {
    html = `<div data-fw-block="${escAttr(block.id)}" class="fw-block fw-custom">${html}</div>`;
  }
  if (css) responsiveCSS += `\n@scope (${selector}) {\n${css.replace(/<\/style/gi, '<\\/style')}\n}`;
  // Page source keeps generated CSS in the head, including nested media rules.
  if (ctx?._sectionStyles && responsiveCSS) {
    ctx._sectionStyles.push(responsiveCSS.trim());
    responsiveCSS = '';
  }
  const outWithResponsiveCSS = responsiveCSS ? `<style>\n${responsiveCSS}\n</style>\n${html}` : html;
  if (editing) {
    return `<div data-block-id="${block.id}" data-block-type="${escAttr(block.type)}" class="block-wrapper" draggable="false" style="position:relative;cursor:pointer;" onclick="event.stopPropagation();window.parent.selectBlock('${block.id}')">${outWithResponsiveCSS}${code?.html ? '' : blockResizeHandles(block)}<div class="block-controls"><button class="block-ctrl-btn" onclick="event.stopPropagation();window.parent.moveBlock('${block.id}',-1)" title="Move up" aria-label="Move up">↑</button><button class="block-ctrl-btn" onclick="event.stopPropagation();window.parent.moveBlock('${block.id}',1)" title="Move down" aria-label="Move down">↓</button><button class="block-ctrl-btn block-ctrl-danger" onclick="event.stopPropagation();window.parent.removeBlock('${block.id}')" title="Delete" aria-label="Delete">✕</button></div></div>`;
  }
  const p = block.props;
  let out = outWithResponsiveCSS;
  if (code?.js) {
    const js = code.js.replace(/<\/script/gi, '<\\/script');
    out += `\n<script>(function(section) {\n${js}\n})(document.currentScript.previousElementSibling);<\/script>`;
  }
  if (p.blockCSS) out = `<style>\n${p.blockCSS}\n</style>\n` + out;
  if (p.blockJS) out += `\n<script>\n${p.blockJS}\n<\/script>`;
  if (ctx?._sectionStyles && /^component-[a-z0-9]+$/.test(block.componentId)) {
    return componentMarkup(block.componentId,out);
  }
  return out;
}

function normalizeFormFields(fields) {
  const fallback = [
    { id: 'name', label: 'Full Name', type: 'text', required: true, placeholder: 'Your name' },
    { id: 'email', label: 'Email Address', type: 'email', required: true, placeholder: 'your@email.com' },
    { id: 'message', label: 'Message', type: 'textarea', required: false, placeholder: 'How can we help?', rows: 5 }
  ];
  let list = fields;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch (e) { list = fallback; }
  }
  if (!Array.isArray(list) || !list.length) list = fallback;
  return list.map((field, index) => {
    const id = String(field.id || field.name || `field_${index + 1}`).trim().replace(/[^a-zA-Z0-9_-]/g, '_') || `field_${index + 1}`;
    const type = ['text', 'email', 'tel', 'number', 'date', 'select', 'textarea'].includes(field.type) ? field.type : 'text';
    const options = Array.isArray(field.options)
      ? field.options
      : String(field.options || '').split('\n').map(item => item.trim()).filter(Boolean);
    return {
      id,
      label: String(field.label || id),
      type,
      required: Boolean(field.required),
      placeholder: String(field.placeholder || ''),
      defaultValue: String(field.defaultValue || ''),
      options,
      rows: Math.max(2, Math.min(12, Number(field.rows || 5)))
    };
  });
}

function normalizeMailtoRecipient(value) {
  const email = String(value || '').trim().replace(/^mailto:/i, '');
  return /^[^\s@?&#<>]+@[^\s@?&#<>]+\.[^\s@?&#<>]+$/.test(email) ? email : '';
}

function renderMailtoFormBlock(block, sel, p, opts) {
  const fields = normalizeFormFields(p.fields);
  const formId = `fw-mailto-${String(block.id || Math.random().toString(36).slice(2)).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const recipient = normalizeMailtoRecipient(p.mailtoEmail || p.action);
  const inputStyle = `width:100%;padding:10px;border:1px solid #ddd;border-radius:6px;font-size:14px;background:#fff;color:#111;box-sizing:border-box;`;
  const labelStyle = `display:block;margin-bottom:4px;font-weight:500;`;
  const fieldsHtml = fields.map(field => {
    const required = field.required ? ' required' : '';
    const common = `id="${escAttr(`${formId}-${field.id}`)}" name="${escAttr(field.id)}"${required}`;
    const label = `<label for="${escAttr(`${formId}-${field.id}`)}" style="${labelStyle}">${escapeHtml(field.label)}${field.required ? '*' : ''}</label>`;
    if (field.type === 'textarea') {
      return `<div>${label}<textarea ${common} placeholder="${escAttr(field.placeholder)}" rows="${field.rows}" style="${inputStyle}resize:vertical;">${escapeHtml(field.defaultValue)}</textarea></div>`;
    }
    if (field.type === 'select') {
      const optsHtml = [`<option value="">${field.placeholder ? escapeHtml(field.placeholder) : '-- Select One --'}</option>`]
        .concat(field.options.map(option => `<option value="${escAttr(option)}"${option === field.defaultValue ? ' selected' : ''}>${escapeHtml(option)}</option>`))
        .join('');
      return `<div>${label}<select ${common} style="${inputStyle}">${optsHtml}</select></div>`;
    }
    return `<div>${label}<input ${common} type="${escAttr(field.type)}" placeholder="${escAttr(field.placeholder)}" value="${escAttr(field.defaultValue)}" style="${inputStyle}"></div>`;
  }).join('\n      ');
  const config = {
    recipient,
    subjectTemplate: p.subjectTemplate || 'New message from {{name}}',
    successTitle: p.successTitle || 'Your email draft is ready',
    successMessage: p.successMessage || 'Your email app should have opened with a pre-filled message.',
    fields
  };
  return `<section ${sel} style="background:${p.bgColor||'#f8f8f8'};padding:${p.padding||opts.siteSectionPadding};">
  <div style="max-width:600px;margin:0 auto;">
    <h2 style="font-family:${opts.siteHeadingFont};text-align:center;margin:0 0 16px;font-size:calc(2em * var(--site-heading-scale, 1));">${escapeHtml(p.title||'Contact Us')}</h2>
    ${p.introText ? `<p style="text-align:center;margin:0 0 28px;color:#555;line-height:1.6;">${escapeHtml(p.introText)}</p>` : ''}
    <form id="${escAttr(formId)}" data-fw-mailto-form style="display:flex;flex-direction:column;gap:${opts.siteContentGap};">
      ${fieldsHtml}
      <p style="margin:0;color:#666;font-size:13px;line-height:1.6;">${recipient ? '<em>Submitting opens your email app with a pre-filled message. Review it, then hit send.</em>' : 'This form is not available yet. Please contact the business directly.'}</p>
      <button type="submit" ${recipient ? '' : 'disabled aria-disabled="true"'} style="background:${p.btnBg||'#b9482e'};color:${p.btnColor||'#fff'};padding:12px;border-radius:${opts.siteButtonRadius};font-weight:600;font-size:15px;border:none;cursor:${recipient ? 'pointer' : 'not-allowed'};${recipient ? '' : 'opacity:.6;'}">${escapeHtml(p.submitText||'Send Message')}</button>
    </form>
    <div id="${escAttr(formId)}-thanks" style="display:none;text-align:center;">
      <p style="font-weight:700;margin:0 0 8px;">${escapeHtml(config.successTitle)}</p>
      <p style="margin:0;color:#555;line-height:1.6;">${escapeHtml(config.successMessage)}${recipient ? ` If you had trouble sending, email <a href="mailto:${escAttr(recipient)}">${escapeHtml(recipient)}</a>.` : ''}</p>
    </div>
  </div>
  <script>
  (function(){
    var form = document.getElementById(${JSON.stringify(formId)});
    if (!form) return;
    var config = ${safeJsonForScript(config,2).replaceAll('\n','\n    ')};
    form.addEventListener('submit', function(event) {
      event.preventDefault();
      var values = {};
      config.fields.forEach(function(field) {
        var input = form.elements[field.id];
        values[field.id] = input ? String(input.value || '') : '';
      });
      var recipient = String(config.recipient || '').replace(/^mailto:/, '');
      if (!recipient) {
        return false;
      }
      var subject = String(config.subjectTemplate || 'New message')
        .replace(/\\{\\{\\s*([a-zA-Z0-9_-]+)\\s*\\}\\}/g, function(match, key) { return values[key] || ''; });
      var body = config.fields.map(function(field) {
        return field.label + ': ' + (values[field.id] || '');
      }).join('\\n') + '\\n\\nSent from website contact form.';
      window.location.href = 'mailto:' + recipient + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      form.style.display = 'none';
      var thanks = document.getElementById(${JSON.stringify(`${formId}-thanks`)});
      if (thanks) thanks.style.display = 'block';
      return false;
    });
  })();
  <\/script>
</section>`;
}

function mobileMenuOptions(nav) {
  return {
    size:Math.min(64,Math.max(16,Math.round(Number(nav.hamburgerSize) || 24))),
    from:['left','right'].includes(nav.menuFrom) ? nav.menuFrom : 'top',
    fullScreen:nav.fullScreenMenu===true,
    animate:nav.animateMenu===true
  };
}

// Serialized with each navbar, including in standalone downloads.
function setupMobileMenu(breakpoint) {
  const nav = document.currentScript.closest('nav');
  const toggle = nav.querySelector('.nav-toggle');
  const links = nav.querySelector('.nav-links');
  const panel = nav.querySelector('.nav-panel');
  const drawer = panel.querySelector('.nav-drawer');
  const close = drawer.querySelector('.nav-close');
  const mobile = matchMedia('(max-width: ' + breakpoint + 'px)');
  const initiallyOpen = nav.dataset.open === 'true';

  // Share one set of links with the desktop header. The native dialog keeps
  // focus inside the drawer and restores it when the drawer closes.
  function openMenu() {
    if (!mobile.matches || panel.open) return;
    drawer.append(links);
    panel.showModal();
    drawer.getBoundingClientRect(); // Resolve the starting position before sliding in.
    nav.dataset.open = 'true';
    toggle.setAttribute('aria-expanded', 'true');
  }
  async function closeMenu(instant = false) {
    nav.dataset.open = 'false';
    toggle.setAttribute('aria-expanded', 'false');
    if (!panel.open) return;
    if (!instant) {
      const slides = drawer.getAnimations().filter(a => a.transitionProperty === 'transform');
      if (slides.length) await Promise.allSettled(slides.map(a => a.finished));
    }
    if (!panel.open || nav.dataset.open === 'true') return;
    panel.close();
    panel.after(links);
  }
  function sync() {
    if (mobile.matches && initiallyOpen) openMenu();
    else closeMenu(true);
  }
  mobile.addEventListener('change', sync);
  toggle.addEventListener('click', event => {
    event.stopPropagation();
    openMenu();
  });
  panel.addEventListener('cancel', event => {
    event.preventDefault();
    closeMenu();
  });
  panel.addEventListener('click', event => {
    event.stopPropagation();
    if (event.target === panel || close.contains(event.target)) closeMenu();
    else if (event.target.closest('a')) closeMenu(true);
  });
  sync();
}

function mobileMenuCSS(id,nav,breakpoint,align,textAlign,editing) {
  const {from,size,animate,fullScreen} = mobileMenuOptions(nav);
  const offset = from==='top' ? 'translateY(-100%)' : from==='left' ? 'translateX(-100%)' : 'translateX(100%)';
  const drawer = '#'+id+' .nav-drawer';
  const button = '#'+id+' :is(.nav-toggle,.nav-close)';
  // Keep floating canvas controls off the toggle. Move and Delete remain in Properties.
  return `@media (max-width:${breakpoint}px) {
      ${editing ? `#${id} ~ .block-controls { display:none; }` : ''}
      #${id} .nav-brand { min-width:0; overflow-wrap:anywhere; }
      #${id} .nav-brand img { max-width:100%; min-width:0; }
      #${id} > .nav-links { display:none; }
      ${button} {
        display:inline-flex; position:relative; flex:none; align-items:center; justify-content:center;
        appearance:none; background:transparent; color:${nav.textColor||'#333'};
        padding:0; border:0; border-radius:0; cursor:pointer;
        font-size:${size}px; width:max(44px,1em); height:max(44px,1em);
      }
      ${button}:focus-visible { outline:2px solid currentColor; outline-offset:2px; }
      ${button}::before, ${button}::after {
        content:""; position:absolute; width:1em; height:max(2px,.08em); background:currentColor;
      }
      #${id}[data-open="true"] .nav-toggle { opacity:0; }
      #${id} .nav-toggle::before { box-shadow:0 -.31em currentColor,0 .31em currentColor; }
      #${id} .nav-close { align-self:flex-end; margin:0 12px 8px; }
      #${id} .nav-close::before { transform:rotate(45deg); }
      #${id} .nav-close::after { transform:rotate(-45deg); }
      html:has(dialog.nav-panel[open]) { overflow:hidden; }
      #${id} .nav-panel {
        position:fixed; inset:0; width:100%; height:100%; max-width:none; max-height:none;
        margin:0; border:0; border-radius:0; box-shadow:none; padding:0; overflow:clip;
        color:inherit; background:transparent; font:inherit;
      }
      #${id} .nav-panel::backdrop { background:rgb(0 0 0 / .25); }
      ${drawer} {
        display:flex; flex-direction:column; box-sizing:border-box; max-height:100%;
        width:${fullScreen || from==='top'?'100%':'min(86%, 20rem)'}; height:${fullScreen || from!=='top'?'100%':'auto'};
        margin-left:${from==='right'?'auto':'0'}; background:${nav.bgColor||'#fff'}; border-radius:0;
        padding:max(14px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
          max(14px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
        transform:${offset};
      }
      #${id}[data-open="true"] .nav-drawer { transform:none; }
      ${drawer} .nav-links {
        overflow-y:auto; overscroll-behavior:contain; min-height:0; padding:6px;
        flex-flow:column nowrap; align-items:${align}; justify-content:flex-start; gap:0; text-align:${textAlign};
      }
      ${drawer} .nav-links a {
        box-sizing:border-box; flex:none; max-width:100%; overflow-wrap:anywhere; display:flex;
        align-items:center; min-height:44px; padding-inline:6px;
      }
    }${animate ? `
    @media (max-width:${breakpoint}px) and (prefers-reduced-motion:no-preference) {
      ${drawer} { transition:transform 220ms ease; }
    }` : ''}`;
}

function _renderBlockInner(block, editing = false, ctx = null) {
  const p = block.props;
  const safeType = String(block.type || 'block').replace(/[^a-zA-Z0-9_-]/g, '-');
  const blockClass = `fw-block fw-${safeType}`;
  const anchorAttr = p.anchor ? ` id="${escAttr(p.anchor)}"` : '';
  const sel = editing
    ? `data-fw-block="${block.id}" class="${blockClass}"${anchorAttr}`
    : `data-fw-block="${block.id}" class="${blockClass}"${anchorAttr}`;
  const pd = ctx || _projectData;
  const siteSectionPadding = 'var(--site-section-padding, 72px 20px)';
  const siteSectionWidth = 'var(--site-section-width, 1100px)';
  const siteContentGap = 'var(--site-content-gap, 24px)';
  const siteButtonRadius = 'var(--site-button-radius, 6px)';
  const siteCardRadius = 'var(--site-card-radius, 8px)';
  const siteHeadingFont = 'var(--site-heading-font-family, inherit)';
  const siteBodySize = 'var(--site-body-size, 16px)';
  const renderNestedBlocks = (blocks) => (blocks || []).map(child => renderBlock(child, editing, pd)).join('');
  const editingEmpty = (label) => editing ? `<div style="min-height:44px;padding:12px;border:1px dashed #b8b8b8;color:#777;font-size:13px;">${label}</div>` : '';
  const renderColumn = (parentBlock, columns, index) => {
    const content = renderNestedBlocks(columns[index]) || editingEmpty(`Column ${index + 1} is empty.`);
    if (!editing) return `<div>${content}</div>`;
    return `<div class="fw-builder-column" data-column-parent="${parentBlock.id}" data-column-index="${index}" onclick="event.stopPropagation();window.parent.selectColumn('${parentBlock.id}',${index})">
      ${content}
      <div class="column-controls">
        <button class="block-ctrl-btn" onclick="event.stopPropagation();window.parent.moveColumn('${parentBlock.id}',${index},-1)" title="Move column left" aria-label="Move column left">←</button>
        <button class="block-ctrl-btn" onclick="event.stopPropagation();window.parent.moveColumn('${parentBlock.id}',${index},1)" title="Move column right" aria-label="Move column right">→</button>
      </div>
    </div>`;
  };

  switch(block.type) {
    case 'nav': {
      // Legacy nav blocks (no navbarId)
      if (!p.navbarId) {
        const links = (p.links||'').split(',').map(l=>l.trim()).filter(Boolean);
        const linkHtml = links.map(l=>`<a href="#" style="color:${p.linkColor||'#333'};text-decoration:none;padding:0 12px;font-weight:500;">${l}</a>`).join('');
        return `<nav ${sel} style="background:${p.bgColor||'#fff'};padding:14px 24px;display:flex;align-items:center;justify-content:space-between;box-shadow:0 1px 4px rgba(0,0,0,0.08);">
  <div style="font-weight:700;font-size:18px;color:${p.textColor||'#333'};">${p.brand||'My Site'}</div>
  <div>${linkHtml}</div>
</nav>`;
      }
      if (!pd) return `<nav ${sel}></nav>`;
      if (!pd.navbars) pd.navbars = {};
      if (!pd.navbars[p.navbarId]) ensureNavbar(p.navbarId, pd);
      const nc = pd.navbars[p.navbarId];
      const pages = pd.pages || [];
      const brand = pd.brand || {};
      const pageLinks = nc.pageLinks === 'all'
        ? pages
        : pages.filter(pg => Array.isArray(nc.pageLinks) && nc.pageLinks.includes(pg.id));
      const allLinks = [
        ...pageLinks.map(pg => ({ label: pg.name, href: (pg.slug||'index') + '.html' })),
        ...(nc.customLinks || [])
      ];
      // sel already includes an optional page anchor. Keep a single id so
      // the responsive rules still target a navbar with a custom anchor.
      const navId = p.anchor ? CSS.escape(p.anchor) : `nav-${block.id}`;
      const navAttr = p.anchor ? '' : ` id="${navId}"`;
      const menuId = `nav-${block.id}-menu`;
      const breakpoint = Math.max(320, Number(nc.mobileBreakpoint || 768) || 768);
      const mobileLayout = nc.mobileLayout || 'hamburger';
      const previewMenuOpen = editing && mobileLayout === 'hamburger' && nc.previewMenuOpen;
      const align = nc.align || 'split';
      const justify = align === 'left' ? 'flex-start' : align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'space-between';
      const textAlign = align === 'right' ? 'right' : align === 'center' ? 'center' : 'left';
      const linkHtml = allLinks.map(l => {
        const isButton = Boolean(l.asButton);
        const styles = isButton
          ? `color:${brand.btnPrimaryText || brand.accentText || '#ffffff'};background:${brand.btnPrimary || brand.accent || '#b9482e'};border:1px solid ${brand.btnPrimary || brand.accent || '#b9482e'};border-radius:6px;padding:10px 16px;text-decoration:none;font-weight:600;display:inline-flex;align-items:center;justify-content:center;`
          : `color:${nc.linkColor||'#333'};text-decoration:none;font-weight:500;`;
        return `<a href="${escAttr(l.href || '#')}" data-nav-link="true" style="${styles}">${escapeHtml(l.label || 'Link')}</a>`;
      }).join('');
      const mobileAlignItems = align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start';
      const mobileJustify = align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start';
      const logoSrc = resolveImageAsset(nc.logoSrc, pd);
      const logoHtml = logoSrc ? `<img src="${escAttr(logoSrc)}" alt="${escAttr(nc.logoAlt || nc.brand || 'Logo')}" style="height:${nc.logoHeight || '32px'};width:auto;display:block;object-fit:contain;">` : '';
      const brandTextHtml = nc.showBrandText === false ? '' : `<span>${nc.brand||'My Site'}</span>`;
      const stackCss = mobileLayout === 'stack'
        ? `@media (max-width:${breakpoint}px){#${navId}{flex-direction:column;align-items:${mobileAlignItems};gap:12px;text-align:${textAlign};}#${navId} .nav-links{display:flex !important;flex-direction:column;align-items:${mobileAlignItems};gap:12px;width:100%;padding-top:8px;}#${navId} .nav-toggle{display:none !important;}}`
        : mobileLayout === 'center-stack'
          ? `@media (max-width:${breakpoint}px){#${navId}{flex-direction:column;align-items:center;gap:12px;text-align:center;}#${navId} .nav-links{display:flex !important;flex-direction:column;align-items:center;gap:12px;width:100%;padding-top:8px;}#${navId} .nav-toggle{display:none !important;}}`
          : mobileLayout === 'inline'
            ? `@media (max-width:${breakpoint}px){#${navId}{flex-wrap:wrap;justify-content:${justify};}#${navId} .nav-links{display:flex !important;flex-direction:row;justify-content:${mobileJustify};gap:8px;flex-wrap:wrap;width:100%;}#${navId} .nav-toggle{display:none !important;}}`
            : mobileMenuCSS(navId,nc,breakpoint,mobileAlignItems,textAlign,editing);
      const links = `<div class="nav-links" id="${menuId}">${linkHtml}</div>`;
      const menu = mobileLayout==='hamburger' ? `<button type="button" class="nav-toggle" aria-label="Menu" aria-haspopup="dialog" aria-expanded="false" aria-controls="${menuId}-panel"></button>
  <dialog class="nav-panel" id="${menuId}-panel" aria-label="Navigation">
    <div class="nav-drawer">
      <button type="button" class="nav-close" aria-label="Close menu"></button>
    </div>
  </dialog>
  ${links}
  <script>(${setupMobileMenu.toString()})(${breakpoint});<\/script>` : links;
      return `<nav ${sel}${navAttr} data-open="${previewMenuOpen ? 'true' : 'false'}" style="background:${nc.bgColor||'#fff'};padding:14px 24px;display:flex;align-items:center;justify-content:${justify};text-align:${textAlign};gap:16px;position:relative;z-index:20;">
  <style>
    #${navId} .nav-brand{font-weight:700;font-size:18px;color:${nc.textColor||'#333'};display:inline-flex;align-items:center;gap:10px;text-decoration:none;}
    #${navId} .nav-links{display:flex;align-items:center;justify-content:${mobileJustify};gap:0;flex-wrap:wrap;}
    #${navId} .nav-links a{padding:0 12px;}
    #${navId} .nav-links a[style*="inline-flex"]{padding:10px 16px;}
    #${navId} .nav-toggle{display:none;position:relative;}
    ${stackCss}
  </style>
  <div class="nav-brand">${logoHtml}${brandTextHtml}</div>
  ${menu}
</nav>`;
    }
    case 'hero': {
      const heroAlign = p.align || 'center';
      const heroFlexAlign = heroAlign === 'left' ? 'flex-start' : heroAlign === 'right' ? 'flex-end' : 'center';
      const heroOverlayOpacity = Math.min(1, Math.max(0, Number(p.overlayOpacity || 0) || 0));
      const heroImage = resolveImageAsset(p.bgImage, pd);
      const heroBg = heroImage
        ? `linear-gradient(rgba(${hexToRgb(p.overlayColor||'#000000')}, ${heroOverlayOpacity}), rgba(${hexToRgb(p.overlayColor||'#000000')}, ${heroOverlayOpacity})), ${p.bgColor||'#b9482e'} url('${escCssUrl(heroImage)}') ${p.bgPosition||'center'} / ${p.bgSize||'cover'} no-repeat`
        : (p.bgColor||'#b9482e');
      return `<section ${sel} style="background:${heroBg};color:${p.textColor||'#fff'};padding:${p.padding || 'calc(var(--site-section-padding-y, 72px) + 28px) 24px'};min-height:${p.minHeight||'auto'};display:flex;align-items:center;justify-content:center;">
  <div style="width:100%;max-width:${p.contentWidth||siteSectionWidth};text-align:${heroAlign};display:flex;flex-direction:column;align-items:${heroFlexAlign};margin:0 auto;position:relative;z-index:1;">
    <h1${editing ? inlineEditAttrs(block, 'heading') : ''} style="font-family:${siteHeadingFont};font-size:calc(clamp(28px,5vw,56px) * var(--site-heading-scale, 1));font-weight:800;margin:0 0 16px;">${p.heading||'Welcome'}</h1>
    <p${editing ? inlineEditAttrs(block, 'subheading') : ''} style="font-size:clamp(14px,2vw,20px);margin:0 0 32px;">${p.subheading||''}</p>
    ${p.buttonText ? `<a href="${p.buttonHref||'#'}"${editing ? inlineEditAttrs(block, 'buttonText') : ''} style="background:${p.btnBg||'#fff'};color:${p.btnColor||'#b9482e'};padding:14px 32px;border-radius:${siteButtonRadius};font-weight:600;font-size:${siteBodySize};text-decoration:none;display:inline-block;">${p.buttonText}</a>` : ''}
  </div>
</section>`;
    }
    case 'heading': {
      const tag = p.level || 'h2';
      const sizes = { h1:'2.4em', h2:'1.8em', h3:'1.4em', h4:'1.1em' };
      return `<${tag} ${sel}${editing ? inlineEditAttrs(block, 'text') : ''} style="font-family:${siteHeadingFont};text-align:${p.align||'left'};color:${p.color||'#111'};font-size:calc(${sizes[tag]||'1.8em'} * var(--site-heading-scale, 1));font-weight:${p.fontWeight||'700'};font-style:${p.fontStyle||'normal'};padding:12px 24px;margin:0;">${p.text||'Title'}</${tag}>`;
    }
    case 'text': {
      return `<div ${sel}${editing ? inlineEditAttrs(block, 'content', 'html') : ''} style="padding:8px 24px;color:${p.color||'#333'};text-align:${p.align||'left'};font-size:${siteBodySize};font-weight:${p.fontWeight||'400'};font-style:${p.fontStyle||'normal'};line-height:var(--site-line-height, 1.7);">${p.content||''}</div>`;
    }
    case 'image': {
      const rounded = p.rounded ? 'border-radius:8px;' : '';
      const imageAspect = p.aspectRatio ? `aspect-ratio:${p.aspectRatio};` : '';
      const src = resolveImageAsset(p.src, pd);
      return `<div ${sel} style="padding:16px 24px;text-align:${p.align||'center'};">
  ${src ? `<img src="${src}" alt="${p.alt||''}" style="width:${p.width||'100%'};height:${p.height||'auto'};object-fit:${p.fit||'contain'};${imageAspect}${rounded}display:inline-block;">` : `<div style="background:#e0e0e0;height:200px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#888;">Click to set image URL</div>`}
  ${p.caption ? `<p style="font-size:13px;color:#888;margin-top:6px;">${p.caption}</p>` : ''}
</div>`;
    }
    case 'youtubeEmbed': {
      const embedUrl = toYouTubeEmbedUrl(p.videoUrl, p.privacyMode, p.autoplay, p.showControls);
      const radius = p.rounded ? '20px' : '0';
      return `<section ${sel} style="padding:${p.padding || siteSectionPadding};background:${p.sectionBg||'#ffffff'};">
  <div style="max-width:${p.maxWidth||'960px'};margin:0 auto;">
    ${(p.title || p.description) ? `<div style="text-align:center;margin-bottom:22px;">
      ${p.title ? `<h2 style="font-family:${siteHeadingFont};margin:0 0 10px;font-size:calc(clamp(28px,4vw,42px) * var(--site-heading-scale, 1));color:#13293d;">${p.title}</h2>` : ''}
      ${p.description ? `<p style="margin:0 auto;max-width:700px;font-size:${siteBodySize};line-height:var(--site-line-height, 1.7);color:#5a6b7d;">${p.description}</p>` : ''}
    </div>` : ''}
    <div style="position:relative;width:100%;aspect-ratio:${p.aspectRatio||'16 / 9'};border-radius:${radius};overflow:hidden;box-shadow:0 28px 70px rgba(19,41,61,.18);background:#000;">
      ${embedUrl ? `<iframe src="${escAttr(embedUrl)}" title="${escAttr(p.title||'YouTube Video')}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" style="position:absolute;inset:0;width:100%;height:100%;border:0;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>` : `<div role="status" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#e9eff5;color:#34495e;text-align:center;padding:20px;"><span aria-hidden="true" style="font-size:40px;">▶</span><span>${editing ? 'Add a valid YouTube link in Video URL.' : 'Video coming soon'}</span></div>`}
    </div>
  </div>
</section>`;
    }
    case 'button': {
      const sizes = { small:'10px 20px', medium:'12px 28px', large:'16px 40px' };
      const pad = sizes[p.size||'medium'];
      const radius = p.rounded ? siteButtonRadius : '0';
      return `<div ${sel} style="padding:12px 24px;text-align:${p.align||'center'};">
  <a href="${p.href||'#'}"${editing ? inlineEditAttrs(block, 'text') : ''} style="background:${p.bgColor||'#b9482e'};color:${p.textColor||'#fff'};padding:${pad};border-radius:${radius};font-weight:${p.fontWeight||'600'};font-style:${p.fontStyle||'normal'};text-decoration:none;display:inline-block;font-size:${siteBodySize};">${p.text||'Button'}</a>
</div>`;
    }
    case 'section': {
      const nested = Array.isArray(p.blocks) ? renderNestedBlocks(p.blocks) : (p.content || '');
      return `<section ${sel} style="background:${p.bgColor||'#fff'};padding:${p.padding||siteSectionPadding};">
  <div style="max-width:${p.maxWidth||siteSectionWidth};margin:0 auto;">${nested || editingEmpty('Add blocks to this section from the Properties panel.')}</div>
</section>`;
    }
    case 'columns2': {
      const alignItems = p.verticalAlign === 'bottom' ? 'end' : p.verticalAlign === 'center' ? 'center' : 'start';
      const columnTemplate = p.columnTemplate || columnTemplateFromRatios(getColumnRatios(block, 2));
      const columns = Array.isArray(p.columns) ? p.columns : [
        p.col1 ? [{ id: `${block.id}-legacy-1`, type: 'html', props: { code: p.col1 } }] : [],
        p.col2 ? [{ id: `${block.id}-legacy-2`, type: 'html', props: { code: p.col2 } }] : []
      ];
      return `<div ${sel} style="background:${p.bgColor||'#fff'};padding:${p.padding||siteSectionPadding};">
  <div class="fw-grid fw-grid-2" style="display:grid;grid-template-columns:${columnTemplate};gap:${p.gap||siteContentGap};align-items:${alignItems};max-width:${siteSectionWidth};margin:0 auto;position:relative;">
    ${renderColumn(block, columns, 0)}
    ${renderColumn(block, columns, 1)}
    ${columnResizeHandles(block, 2, editing)}
  </div>
</div>`;
    }
    case 'columns3': {
      const alignItems = p.verticalAlign === 'bottom' ? 'end' : p.verticalAlign === 'center' ? 'center' : 'start';
      const columnTemplate = p.columnTemplate || columnTemplateFromRatios(getColumnRatios(block, 3));
      const columns = Array.isArray(p.columns) ? p.columns : [
        p.col1 ? [{ id: `${block.id}-legacy-1`, type: 'html', props: { code: p.col1 } }] : [],
        p.col2 ? [{ id: `${block.id}-legacy-2`, type: 'html', props: { code: p.col2 } }] : [],
        p.col3 ? [{ id: `${block.id}-legacy-3`, type: 'html', props: { code: p.col3 } }] : []
      ];
      return `<div ${sel} style="background:${p.bgColor||'#fff'};padding:${p.padding||siteSectionPadding};">
  <div class="fw-grid fw-grid-3" style="display:grid;grid-template-columns:${columnTemplate};gap:${p.gap||siteContentGap};align-items:${alignItems};max-width:${siteSectionWidth};margin:0 auto;position:relative;">
    ${renderColumn(block, columns, 0)}
    ${renderColumn(block, columns, 1)}
    ${renderColumn(block, columns, 2)}
    ${columnResizeHandles(block, 3, editing)}
  </div>
</div>`;
    }
    case 'divider': {
      return `<div ${sel} style="padding:10px 24px;margin:${p.margin||'20px 0'};"><hr style="border:none;border-top:${p.thickness||'1px'} solid ${p.color||'#ddd'};"></div>`;
    }
    case 'spacer': {
      return `<div ${sel} style="height:${p.height||'40px'};"></div>`;
    }
    case 'cards': {
      const cards = (p.cards||[]).map((c, i)=>{
        const cardImage = resolveImageAsset(c.img, pd);
        return `
  <div class="fw-card" style="border-radius:${siteCardRadius};">
  ${cardImage ? `<img class="fw-card-image" src="${cardImage}" alt="">` : `<div class="fw-card-image-placeholder">▧</div>`}
    <div class="fw-card-body">
      <h3${editing ? inlineItemEditAttrs(block, 'cards', i, 'title') : ''} style="margin:0 0 8px;font-size:16px;">${c.title||'Card Title'}</h3>
      <p${editing ? inlineItemEditAttrs(block, 'cards', i, 'desc') : ''} style="margin:0;color:#666;font-size:14px;">${c.desc||''}</p>
    </div>
  </div>`;
      }).join('');
      return `<section ${sel} style="background:${p.bgColor||'#f8f8f8'};padding:${p.padding||siteSectionPadding};">
  <h2${editing ? inlineEditAttrs(block, 'title') : ''} style="font-family:${siteHeadingFont};text-align:center;margin:0 0 32px;font-size:calc(2em * var(--site-heading-scale, 1));">${p.title||'Our Work'}</h2>
  <div class="fw-grid fw-card-grid" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:${siteContentGap};max-width:${siteSectionWidth};margin:0 auto;">${cards}</div>
</section>`;
    }
    case 'features': {
      const feats = (p.features||[]).map((f, i)=>`
  <div class="fw-feature">
    <div class="fw-feature-icon">${f.icon||'✦'}</div>
    <h3${editing ? inlineItemEditAttrs(block, 'features', i, 'title') : ''} style="margin:0 0 8px;font-size:18px;">${f.title||'Feature'}</h3>
    <p${editing ? inlineItemEditAttrs(block, 'features', i, 'desc') : ''} style="margin:0;color:#666;">${f.desc||''}</p>
  </div>`).join('');
      return `<section ${sel} style="background:${p.bgColor||'#fff'};padding:${p.padding||siteSectionPadding};">
  <h2${editing ? inlineEditAttrs(block, 'title') : ''} style="font-family:${siteHeadingFont};text-align:center;margin:0 0 40px;font-size:calc(2em * var(--site-heading-scale, 1));">${p.title||'Features'}</h2>
  <div class="fw-grid fw-feature-grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:${siteContentGap};max-width:${siteSectionWidth};margin:0 auto;">${feats}</div>
</section>`;
    }
    case 'testimonialWall': {
      const cols = Math.min(4, Math.max(1, Number(p.columns || 3) || 3));
      const cards = (p.testimonials||[]).map((item, index) => {
        const highlighted = p.highlightFirst && index === 0;
        const bg = highlighted ? '#13293d' : '#ffffff';
        const text = highlighted ? 'rgba(255,255,255,.84)' : '#44576a';
        const strong = highlighted ? '#ffffff' : '#13293d';
        const muted = highlighted ? 'rgba(255,255,255,.64)' : '#6b7d8f';
        const border = highlighted ? '#13293d' : '#dbe6f1';
        const stars = '★★★★★'.slice(0, Math.min(5, Math.max(0, Number(item.rating || 5) || 5)));
        return `<div class="fw-testimonial" style="background:${bg};border-color:${border};border-radius:${siteCardRadius};">
  ${p.showStars ? `<div style="font-size:18px;margin-bottom:10px;color:${highlighted ? '#fbbf24' : '#f59e0b'};">${stars || '★★★★★'}</div>` : ''}
  <p style="margin:0 0 14px;font-size:${siteBodySize};line-height:var(--site-line-height, 1.7);color:${text};">"<span${editing ? inlineItemEditAttrs(block, 'testimonials', index, 'quote') : ''}>${item.quote||''}</span>"</p>
  <strong${editing ? inlineItemEditAttrs(block, 'testimonials', index, 'name') : ''} style="display:block;color:${strong};">${item.name||'Customer Name'}</strong>
  <span${editing ? inlineItemEditAttrs(block, 'testimonials', index, 'role') : ''} style="color:${muted};font-size:13px;">${item.role||''}</span>
</div>`;
      }).join('');
      return `<section ${sel} style="padding:${p.padding||siteSectionPadding};background:${p.bgColor||'#f5f8fc'};">
  <div style="max-width:${p.maxWidth||siteSectionWidth};margin:0 auto;">
    <div style="text-align:center;margin-bottom:28px;">
      ${p.title ? `<h2${editing ? inlineEditAttrs(block, 'title') : ''} style="font-family:${siteHeadingFont};margin:0 0 10px;font-size:calc(clamp(28px,4vw,42px) * var(--site-heading-scale, 1));color:#13293d;">${p.title}</h2>` : ''}
      ${p.intro ? `<p${editing ? inlineEditAttrs(block, 'intro') : ''} style="margin:0 auto;max-width:720px;font-size:${siteBodySize};line-height:var(--site-line-height, 1.7);color:#5a6b7d;">${p.intro}</p>` : ''}
    </div>
    <div class="fw-grid fw-testimonial-grid" style="grid-template-columns:repeat(${cols},minmax(0,1fr));gap:18px;">${cards}</div>
  </div>
</section>`;
    }
    case 'cta': {
      return `<section ${sel} style="background:${p.bgColor||'#b9482e'};color:${p.textColor||'#fff'};padding:${p.padding||siteSectionPadding};text-align:${p.align||'center'};">
  <h2${editing ? inlineEditAttrs(block, 'heading') : ''} style="font-family:${siteHeadingFont};font-size:calc(2.2em * var(--site-heading-scale, 1));font-weight:${p.fontWeight||'700'};font-style:${p.fontStyle||'normal'};margin:0 0 12px;">${p.heading||'Ready to get started?'}</h2>
  <p${editing ? inlineEditAttrs(block, 'subheading') : ''} style="font-size:1.1em;margin:0 0 32px;">${p.subheading||''}</p>
  <a href="${p.buttonHref||'#'}"${editing ? inlineEditAttrs(block, 'buttonText') : ''} style="background:${p.btnBg||'#fff'};color:${p.btnColor||'#b9482e'};padding:14px 36px;border-radius:${siteButtonRadius};font-weight:600;font-size:${siteBodySize};text-decoration:none;display:inline-block;">${p.buttonText||'Get Started'}</a>
</section>`;
    }
    case 'footer': {
      return `<footer ${sel} style="background:${p.bgColor||'#1a1a1a'};color:${p.textColor||'#aaa'};padding:40px 24px 24px;">
  <div style="max-width:1100px;margin:0 auto;">
    <div${editing ? inlineEditAttrs(block, 'brand') : ''} style="font-weight:700;font-size:18px;color:${p.linkColor||'#ccc'};margin-bottom:8px;">${p.brand||'My Site'}</div>
    <p${editing ? inlineEditAttrs(block, 'tagline') : ''} style="margin:0 0 24px;">${p.tagline||''}</p>
    <div${editing ? inlineEditAttrs(block, 'copyright') : ''} style="border-top:1px solid rgba(255,255,255,0.1);padding-top:16px;font-size:13px;">${p.copyright||'© 2025 My Site'}</div>
  </div>
</footer>`;
    }
    case 'form': {
      return renderMailtoFormBlock(block, sel, p, {
        siteSectionPadding,
        siteContentGap,
        siteButtonRadius,
        siteHeadingFont
      });
    }
    case 'element': {
      if (!editing && !p.blocks?.length) return p.code || '';
      return renderSectionSource({...block,props:{sectionCode:{html:p.code}}},editing,pd,renderNestedBlocks(p.blocks));
    }
    case 'html': {
      if (editing) return renderSectionSource({...block,props:{sectionCode:{html:p.code}}},true,pd);
      return `<div ${sel}>${p.code||''}</div>`;
    }
    default:
      return `<div ${sel} style="padding:16px;background:#f0f0f0;color:#666;">[Unknown block: ${block.type}]</div>`;
  }
}

// ============================================================
// PROJECT COMPILATION
// ============================================================
function escAttr(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function escapeHtml(s) { return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function safeJsonForScript(value,indent) {
  return JSON.stringify(value,null,indent).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function hexToRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return '0, 0, 0';
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

function escCssUrl(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\n\r]/g, '');
}

function buildGeneratedComponentCSS() {
  return `.fw-grid { display: grid; }
.fw-card { background: #fff; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
.fw-card-image { width: 100%; height: 180px; object-fit: cover; display: block; }
.fw-card-image-placeholder { height: 180px; background: #e8e8e8; display: flex; align-items: center; justify-content: center; color: #4ade80; font-size: 32px; }
.fw-card-body { padding: 16px; }
.fw-feature { text-align: center; padding: 24px; }
.fw-feature-icon { font-size: 40px; margin-bottom: 16px; }
.fw-testimonial { border: 1px solid; padding: 24px; box-shadow: 0 16px 40px rgba(19,41,61,.07); }`;
}

function buildBlockResponsiveCSS(block, hasGrid = true, editing = false) {
  const p = block?.props || {};
  const rules = [];
  const rawBreakpoint = Number(p.mobileBreakpoint || 760);
  const breakpoint = Math.min(1400, Math.max(320, Number.isFinite(rawBreakpoint) ? rawBreakpoint : 760));
  const selector = `[data-fw-block="${block.id}"]`;
  if (p.hideOnMobile) rules.push(`${selector}{display:none!important;}`);
  if (p.mobilePadding) rules.push(`${selector}{padding:${p.mobilePadding}!important;}`);
  if (p.mobileMinHeight) rules.push(`${selector}{min-height:${p.mobileMinHeight}!important;}`);
  if (p.mobileTextAlign && p.mobileTextAlign !== 'inherit') {
    const alignItems = p.mobileTextAlign === 'right' ? 'flex-end' : p.mobileTextAlign === 'center' ? 'center' : 'flex-start';
    rules.push(`${selector},${selector} h1,${selector} h2,${selector} h3,${selector} h4,${selector} p{text-align:${p.mobileTextAlign}!important;}`);
    rules.push(`${selector} > div{align-items:${alignItems}!important;}`);
  }
  if (hasGrid && (p.mobileGrid || 'stack') === 'stack') {
    rules.push(`${selector} .fw-grid{grid-template-columns:1fr!important;}`);
    if (editing) rules.push(`${selector} .column-width-handle{display:none}`);
  }
  if (hasGrid && p.mobileGrid === 'two') rules.push(`${selector} .fw-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;}`);
  if (!rules.length) return '';
  return `@media (max-width:${breakpoint}px){${rules.join('')}}`;
}

const IMAGE_REF_PREFIX = 'fw-image:';

function imageRef(id) {
  return `${IMAGE_REF_PREFIX}${id}`;
}

function isImageRef(value) {
  return String(value || '').startsWith(IMAGE_REF_PREFIX);
}

function imageIdFromRef(value) {
  return String(value || '').slice(IMAGE_REF_PREFIX.length);
}

function sanitizeAssetFilename(name = 'image') {
  const clean = String(name || 'image')
    .replace(/[\\/]/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^\.+/, '')
    .slice(0, 80);
  return clean || 'image';
}

function formatBytes(bytes = 0) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return `${size.toFixed(size >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function dataUrlBytes(dataURL = '') {
  const b64 = String(dataURL).split(',')[1] || '';
  return Math.floor((b64.length * 3) / 4);
}

function mimeFromFilename(name = '') {
  const ext = String(name).split('.').pop().toLowerCase();
  return {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    avif: 'image/avif',
    ico: 'image/x-icon'
  }[ext] || 'application/octet-stream';
}

function buildImageAssetMap(projectData) {
  const map = {};
  const used = new Set();
  (projectData?.images || []).forEach((img) => {
    let fname = sanitizeAssetFilename(img.name || `${img.id || 'image'}.jpg`);
    if (!/\.[a-z0-9]{2,5}$/i.test(fname)) {
      const typeExt = String(img.type || '').split('/')[1] || 'jpg';
      fname += `.${typeExt.replace('jpeg', 'jpg').replace('svg+xml', 'svg').replace(/[^a-z0-9]/gi, '')}`;
    }
    if (used.has(fname)) {
      const ext = fname.includes('.') ? '.' + fname.split('.').pop() : '';
      const base = ext ? fname.slice(0, -ext.length) : fname;
      fname = `${base}-${String(img.id || uid()).slice(0, 5)}${ext}`;
    }
    used.add(fname);
    if (img.id) map[imageRef(img.id)] = fname;
    if (img.dataURL) map[img.dataURL] = fname;
  });
  return map;
}

function buildFaviconAssetMap(projectData) {
  const map = {};
  (projectData?.favicons || []).forEach(asset => {
    if (asset.name) map[asset.name] = asset.name;
  });
  return map;
}

function resolveImageAsset(value, projectData = _projectData, imageMap = null) {
  const raw = String(value || '');
  if (!raw) return '';
  const map = imageMap || projectData?._imageMap || null;
  if (map && map[raw]) return `images/${map[raw]}`;
  if (isImageRef(raw)) {
    const img = (projectData?.images || []).find(item => item.id === imageIdFromRef(raw));
    if (!img) return '';
    return img.dataURL || '';
  }
  return raw;
}

function imageRefLabel(value, projectData = _projectData) {
  if (!isImageRef(value)) return '';
  const img = (projectData?.images || []).find(item => item.id === imageIdFromRef(value));
  return img ? `Using library image: ${img.name}` : 'Library image missing. Choose another image.';
}

function replaceDataUrlsWithImageRefs(value, dataUrlToRef) {
  if (typeof value === 'string') {
    if (dataUrlToRef[value]) return dataUrlToRef[value];
    let next = value;
    Object.entries(dataUrlToRef).forEach(([dataUrl, ref]) => {
      if (next.includes(dataUrl)) next = next.split(dataUrl).join(ref);
    });
    return next;
  }
  if (Array.isArray(value)) return value.map(item => replaceDataUrlsWithImageRefs(item, dataUrlToRef));
  if (value && typeof value === 'object') {
    Object.keys(value).forEach(key => {
      value[key] = replaceDataUrlsWithImageRefs(value[key], dataUrlToRef);
    });
  }
  return value;
}

function createPortableProjectData(projectData, imageMap) {
  const portable = JSON.parse(JSON.stringify(projectData));
  const dataUrlToRef = {};
  portable.images = (projectData.images || []).map(img => {
    if (img.dataURL) dataUrlToRef[img.dataURL] = imageRef(img.id);
    const fname = imageMap[imageRef(img.id)] || imageMap[img.dataURL] || sanitizeAssetFilename(img.name);
    return {
      id: img.id,
      name: img.name || fname,
      type: img.type || mimeFromFilename(fname),
      ...portableAssetPath(projectData, 'images/' + fname, img),
      size: dataUrlBytes(img.dataURL)
    };
  });
  portable.favicons = (projectData.favicons || []).map(asset => ({
    name: asset.name,
    type: asset.type,
    rel: asset.rel,
    sizes: asset.sizes,
    ...portableAssetPath(projectData, asset.name, asset),
    content: asset.content || undefined
  }));
  replaceDataUrlsWithImageRefs(portable.pages, dataUrlToRef);
  replaceDataUrlsWithImageRefs(portable.templates, dataUrlToRef);
  replaceDataUrlsWithImageRefs(portable.sectionPresets, dataUrlToRef);
  replaceDataUrlsWithImageRefs(portable.meta, dataUrlToRef);
  return portable;
}

function resolveCompiledImageRefs(html, projectData, imageMap) {
  if (!imageMap || !Object.keys(imageMap).length) return html;
  let out = html;
  Object.entries(imageMap).forEach(([key, filename]) => {
    if (!key || key.startsWith('data:image/')) return;
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escapedKey, 'g'), `images/${filename}`);
  });
  return out;
}

function resolveFaviconHref(asset, projectData) {
  if (!asset) return '';
  if (projectData?._faviconMap && projectData._faviconMap[asset.name]) return projectData._faviconMap[asset.name];
  if (asset.content) return `data:${asset.type || 'application/manifest+json'},${encodeURIComponent(asset.content)}`;
  if (asset.dataURL) return asset.dataURL;
  return asset.href || asset.name || '';
}

function toYouTubeEmbedUrl(url, privacyMode = true, autoplay = false, showControls = true) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  let videoId = raw;
  if (!/^[a-zA-Z0-9_-]{11}$/.test(raw)) {
    try {
      const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      if (!['http:', 'https:'].includes(parsed.protocol)) return '';
      const host = parsed.hostname.toLowerCase();
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (host === 'youtu.be' || host === 'www.youtu.be') {
        videoId = parts.length === 1 ? parts[0] : '';
      } else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(host)) {
        videoId = parsed.pathname === '/watch' ? parsed.searchParams.get('v') : (['embed', 'shorts', 'live'].includes(parts[0]) && parts.length === 2 ? parts[1] : '');
      } else {
        return '';
      }
    } catch (e) {
      return '';
    }
  }
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId || '')) return '';
  const host = privacyMode ? 'https://www.youtube-nocookie.com/embed/' : 'https://www.youtube.com/embed/';
  const params = new URLSearchParams();
  if (autoplay) { params.set('autoplay', '1'); params.set('mute', '1'); }
  if (!showControls) params.set('controls', '0');
  const qs = params.toString();
  return `${host}${videoId}${qs ? '?' + qs : ''}`;
}

function buildMetaTags(projectData, page) {
  return buildSiteMetaTags(projectData, page);
}

function ensureNavbar(navbarId, project = _projectData) {
  if (!project.navbars) project.navbars = {};
  if (!project.navbars[navbarId]) {
    project.navbars[navbarId] = {
      name: navbarId === 'main' ? 'Default Nav' : navbarId,
      brand: project?.brandName || project?.name || 'My Site',
      logoSrc: project?.logo?.src || '',
      logoAlt: project?.logo?.alt || project?.brandName || project?.name || 'Logo',
      logoHeight: '32px',
      showBrandText: true,
      bgColor: '#ffffff',
      textColor: '#333333',
      linkColor: '#333333',
      align: 'split',
      mobileLayout: 'hamburger',
      mobileBreakpoint: '768',
      pageLinks: 'all',
      customLinks: []
    };
  }
}

function buildBrandCSS(projectData) {
  const b = projectData.brand || {};
  const vars = BRAND_COLORS
    .filter(c => b[c.key])
    .map(c => `  ${c.cssVar}: ${b[c.key]};`)
    .join('\n');
  return vars ? `:root {\n${vars}\n}` : '';
}

function buildStyleSystemCSS(projectData) {
  const s = normalizeStyleSystem(projectData.styleSystem);
  const sectionPaddingY = String(s.sectionPadding || '72px 20px').trim().split(/\s+/)[0] || '72px';
  const vars = STYLE_SYSTEM_FIELDS
    .map(field => `  ${field.cssVar}: ${s[field.key] || field.default};`)
    .join('\n');
  return `:root {\n${vars}\n  --site-section-padding-y: ${sectionPaddingY};\n}`;
}

function buildSiteThemeCSS(projectData) {
  return `body.site-theme-light { background: var(--color-page-bg, #ffffff); color: var(--color-text-dark, #111111); color-scheme: light; }`;
}

function resolveImageSrcs(html, imageMap) {
  if (!imageMap || !Object.keys(imageMap).length) return html;
  return html.replace(/src="(data:image\/[^"]{1,2000000})"/g, (match, dataUrl) => {
    return imageMap[dataUrl] ? `src="images/${escAttr(imageMap[dataUrl])}"` : match;
  });
}

function compilePageHTML(projectData, pageIndex, minimal = false, imageMap = null) {
  const page = projectData.pages[pageIndex];
  const renderCtx = imageMap ? Object.assign({}, projectData, { _imageMap: imageMap, _faviconMap: buildFaviconAssetMap(projectData) }) : projectData;
  let blocksHTML = (page.blocks||[]).map(b => renderBlock(b, false, renderCtx)).join('\n');
  if (imageMap) {
    blocksHTML = resolveImageSrcs(blocksHTML, imageMap);
    blocksHTML = resolveCompiledImageRefs(blocksHTML, projectData, imageMap);
  }
  const title = pageTitle(projectData, page);
  const metaTags = buildMetaTags(renderCtx, page);

  const brandCSS = buildBrandCSS(projectData);
  const styleSystemCSS = buildStyleSystemCSS(projectData);
  const siteThemeCSS = buildSiteThemeCSS(projectData);
  const componentCSS = buildGeneratedComponentCSS();

  if (minimal) {
    return `<!DOCTYPE html>
<html lang="${escAttr(projectData.meta?.language || 'en')}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escAttr(title)}</title>
${metaTags}
<style>${brandCSS}${styleSystemCSS}${siteThemeCSS}${componentCSS}${projectData.globalCSS||''}</style>
</head>
<body class="site-theme-${projectData.siteTheme || 'light'}">
${blocksHTML}
<script>${projectData.globalJS||''}<\/script>
</body>
</html>`;
  }
  return `<!DOCTYPE html>
<html lang="${escAttr(projectData.meta?.language || 'en')}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escAttr(title)}</title>
${metaTags}
<style>
${brandCSS}
${styleSystemCSS}
${siteThemeCSS}
${componentCSS}
${projectData.globalCSS||''}
</style>
</head>
<body class="site-theme-${projectData.siteTheme || 'light'}">
${blocksHTML}
<script>
${projectData.globalJS||''}
<\/script>
</body>
</html>`;
}

// ============================================================
// VIEW NAVIGATION
// ============================================================
