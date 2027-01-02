// Site builder editor-canvas. Loaded by build/index.html in dependency order.
let _projectData = null;

function openEditor(id, options = {}) {
  document.body.classList.add('editor-mode');
  STATE.currentProjectId = id;
  document.body.classList.toggle('component-mode', isComponentEditor());
  clearBuilderSelection();
  _projectData = getProjectData(id);
  const plain = _projectData.projectType==='plain';
  document.body.classList.toggle('plain-html',plain);
  document.getElementById('source-empty').textContent = plain ? '+ add your first element' : '+ add your first section';
  const search = document.getElementById('element-search');
  if (search.value || document.getElementById('element-category').value) {
    search.value='';
    search.dispatchEvent(new Event('input'));
  }
  refreshDesignRecipes();
  const maxPageIndex = Math.max((_projectData.pages || []).length - 1, 0);
  STATE.currentPageIndex = Math.min(Math.max(Number(options.pageIndex) || 0, 0), maxPageIndex);
  applyBuilderSelectionFromUrl(options.selection);
  setProjectIdInUrl(id, STATE.currentPageIndex);
  _resetUndo();
  startZipBackupReminderWindow();
  setSaveStatus('saved');

  document.getElementById('editor-project-name').textContent = _projectData.name;

  if (isComponentEditor()) {
    document.getElementById('editor-project-name').textContent = 'Component · ' + _projectData.name;
    if (!STATE.selectedBlockId && !STATE.selectedColumn) STATE.selectedBlockId = _projectData.pages[0].blocks[0]?.id || null;
  }
  closeWorkspace();
  learning.start(options.learn);
  switchMobileTab('canvas');
  const startCode = _projectData.startView==='code' && !isComponentEditor() && !options.selection && !options.preview;
  switchEditorMode(startCode ? 'code' : 'visual');
  if (isComponentEditor()) setBuilderPanelState({leftCollapsed:false,rightCollapsed:false});
  else applyBuilderPanelState();
  syncCanvasToolbarButtons();
  renderTemplatesSection();
  showView('editor');
  if (isComponentEditor()) openSectionCode(id);
}

async function saveProject(silent = false) {
  if (!STATE.currentProjectId) return;
  if (codeDialog.open && codeSession?.standalone) return applySectionCode();
  const savingId = STATE.currentProjectId;
  let before;
  setSaveStatus('saving');
  try {
    if (STATE.currentMode === 'code') _projectData.pages.forEach((page,i)=>reconcilePage(i));
    if (!isComponentEditor()) normalizeProjectData(_projectData);
    before = JSON.stringify(_projectData);
    if (isComponentEditor()) await saveComponentDesign(savingId,structuredClone(_projectData));
    else await saveWebsite(savingId, structuredClone(_projectData));
    await ProjectStorage.flush();
    if (STATE.currentProjectId === savingId) {
      setSaveStatus(JSON.stringify(_projectData) === before ? 'saved' : 'dirty');
    }
    if (!silent) toast(isComponentEditor() ? 'Component saved. Linked copies updated in this browser.' : 'Saved in this browser', 'success');
    return true;
  } catch (error) {
    if (STATE.currentProjectId === savingId) setSaveStatus('error');
    toast(escapeHtml(error.designMessage || (error.name==='AbortError'
      ? 'Another tab changed your projects. Download a ZIP of your edits before reloading.'
      : 'Save failed. Download a ZIP backup before closing.')), 'error');
    return false;
  }
}

// ============================================================
// PAGES
// ============================================================
function switchPage(i) {
  propertyPath = null;
  lastFile = null;
  STATE.currentPageIndex = i;
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
  clearBuilderSelection();
  if (STATE.currentMode==='code') return openSiteFile(selectedPagePath());
  if (workspace.dataset.browser==='files') return openFileProperties(selectedPagePath());
  renderLayoutList();
  renderCanvas();
  renderProps();
}

function addPage() {
  document.getElementById('new-page-name').value = '';
  openModal('modal-add-page');
}

function confirmAddPage() {
  const name = document.getElementById('new-page-name').value.trim() || 'Page';
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'page';
  if (filePathTaken(publicSiteFiles(_projectData),slug+'.html')) {
    toast('A page with this filename already exists. Choose another name.', 'error');
    return;
  }
  pushUndo();
  _projectData.pages.push(newSitePage(_projectData,name,slug));
  closeModal('modal-add-page');
  switchPage(_projectData.pages.length-1);
}

function getBlockIcon(type) {
  return {
    nav: '☰',
    hero: '★',
    heading: 'H',
    text: '¶',
    image: '▧',
    button: '□',
    section: '▭',
    columns2: '⊞',
    columns3: '⊟',
    divider: '─',
    spacer: '↕',
    cards: '▦',
    features: '✦',
    cta: 'ϟ',
    footer: '▬',
    form: '✉',
    youtubeEmbed: '▶',
    testimonialWall: '★',
    html: '</>'
  }[type] || '•';
}

function renderLayoutList() {
  renderHTMLLayers();
}

// ============================================================
// CANVAS
// ============================================================
function getCanvasHTML() {
  const page = _projectData.pages[STATE.currentPageIndex];
  const blocksHTML = (page.blocks||[]).map(b => {
    return renderBlock(b, true);
  }).join('');
  const toolbarSettings = typeof getCanvasToolbarSettings === 'function' ? getCanvasToolbarSettings() : { blockControls: true, contextToolbar: true };
  const canvasToolClasses = [
    toolbarSettings.blockControls ? '' : 'hide-block-controls',
    toolbarSettings.contextToolbar ? '' : 'hide-context-toolbar'
  ].filter(Boolean).join(' ');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
:root {
  --fw-control-ink: #000;
  --fw-control-paper: #fff;
}
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Segoe UI', system-ui, sans-serif; cursor: default; }
.block-wrapper { position: relative; }
.block-wrapper:hover { outline: 3px dashed var(--fw-control-ink); outline-offset: -3px; }
.block-wrapper.selected { outline: 3px solid var(--fw-control-ink) !important; outline-offset: -3px; }
.command-drag .block-wrapper:hover { cursor: grab !important; }
.command-drag .block-wrapper:active { cursor: grabbing !important; }
.block-wrapper.dragging { opacity: .45; }
.block-wrapper.drop-before { box-shadow: inset 0 4px 0 var(--fw-control-ink); }
.block-wrapper.drop-after { box-shadow: inset 0 -4px 0 var(--fw-control-ink); }
.fw-builder-column { min-height: 44px; position: relative; }
.fw-builder-column:hover { outline: 2px dashed var(--fw-control-ink); outline-offset: -2px; }
.fw-builder-column.selected-column { outline: 3px solid var(--fw-control-ink); outline-offset: -3px; }
.column-controls { position: absolute; top: 8px; left: 8px; display: none; gap: 6px; z-index: 998; padding: 5px; background: #f5efe0; border: 3px solid #10100d; box-shadow: 4px 4px 0 #10100d; }
.fw-builder-column.selected-column > .column-controls { display: flex; }
.block-controls { position: absolute; top: 8px; right: 8px; display: none; gap: 6px; z-index: 999; padding: 5px; background: #f5efe0; border: 3px solid #10100d; box-shadow: 4px 4px 0 #10100d; }
.block-wrapper:hover:not(:has(.block-wrapper:hover)) > .block-controls { display: flex; }
body.hide-block-controls .block-controls,
body.hide-block-controls .column-controls { display: none !important; }
.block-ctrl-btn { width: 28px; height: 28px; border-radius: 4px; background: #f5efe0; color: #10100d; display: flex; align-items: center; justify-content: center; font-family: 'JetBrains Mono', 'SFMono-Regular', Consolas, monospace; font-size: 14px; font-weight: 900; cursor: pointer; border: 3px solid #10100d; box-shadow: 2px 2px 0 #10100d; line-height: 1; transition: transform .15s ease, box-shadow .15s ease, background-color .15s ease, color .15s ease; }
.block-ctrl-btn:hover { background: var(--fw-control-ink); color: var(--fw-control-paper); transform: translate(1px, 1px); box-shadow: 1px 1px 0 #10100d; }
.block-ctrl-danger { background: var(--fw-control-ink); color: var(--fw-control-paper); }
[data-inline-edit] { cursor: text; }
[data-inline-edit]:hover { box-shadow: inset 0 -3px 0 var(--fw-control-ink); }
[data-inline-edit][contenteditable="true"] { outline: 3px solid var(--fw-control-ink); outline-offset: 3px; box-shadow: 4px 4px 0 rgba(16,16,13,.25); }
.block-resize-handle { position: absolute; z-index: 1000; background: transparent; border: 0; box-shadow: none; opacity: 0; transition: opacity .12s ease, transform .12s ease; }
.block-wrapper:hover > .block-resize-handle,
.block-wrapper.selected > .block-resize-handle,
.block-wrapper.resizing > .block-resize-handle { opacity: 1; }
.block-resize-y { left: 50%; bottom: 0; width: 84px; height: 24px; transform: translateX(-50%); cursor: row-resize !important; }
.block-resize-y::after { content: ""; position: absolute; left: 50%; bottom: 8px; width: 42px; height: 8px; transform: translateX(-50%); background: var(--fw-control-ink); border: 2px solid var(--fw-control-paper); box-shadow: 2px 2px 0 #10100d; }
.block-resize-y:hover,
body.canvas-resizing-y,
body.canvas-resizing-y * { cursor: row-resize !important; }
.column-width-handle { position: absolute; top: 0; bottom: 0; width: 18px; transform: translateX(-50%); cursor: col-resize !important; z-index: 997; }
.column-width-handle::after { content: ""; position: absolute; top: 14px; bottom: 14px; left: 7px; width: 4px; background: var(--fw-control-ink); border: 1px solid var(--fw-control-paper); box-shadow: 1px 1px 0 #10100d; opacity: 0; transition: opacity .12s ease; }
.fw-grid:hover > .column-width-handle::after,
.column-width-handle.resizing::after { opacity: 1; }
.column-width-handle:hover,
body.canvas-resizing-x,
body.canvas-resizing-x * { cursor: col-resize !important; }
[data-snap]::before {
  content: attr(data-snap); white-space: nowrap; position: absolute; bottom: 100%; left: 50%;
  transform: translateX(-50%); background: var(--fw-control-ink); color: var(--fw-control-paper);
  padding: .35em .6em; font: 600 13px/1.4 monospace; pointer-events: none;
}
.column-width-handle[data-snap]::before { bottom: 50%; z-index: 1; }

body.canvas-resizing, body.canvas-resizing * { user-select: none !important; }
.micro-props {
  position: absolute;
  z-index: 1200;
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: min(560px, calc(100vw - 16px));
  padding: 6px;
  background: #f5efe0;
  border: 3px solid #10100d;
  box-shadow: 5px 5px 0 #10100d;
  border-radius: 4px;
  flex-wrap: wrap;
}
.micro-props button,
.micro-props select {
  height: 30px;
  min-width: 30px;
  padding: 0 8px;
  background: #f5efe0;
  color: #10100d;
  border: 2px solid #10100d;
  border-radius: 3px;
  font: 900 12px/1 'JetBrains Mono', 'SFMono-Regular', Consolas, monospace;
  cursor: pointer;
}
.micro-props select { min-width: 70px; }
.micro-props input[type="color"] {
  width: 30px;
  height: 30px;
  padding: 2px;
  background: #f5efe0;
  border: 2px solid #10100d;
  border-radius: 3px;
  cursor: pointer;
}
.micro-props button:hover,
.micro-props select:hover,
.micro-props input[type="color"]:hover,
.micro-props .active {
  background: var(--fw-control-ink);
  color: var(--fw-control-paper);
}
.micro-props-divider {
  width: 2px;
  align-self: stretch;
  background: #10100d;
  margin: 0 2px;
}
${canvasStyles(_projectData)}
</style>
<style id="fw-pages-css">
${visualGlobalCSS(_projectData)}
</style>
<style>${linkedCanvasStyles(_projectData,page)}</style>
</head>
<body class="site-theme-${_projectData.siteTheme || 'light'} ${canvasToolClasses}" onclick="window.parent.deselectBlock(event)">
${blocksHTML}
<script>
let commandDragActive = false;
let dragSourceId = null;

function microEscape(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setResizeCursor(axis) {
  var cursor = axis === 'x' ? 'col-resize' : 'row-resize';
  document.documentElement.style.cursor = cursor;
  document.body.style.cursor = cursor;
  try {
    var parentBody = window.parent && window.parent.document && window.parent.document.body;
    var parentHtml = window.parent && window.parent.document && window.parent.document.documentElement;
    var iframe = window.parent && window.parent.document && window.parent.document.getElementById('canvas-iframe');
    if (parentBody) parentBody.classList.add(axis === 'x' ? 'builder-canvas-resizing-x' : 'builder-canvas-resizing-y');
    if (parentHtml) parentHtml.style.cursor = cursor;
    if (parentBody) parentBody.style.cursor = cursor;
    if (iframe) iframe.style.cursor = cursor;
  } catch (error) {}
}

function clearResizeCursor() {
  document.documentElement.style.cursor = '';
  document.body.style.cursor = '';
  try {
    var parentBody = window.parent && window.parent.document && window.parent.document.body;
    var parentHtml = window.parent && window.parent.document && window.parent.document.documentElement;
    var iframe = window.parent && window.parent.document && window.parent.document.getElementById('canvas-iframe');
    if (parentBody) parentBody.classList.remove('builder-canvas-resizing-x', 'builder-canvas-resizing-y');
    if (parentHtml) parentHtml.style.cursor = '';
    if (parentBody) parentBody.style.cursor = '';
    if (iframe) iframe.style.cursor = '';
  } catch (error) {}
}

function microApply(blockId, key, value) {
  if (window.parent && typeof window.parent.applyCanvasMicroProp === 'function') {
    window.parent.applyCanvasMicroProp(blockId, key, value);
  }
}

function microButton(blockId, label, key, value, active, title) {
  return '<button type="button" class="' + (active ? 'active' : '') + '" title="' + microEscape(title || label) + '" data-micro-block="' + microEscape(blockId) + '" data-micro-key="' + microEscape(key) + '" data-micro-value="' + microEscape(value) + '">' + microEscape(label) + '</button>';
}

function microSelect(blockId, key, value, options, title) {
  return '<select title="' + microEscape(title || key) + '" data-micro-block="' + microEscape(blockId) + '" data-micro-key="' + microEscape(key) + '">' +
    options.map(function(option) {
      return '<option value="' + microEscape(option.value) + '"' + (String(value || '') === String(option.value) ? ' selected' : '') + '>' + microEscape(option.label) + '</option>';
    }).join('') +
    '</select>';
}

function microColor(blockId, key, value, title) {
  return '<input type="color" title="' + microEscape(title || 'Background color') + '" value="' + microEscape(value || '#ffffff') + '" data-micro-block="' + microEscape(blockId) + '" data-micro-key="' + microEscape(key) + '">';
}

function microDivider() {
  return '<span class="micro-props-divider" aria-hidden="true"></span>';
}

function buildMicroPropsHTML(blockId, config) {
  if (!config || !config.type) return '';
  var html = '';
  if (config.levels) {
    html += microSelect(blockId, 'level', config.level, config.levels, 'Heading level');
    html += microDivider();
  }
  if (config.textStyle) {
    html += microButton(blockId, 'B', 'fontWeight', config.fontWeight === '700' ? '400' : '700', config.fontWeight === '700', 'Bold');
    html += microButton(blockId, 'I', 'fontStyle', config.fontStyle === 'italic' ? 'normal' : 'italic', config.fontStyle === 'italic', 'Italic');
    html += microDivider();
  }
  if (config.align) {
    ['left', 'center', 'right'].forEach(function(align) {
      html += microButton(blockId, align === 'left' ? '←' : align === 'center' ? '↔' : '→', 'align', align, config.align === align, 'Align ' + align);
    });
    html += microDivider();
  }
  if (config.fitOptions) {
    html += microSelect(blockId, 'fit', config.fit, config.fitOptions, 'Image fit');
  }
  if (config.ratioOptions) {
    html += microSelect(blockId, 'aspectRatio', config.aspectRatio, config.ratioOptions, 'Aspect ratio');
  }
  if (typeof config.rounded === 'boolean') {
    html += microButton(blockId, '◱', 'rounded', !config.rounded, config.rounded, 'Rounded corners');
  }
  if (config.sizeOptions) {
    html += microSelect(blockId, 'size', config.size, config.sizeOptions, 'Button size');
  }
  if (config.bgSizeOptions) {
    html += microSelect(blockId, 'bgSize', config.bgSize, config.bgSizeOptions, 'Background size');
  }
  if (config.bgColorKey) {
    html += microColor(blockId, config.bgColorKey, config.bgColor, 'Background color');
  }
  return html.replace(new RegExp(microDivider() + '$'), '');
}

window.microApply = microApply;

window.hideMicroProps = function() {
  var existing = document.getElementById('micro-props');
  if (existing) existing.remove();
};

window.showMicroProps = function(blockId, config) {
  window.hideMicroProps();
  if (document.body.classList.contains('hide-context-toolbar')) return;
  var wrapper = Array.from(document.querySelectorAll('[data-block-id]')).find(function(el) {
    return el.getAttribute('data-block-id') === String(blockId);
  });
  var html = buildMicroPropsHTML(blockId, config);
  if (!wrapper || !html) return;
  var toolbar = document.createElement('div');
  toolbar.id = 'micro-props';
  toolbar.className = 'micro-props';
  toolbar.innerHTML = html;
  toolbar.addEventListener('click', function(event) {
    event.stopPropagation();
    var button = event.target.closest('button[data-micro-key]');
    if (!button) return;
    event.preventDefault();
    window.microApply(button.dataset.microBlock, button.dataset.microKey, button.dataset.microValue);
  });
  toolbar.addEventListener('change', function(event) {
    event.preventDefault();
    event.stopPropagation();
    var control = event.target.closest('select[data-micro-key], input[data-micro-key]');
    if (!control) return;
    window.microApply(control.dataset.microBlock, control.dataset.microKey, control.value);
  });
  toolbar.addEventListener('dblclick', function(event) { event.stopPropagation(); });
  document.body.appendChild(toolbar);
  var rect = wrapper.getBoundingClientRect();
  var toolbarRect = toolbar.getBoundingClientRect();
  var top = Math.max(8, rect.top + window.scrollY - toolbarRect.height - 10);
  var left = Math.min(Math.max(8, rect.left + window.scrollX + 8), Math.max(8, window.innerWidth - toolbarRect.width - 8));
  toolbar.style.top = top + 'px';
  toolbar.style.left = left + 'px';
};

function isCommandDragEvent(event) {
  return Boolean(event.metaKey || event.ctrlKey || commandDragActive);
}

function isEditableShortcutTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toLowerCase();
  return target.isContentEditable || ['input', 'textarea', 'select'].includes(tag);
}

function setCommandDragActive(active) {
  commandDragActive = Boolean(active);
  document.body.classList.toggle('command-drag', commandDragActive);
  document.querySelectorAll('.block-wrapper').forEach(function(el) {
    el.draggable = commandDragActive;
  });
}

function clearDropMarkers() {
  document.querySelectorAll('.block-wrapper.drop-before,.block-wrapper.drop-after').forEach(function(el) {
    el.classList.remove('drop-before', 'drop-after');
  });
}

function getDropPlacement(event, target) {
  const rect = target.getBoundingClientRect();
  return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
}

document.addEventListener('keydown', function(event) {
  if (isEditableShortcutTarget(event.target)) return;
  const key = String(event.key || '').toLowerCase();
  if ((event.metaKey || event.ctrlKey) && key === 's') {
    event.preventDefault();
    if (window.parent && typeof window.parent.saveProject === 'function') window.parent.saveProject();
    return;
  }
  if ((event.metaKey || event.ctrlKey) && !event.shiftKey && key === 'z') {
    event.preventDefault();
    if (window.parent && typeof window.parent.undo === 'function') window.parent.undo();
    return;
  }
  if ((event.metaKey || event.ctrlKey) && ((event.shiftKey && key === 'z') || key === 'y')) {
    event.preventDefault();
    if (window.parent && typeof window.parent.redo === 'function') window.parent.redo();
    return;
  }
  if (window.parent && typeof window.parent.handleBuilderShortcut === 'function' && window.parent.handleBuilderShortcut({
    key: event.key,
    metaKey: event.metaKey,
    ctrlKey: event.ctrlKey,
    altKey: event.altKey,
    shiftKey: event.shiftKey
  })) {
    event.preventDefault();
    return;
  }
  if (event.metaKey || event.ctrlKey) setCommandDragActive(true);
});

document.addEventListener('keyup', function(event) {
  if (!event.metaKey && !event.ctrlKey) setCommandDragActive(false);
});

document.addEventListener('mousemove', function(event) {
  const active = Boolean(event.metaKey || event.ctrlKey);
  if (active !== commandDragActive) setCommandDragActive(active);
});

window.addEventListener('blur', function() {
  setCommandDragActive(false);
  clearDropMarkers();
});

document.addEventListener('dragstart', function(event) {
  const wrapper = event.target.closest('.block-wrapper');
  if (!wrapper || !isCommandDragEvent(event)) {
    event.preventDefault();
    return;
  }
  dragSourceId = wrapper.getAttribute('data-block-id');
  wrapper.classList.add('dragging');
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', dragSourceId);
});

document.addEventListener('dragover', function(event) {
  if (!dragSourceId) return;
  const target = event.target.closest('.block-wrapper');
  if (!target || target.getAttribute('data-block-id') === dragSourceId) return;
  event.preventDefault();
  clearDropMarkers();
  target.classList.add(getDropPlacement(event, target) === 'before' ? 'drop-before' : 'drop-after');
  event.dataTransfer.dropEffect = 'move';
});

document.addEventListener('drop', function(event) {
  if (!dragSourceId) return;
  const target = event.target.closest('.block-wrapper');
  if (!target) return;
  event.preventDefault();
  const targetId = target.getAttribute('data-block-id');
  const placement = getDropPlacement(event, target);
  clearDropMarkers();
  if (targetId && targetId !== dragSourceId && window.parent && typeof window.parent.reorderBlock === 'function') {
    window.parent.reorderBlock(dragSourceId, targetId, placement);
  }
});

document.addEventListener('dragend', function() {
  document.querySelectorAll('.block-wrapper.dragging').forEach(function(el) {
    el.classList.remove('dragging');
  });
  dragSourceId = null;
  clearDropMarkers();
});

let activeCanvasResize = null;

function getResizeTarget(wrapper) {
  return wrapper ? wrapper.querySelector('[data-fw-block]') : null;
}

function applyCanvasResizePreview(active, next) {
  const blockEl = getResizeTarget(active.wrapper);
  if (!blockEl) return;
  const type = active.type;
  if (active.axis === 'y') {
    if (type === 'spacer') {
      blockEl.style.height = next.value;
      return;
    }
    if (type === 'hero') {
      blockEl.style.minHeight = next.value;
      return;
    }
    if (type === 'image') {
      const img = blockEl.querySelector('img');
      if (img) img.style.height = next.value;
      return;
    }
    blockEl.style.padding = next.value;
    return;
  }
}

function nearbyHeights(wrapper, rect) {
  const targets = [];
  const column = wrapper.closest('.fw-builder-column');
  if (column) {
    for (const other of column.parentElement.querySelectorAll(':scope > .fw-builder-column')) {
      if (other === column) continue;
      const bounds = other.getBoundingClientRect();
      if (bounds.left < rect.right && bounds.right > rect.left) continue; // stacked on mobile
      for (const tile of [other, ...other.querySelectorAll(':scope > .block-wrapper')]) {
        const box = tile.getBoundingClientRect();
        targets.push({size:box.bottom - rect.top, label:'aligned'});
        targets.push({size:box.height, label:'equal height'});
      }
    }
  }
  for (const sibling of wrapper.parentElement.querySelectorAll(':scope > .block-wrapper')) {
    if (sibling !== wrapper) targets.push({size:sibling.getBoundingClientRect().height, label:'equal height'});
  }
  return targets;
}

function snapSize(active, raw, min, max, shift) {
  delete active.handle.dataset.snap;
  const clamp = size => Math.min(max, Math.max(min, size));
  if (!shift) return clamp(Math.round(raw));
  let distance = 11;
  let match;
  for (const target of active.targets) {
    const delta = Math.abs(target.size - raw);
    if (target.size >= min && target.size <= max && delta < distance) {
      match = target;
      distance = delta;
    }
  }
  const size = match ? match.size : clamp(Math.round(raw / 10) * 10);
  active.handle.dataset.snap = Math.round(size) + 'px · ' + (match ? match.label : 'grid');
  return size;
}

function calculateCanvasResize(active, event) {
  const delta = event.clientY - active.startY;
  if (active.padding) {
    const content = active.startHeight - 2 * active.startPaddingY;
    const height = snapSize(active, active.startHeight + delta, content + 32, content + 440, event.shiftKey);
    const y = event.shiftKey ? (height - content) / 2 : Math.round((height - content) / 2);
    return { prop: 'padding', value: y + 'px ' + active.startPaddingX + 'px' };
  }
  const height = snapSize(active, active.startHeight + delta, active.type === 'spacer' ? 8 : 60, 1200, event.shiftKey);
  return { prop: active.type === 'hero' ? 'minHeight' : 'height', value: height + 'px' };
}

document.addEventListener('mousedown', function(event) {
  const handle = event.target.closest('.block-resize-handle');
  if (!handle) return;
  const wrapper = handle.closest('.block-wrapper');
  const blockEl = getResizeTarget(wrapper);
  if (!wrapper || !blockEl) return;
  event.preventDefault();
  event.stopPropagation();
  const type = wrapper.dataset.blockType || '';
  const axis = handle.dataset.resizeAxis || 'y';
  const rect = blockEl.getBoundingClientRect();
  const style = getComputedStyle(blockEl);
  const image = type === 'image' && blockEl.querySelector('img');
  activeCanvasResize = {
    wrapper,
    type,
    axis,
    startX: event.clientX,
    startY: event.clientY,
    handle,
    padding: !['spacer', 'hero', 'image'].includes(type),
    startHeight: image ? image.getBoundingClientRect().height : rect.height,
    startPaddingY: (parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)) / 2,
    startPaddingX: parseFloat(style.paddingLeft),
    targets: nearbyHeights(wrapper, rect)
  };
  wrapper.classList.add('resizing');
  document.body.classList.add('canvas-resizing');
  document.body.classList.add(axis === 'x' ? 'canvas-resizing-x' : 'canvas-resizing-y');
  setResizeCursor(axis);
  if (window.parent && typeof window.parent.selectBlock === 'function') {
    window.parent.selectBlock(wrapper.getAttribute('data-block-id'), false, true);
  }
}, true);

document.addEventListener('mousemove', function(event) {
  if (!activeCanvasResize) return;
  event.preventDefault();
  activeCanvasResize.last = event;
  const next = calculateCanvasResize(activeCanvasResize, event);
  applyCanvasResizePreview(activeCanvasResize, next);
  if (window.parent && typeof window.parent.updateCanvasResize === 'function') {
    window.parent.updateCanvasResize(activeCanvasResize.wrapper.getAttribute('data-block-id'), next);
  }
}, true);

document.addEventListener('mouseup', function() {
  if (!activeCanvasResize) return;
  activeCanvasResize.wrapper.classList.remove('resizing');
  delete activeCanvasResize.handle.dataset.snap;
  activeCanvasResize = null;
  document.body.classList.remove('canvas-resizing');
  document.body.classList.remove('canvas-resizing-x', 'canvas-resizing-y');
  clearResizeCursor();
  if (window.parent && typeof window.parent.finishCanvasResize === 'function') window.parent.finishCanvasResize();
}, true);

let activeColumnResize = null;

// Recalculate at the current pointer even when Shift changes without a mousemove.
for (const type of ['keydown', 'keyup']) {
  document.addEventListener(type, event => {
    const previous = (activeCanvasResize || activeColumnResize)?.last;
    if (event.key !== 'Shift' || !previous || event.repeat) return;
    document.dispatchEvent(new MouseEvent('mousemove', {
      clientX: previous.clientX, clientY: previous.clientY, shiftKey: type === 'keydown'
    }));
  });
}
document.querySelectorAll('.fw-grid').forEach(grid => {
  const first = grid.querySelector(':scope > .column-width-handle');
  if (first) positionColumnHandles(grid, parseRatios(first.dataset.columnRatios));
});

function parseRatios(value) {
  return String(value || '').split(',').map(part => Number.parseFloat(part)).filter(value => Number.isFinite(value) && value > 0);
}

function ratiosToTemplate(ratios) {
  return ratios.map(value => Number(Math.max(0.5, value).toFixed(5)) + 'fr').join(' ');
}

function positionColumnHandles(grid, ratios) {
  const total = ratios.reduce((sum, value) => sum + value, 0) || ratios.length;
  let running = 0;
  grid.querySelectorAll(':scope > .column-width-handle').forEach((handle, index) => {
    running += ratios[index] || 1;
    const fraction = running / total;
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    const offset = (index + .5 - fraction * (ratios.length - 1)) * gap;
    handle.style.left = 'calc(' + fraction * 100 + '% + ' + offset + 'px)';
    handle.dataset.columnRatios = ratios.join(',');
  });
}

document.addEventListener('mousedown', function(event) {
  const handle = event.target.closest('.column-width-handle');
  if (!handle) return;
  const wrapper = handle.closest('.block-wrapper');
  const grid = handle.closest('.fw-grid');
  if (!wrapper || !grid) return;
  event.preventDefault();
  event.stopPropagation();
  const ratios = parseRatios(handle.dataset.columnRatios);
  const index = Number(handle.dataset.columnResizeIndex);
  if (!ratios.length || index < 0 || index >= ratios.length - 1) return;
  activeColumnResize = {
    wrapper,
    grid,
    handle,
    index,
    ratios,
    startX: event.clientX,
    width: Math.max(1, grid.getBoundingClientRect().width - (ratios.length - 1) * (parseFloat(getComputedStyle(grid).columnGap) || 0)),
  };
  handle.classList.add('resizing');
  document.body.classList.add('canvas-resizing');
  document.body.classList.add('canvas-resizing-x');
  setResizeCursor('x');
  if (window.parent && typeof window.parent.selectBlock === 'function') {
    window.parent.selectBlock(wrapper.getAttribute('data-block-id'), false, true);
  }
}, true);

document.addEventListener('mousemove', function(event) {
  if (!activeColumnResize) return;
  event.preventDefault();
  const active = activeColumnResize;
  active.last = event;
  const ratios = active.ratios.slice();
  const total = ratios.reduce((sum, value) => sum + value, 0);
  const unit = active.width / total;
  const pairTotal = ratios[active.index] + ratios[active.index + 1];
  const minColumn = Math.min(0.5, pairTotal / 2);
  const raw = ratios[active.index] * unit + event.clientX - active.startX;
  const pairWidth = pairTotal * unit;
  active.targets = [{size:pairWidth / 2, label:'equal columns'}];
  ratios.forEach((ratio, index) => {
    if (index === active.index || index === active.index + 1) return;
    active.targets.push({size:ratio * unit, label:'equal width'}, {size:pairWidth - ratio * unit, label:'equal width'});
  });
  for (const parts of [1/3, 2/3, 1/4, 3/4]) {
    active.targets.push({size:pairWidth * parts, label:Math.round(parts * 100) + '%'});
  }
  const min = minColumn * unit;
  const left = (event.shiftKey ? snapSize(active, raw, min, pairWidth - min, true)
    : Math.max(min, Math.min(pairWidth - min, raw))) / unit;
  if (!event.shiftKey) delete active.handle.dataset.snap;
  const right = pairTotal - left;
  ratios[activeColumnResize.index] = left;
  ratios[activeColumnResize.index + 1] = right;
  const template = ratiosToTemplate(ratios);
  activeColumnResize.grid.style.gridTemplateColumns = template;
  positionColumnHandles(activeColumnResize.grid, ratios);
  if (window.parent && typeof window.parent.updateColumnWidths === 'function') {
    window.parent.updateColumnWidths(activeColumnResize.wrapper.getAttribute('data-block-id'), template);
  }
}, true);

document.addEventListener('mouseup', function() {
  if (!activeColumnResize) return;
  activeColumnResize.handle.classList.remove('resizing');
  delete activeColumnResize.handle.dataset.snap;
  activeColumnResize = null;
  document.body.classList.remove('canvas-resizing');
  document.body.classList.remove('canvas-resizing-x', 'canvas-resizing-y');
  clearResizeCursor();
  if (window.parent && typeof window.parent.finishCanvasResize === 'function') window.parent.finishCanvasResize();
}, true);

function selectEditableText(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

function getInlineEditValue(el) {
  if (el.dataset.inlineMode !== 'html') return el.textContent;
  const copy = el.cloneNode(true);
  for (const attr of ['data-visual-layer','data-layer-active','data-edit-text']) {
    copy.querySelectorAll('['+attr+']').forEach(node=>node.removeAttribute(attr));
  }
  return copy.innerHTML;
}

const inlineValues = new WeakMap();
function commitInlineEdit(el) {
  const wrapper = el.closest('[data-block-id]');
  if (!wrapper || !window.parent || typeof window.parent.updateInlineText !== 'function') return;
  let value = getInlineEditValue(el);
  if (inlineValues.get(el) === value) return;
  inlineValues.set(el,value);
  if (el.dataset.inlineList === 'testimonials' && el.dataset.inlineKey === 'quote') {
    value = value.replace(/^[\\s"“”'‘’]+|[\\s"“”'‘’]+$/g, '');
  }
  window.parent.updateInlineText(wrapper.getAttribute('data-block-id'), {
    prop: el.dataset.inlineProp || '',
    list: el.dataset.inlineList || '',
    index: el.dataset.inlineIndex || '',
    key: el.dataset.inlineKey || '',
    mode: el.dataset.inlineMode || 'text',
    value
  });
}

function startInlineEdit(editable) {
  inlineValues.set(editable,getInlineEditValue(editable));
  const wrapper = editable.closest('[data-block-id]');
  if (wrapper && window.parent && typeof window.parent.selectBlock === 'function') {
    window.parent.selectBlock(wrapper.getAttribute('data-block-id'), false, true);
  }
  editable.setAttribute('contenteditable', 'true');
  editable.focus();
  selectEditableText(editable);
}
document.addEventListener('dblclick', function(event) {
  const editable = event.target.closest('[data-inline-edit]');
  if (!editable) return;
  event.preventDefault();
  event.stopPropagation();
  startInlineEdit(editable);
}, true);

document.addEventListener('input', function(event) {
  const editable = event.target.closest('[data-inline-edit][contenteditable="true"]');
  if (!editable) return;
  commitInlineEdit(editable);
}, true);

document.addEventListener('keydown', function(event) {
  const editable = event.target.closest('[data-inline-edit][contenteditable="true"]');
  if (!editable) return;
  if (event.key === 'Escape') {
    editable.blur();
    return;
  }
  if (event.key === 'Enter' && editable.dataset.inlineMode !== 'html') {
    event.preventDefault();
    editable.blur();
  }
}, true);

document.addEventListener('blur', function(event) {
  const editable = event.target.closest('[data-inline-edit][contenteditable="true"]');
  if (!editable) return;
  commitInlineEdit(editable);
  editable.removeAttribute('contenteditable');
  if (window.parent && typeof window.parent.finishInlineTextEdit === 'function') {
    window.parent.finishInlineTextEdit();
  }
}, true);

document.addEventListener('click', function(event) {
  const link = event.target.closest('a');
  if (!link) return;
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  const wrapper = link.closest('[data-block-id]');
  if (wrapper && window.parent && typeof window.parent.selectBlock === 'function') {
    window.parent.selectBlock(wrapper.getAttribute('data-block-id'));
  }
}, true);
document.addEventListener('submit', function(event) {
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
}, true);
window.addEventListener('beforeunload', function(event) {
  event.preventDefault();
  event.returnValue = '';
});
<\/script>

</body>
</html>`;
}

// Keep insertion controls out of project HTML, previews and exports. Intermediate
// rows take up real space only while the user is choosing an insertion point.
function toggleSectionSlots(show) {
  const toggle = document.getElementById('show-section-slots');
  const frame = document.getElementById('canvas-iframe');
  if (show === undefined && !_projectData.pages[STATE.currentPageIndex].blocks.length) {
    openSectionChooser(0, toggle);
    return;
  }
  const active = show ?? toggle.getAttribute('aria-pressed') !== 'true';
  toggle.setAttribute('aria-pressed', String(active));
  toggle.textContent = active ? 'Hide insert points' : 'Insert section';
  const doc = frame.contentDocument;
  doc?.body?.classList.toggle('fw-inserting', active);
  if (doc?.body) updateCanvasIframeHeight();
}

function openSectionChooser(index, trigger) {
  if (_projectData.projectType==='plain') return browseElements('page');
  const chooser = document.getElementById('section-chooser');
  const page = _projectData.pages[STATE.currentPageIndex];
  const count = page.codeHTML!=null ? 0 : page.blocks.length;
  if (chooser.open || index < 0 || index > count) return;
  chooser.querySelector('#section-position').textContent = !count ? 'First section on this page' :
    index === count ? 'At the end of the page' : 'Before block ' + (index + 1) + ' (' + page.blocks[index].type + ')';
  chooser.onclose = () => {
    chooser.onclick = null;
    if (trigger.isConnected && !document.querySelector("dialog[open]")) trigger.focus({preventScroll:true});
  };
  chooser.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { block, recipe } = button.dataset;
    if ((!block && !recipe) || page !== _projectData.pages[STATE.currentPageIndex]) {
      chooser.close();
      return;
    }
    chooser.onclose = null;
    chooser.close();
    toggleSectionSlots(false);
    const blocks = sectionRecipeBlocks(recipe || 'layout-'+block);
    const frame = document.getElementById('canvas-iframe');
    if (page.codeHTML==null) frame.addEventListener('load', () => {
      const target = frame.contentDocument.querySelector('[data-block-id="' + blocks[0].id + '"]');
      if (!target) return;
      target.tabIndex = -1;
      target.focus({preventScroll:true});
    }, {once:true});
    insertPageSection(blocks, index);
  };
  showBuilderScreen(chooser);
}

function addCanvasSectionControls(doc) {
  const wrappers = [...doc.querySelectorAll('body > .block-wrapper')];
  const style = doc.createElement('style');
  style.textContent = `
    body > .fw-insert {
      all: initial; box-sizing: border-box; display: block; width: 100%; min-height: 44px;
      padding: 10px; text-align: center; cursor: pointer; font: 600 14px/1.4 monospace;
      color: var(--fw-control-ink); background: var(--fw-control-paper);
      text-decoration: underline; text-underline-offset: .16em;
    }
    body > .fw-insert:hover, body > .fw-insert:focus-visible {
      outline: 2px solid currentColor; outline-offset: -4px;
    }
    body:not(.fw-inserting) > .fw-insert:not(.fw-append) { display: none; }
    body > .fw-insert.fw-empty { min-height: 300px; font-size: 18px; }
  `;
  doc.head.append(style);
  const add = (index, before) => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'fw-insert' + (before ? '' : ' fw-append') + (wrappers.length ? '' : ' fw-empty');
    button.textContent = wrappers.length ? '+ add section' : '+ add your first section';
    if (wrappers.length) button.setAttribute('aria-label', before ? 'Add section before block ' + (index + 1) : 'Add section at end');
    button.onclick = event => {
      event.stopPropagation();
      openSectionChooser(index, button);
    };
    doc.body.insertBefore(button, before);
  };
  wrappers.forEach((el, i) => add(i, el));
  add(wrappers.length, null);
  doc.body.classList.toggle('fw-inserting', document.getElementById('show-section-slots').getAttribute('aria-pressed') === 'true');
}

function renderCanvas(restoreScroll) {
  animationEditor.stopPreview();
  svgDrawing.clearPreview();
  if (STATE.currentMode === 'code') {
    // Page, Add and Layers commands can change the model beside an open file.
    openSiteFile(currentFile?.pageIndex == null ? currentFile?.path : selectedPagePath());
    return;
  }
  if (workspace.dataset.browser==='files') refreshBrowserPanel();
  if (showSourcePage(_projectData.pages[STATE.currentPageIndex])) return;
  previewTabs.render(workspace.dataset.browser==='files' ? siteFiles : null);
  const iframe = document.getElementById('canvas-iframe');
  const html = getCanvasHTML();
  iframe.pendingLayerPatches=new Map();
  iframe.srcdoc = html;

  // Restore selected state after load
  iframe.onload = () => {
    canvasWidth.scan(iframe.contentDocument);
    addCanvasSectionControls(iframe.contentDocument);
    buildLayers();
    bindCanvasLayers(iframe.contentDocument);
    flushLayerPatches(iframe);
    if (STATE.selectedBlockId && !currentLayer()) {
      try {
        const doc = iframe.contentDocument;
        doc.querySelectorAll('.block-wrapper').forEach(el => el.classList.remove('selected'));
        doc.querySelectorAll('.fw-builder-column').forEach(el => el.classList.remove('selected-column'));
        const sel = doc.querySelector(`[data-block-id="${STATE.selectedBlockId}"]`);
        if (sel) sel.classList.add('selected');
        iframe.contentWindow?.showMicroProps?.(STATE.selectedBlockId, getCanvasMicroPropsConfig(STATE.selectedBlockId));
      } catch(e) {}
    }
    if (STATE.selectedColumn) {
      try {
        const doc = iframe.contentDocument;
        const col = doc.querySelector(`[data-column-parent="${STATE.selectedColumn.parentId}"][data-column-index="${STATE.selectedColumn.index}"]`);
        if (col) col.classList.add('selected-column');
      } catch(e) {}
    }
    setupCanvasAutoResize();
    updateCanvasIframeHeight();
    if (Number.isFinite(restoreScroll)) workspace.querySelector('.canvas-wrap').scrollTop = restoreScroll;
    setCommandDragMode(_commandDragActive);
    if (STATE.pendingScrollBlockId) {
      const id = STATE.pendingScrollBlockId;
      STATE.pendingScrollBlockId = null;
      setTimeout(() => scrollCanvasToBlock(id), 50);
    }
    if (STATE.pendingScrollColumn) {
      const column = STATE.pendingScrollColumn;
      STATE.pendingScrollColumn = null;
      setTimeout(() => scrollCanvasToColumn(column.parentId, column.index), 50);
    }
  };
}

function scrollCanvasToBlock(id) {
  const wrap = document.querySelector('.canvas-wrap');
  const iframe = document.getElementById('canvas-iframe');
  const doc = iframe?.contentDocument;
  const target = doc?.querySelector(`[data-block-id="${id}"]`);
  if (!wrap || !iframe || !target) return;
  const wrapRect = wrap.getBoundingClientRect();
  const iframeRect = iframe.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const targetTop = iframeRect.top + targetRect.top;
  const targetBottom = targetTop + targetRect.height;
  if (targetTop >= wrapRect.top + 16 && targetBottom <= wrapRect.bottom - 16) return;
  const top = wrap.scrollTop + (iframeRect.top - wrapRect.top) + targetRect.top - 24;
  wrap.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

function scrollCanvasToColumn(parentId, index) {
  const wrap = document.querySelector('.canvas-wrap');
  const iframe = document.getElementById('canvas-iframe');
  const doc = iframe?.contentDocument;
  const target = doc?.querySelector(`[data-column-parent="${parentId}"][data-column-index="${index}"]`);
  if (!wrap || !iframe || !target) return;
  const wrapRect = wrap.getBoundingClientRect();
  const iframeRect = iframe.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const targetTop = iframeRect.top + targetRect.top;
  const targetBottom = targetTop + targetRect.height;
  if (targetTop >= wrapRect.top + 16 && targetBottom <= wrapRect.bottom - 16) return;
  const top = wrap.scrollTop + (iframeRect.top - wrapRect.top) + targetRect.top - 24;
  wrap.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

function getCanvasContentHeight() {
  const iframe = document.getElementById('canvas-iframe');
  const doc = iframe?.contentDocument;
  if (!doc) return CANVAS_MIN_HEIGHT;
  const body = doc.body;
  const html = doc.documentElement;
  return Math.max(
    body?.scrollHeight || 0,
    body?.offsetHeight || 0,
    html?.scrollHeight || 0,
    html?.offsetHeight || 0,
    CANVAS_MIN_HEIGHT
  );
}

function updateCanvasIframeHeight() {
  const iframe = document.getElementById('canvas-iframe');
  if (!iframe) return;
  if (iframe.hasAttribute('data-drawer-open')) return;
  const nextHeight = getCanvasContentHeight();
  if (Math.abs(nextHeight - _lastCanvasHeight) < 1) return;
  _lastCanvasHeight = nextHeight;
  iframe.style.height = nextHeight + 'px';
}

function setupCanvasAutoResize() {
  const iframe = document.getElementById('canvas-iframe');
  const doc = iframe?.contentDocument;
  const body = doc?.body;
  if (!iframe || !doc || !body) return;

  // The visual iframe usually spans the entire document. A modal drawer
  // needs the visible preview viewport, including on a very short page.
  const wrap = iframe.closest('.canvas-wrap');
  const menus = doc.querySelectorAll('dialog.nav-panel');
  function syncDrawer() {
    if (iframe.contentDocument!==doc) return;
    const open = !!doc.querySelector('dialog.nav-panel[open]');
    if (open===iframe.hasAttribute('data-drawer-open')) return;
    if (open) {
      iframe.dataset.drawerOpen = String(wrap.scrollTop);
    } else {
      const top = Number(iframe.dataset.drawerOpen);
      delete iframe.dataset.drawerOpen;
      updateCanvasIframeHeight();
      wrap.scrollTop = top;
    }
  }
  const menuObserver = new MutationObserver(syncDrawer);
  for (const menu of menus) menuObserver.observe(menu,{attributeFilter:['open']});
  syncDrawer();

  if (_canvasBodyResizeObserver) _canvasBodyResizeObserver.disconnect();

  _canvasBodyResizeObserver = new ResizeObserver(() => {
    requestAnimationFrame(updateCanvasIframeHeight);
  });

  _canvasBodyResizeObserver.observe(body);
  if (doc.documentElement) _canvasBodyResizeObserver.observe(doc.documentElement);
}

// ============================================================
// COMMAND-GATED DRAG REORDERING
// ============================================================
let _commandDragActive = false;
let _layoutDragSourceId = null;

function isCommandDragEvent(event) {
  return Boolean(event.metaKey || event.ctrlKey || _commandDragActive);
}

function setCommandDragMode(active) {
  _commandDragActive = Boolean(active);
  document.body.classList.toggle('command-drag', _commandDragActive);
  document.querySelectorAll('.layout-item[data-block-id]').forEach(item => {
    item.draggable = _commandDragActive;
  });
  try {
    const doc = document.getElementById('canvas-iframe')?.contentDocument;
    doc?.body?.classList.toggle('command-drag', _commandDragActive);
    doc?.querySelectorAll('.block-wrapper').forEach(item => {
      item.draggable = _commandDragActive;
    });
  } catch(e) {}
}

function clearLayoutDropMarkers() {
  document.querySelectorAll('.layout-item.drop-before,.layout-item.drop-after').forEach(item => {
    item.classList.remove('drop-before', 'drop-after');
  });
}

function getDropPlacement(event, target) {
  const rect = target.getBoundingClientRect();
  return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
}

function setupLayoutDrag() {
  const list = document.getElementById('layout-list');
  if (!list || list.dataset.dragReady === 'true') return;
  list.dataset.dragReady = 'true';

  list.addEventListener('dragstart', event => {
    const item = event.target.closest('.layout-item[data-block-id]');
    if (!item || !isCommandDragEvent(event)) {
      event.preventDefault();
      return;
    }
    _layoutDragSourceId = item.dataset.blockId;
    item.classList.add('dragging');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', _layoutDragSourceId);
  });

  list.addEventListener('dragover', event => {
    if (!_layoutDragSourceId) return;
    const item = event.target.closest('.layout-item[data-block-id]');
    if (!item || item.dataset.blockId === _layoutDragSourceId) return;
    event.preventDefault();
    clearLayoutDropMarkers();
    item.classList.add(getDropPlacement(event, item) === 'before' ? 'drop-before' : 'drop-after');
    event.dataTransfer.dropEffect = 'move';
  });

  list.addEventListener('drop', event => {
    if (!_layoutDragSourceId) return;
    const item = event.target.closest('.layout-item[data-block-id]');
    if (!item) return;
    event.preventDefault();
    const placement = getDropPlacement(event, item);
    const targetId = item.dataset.blockId;
    clearLayoutDropMarkers();
    reorderBlock(_layoutDragSourceId, targetId, placement);
  });

  list.addEventListener('dragend', () => {
    list.querySelectorAll('.layout-item.dragging').forEach(item => item.classList.remove('dragging'));
    _layoutDragSourceId = null;
    clearLayoutDropMarkers();
  });
}

function moveBlockToIndex(id, toIndex) {
  const page = _projectData.pages[STATE.currentPageIndex];
  const fromIndex = page.blocks.findIndex(block => block.id === id);
  if (fromIndex < 0) return false;
  const boundedIndex = Math.max(0, Math.min(toIndex, page.blocks.length - 1));
  if (fromIndex === boundedIndex) return false;
  pushUndo();
  const [block] = page.blocks.splice(fromIndex, 1);
  page.blocks.splice(boundedIndex, 0, block);
  STATE.selectedBlockId = id;
  STATE.selectedColumn = null;
  STATE.pendingScrollBlockId = id;
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
  renderCanvas();
  renderLayoutList();
  renderProps();
  return true;
}

window.reorderBlock = function(sourceId, targetId, placement = 'before') {
  if (!sourceId || !targetId || sourceId === targetId) return false;
  const page = _projectData.pages[STATE.currentPageIndex];
  const fromIndex = page.blocks.findIndex(block => block.id === sourceId);
  const targetIndex = page.blocks.findIndex(block => block.id === targetId);
  if (fromIndex < 0 || targetIndex < 0) return false;

  let insertIndex = placement === 'after' ? targetIndex + 1 : targetIndex;
  if (fromIndex < insertIndex) insertIndex -= 1;
  return moveBlockToIndex(sourceId, insertIndex);
};

document.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey) setCommandDragMode(true);
});

document.addEventListener('keyup', event => {
  if (!event.metaKey && !event.ctrlKey) setCommandDragMode(false);
});

document.addEventListener('mousemove', event => {
  const active = Boolean(event.metaKey || event.ctrlKey);
  if (active !== _commandDragActive) setCommandDragMode(active);
});

window.addEventListener('blur', () => {
  setCommandDragMode(false);
  clearLayoutDropMarkers();
});

// Called from iframe
// ============================================================
// MOBILE NAV
// ============================================================
function isMobile() { return window.innerWidth <= 767; }

function updateBackButton() {
  const backBtn = document.getElementById('editor-back-btn');
  if (!backBtn || !STATE.currentProjectId) return;

  const isMob = isMobile();
  const inNonCanvasTab = isMob && STATE.mobileTab && STATE.mobileTab !== 'canvas';

  const home = isComponentEditor() ? 'Components' : 'Dashboard';
  backBtn.setAttribute('aria-label', inNonCanvasTab ? 'Back to preview' : 'Back to '+home.toLowerCase());
  if (inNonCanvasTab) {
    backBtn.textContent = '←';
    backBtn.onclick = () => switchMobileTab('canvas');
    backBtn.title = 'Back to Preview';
  } else {
    backBtn.innerHTML = '← <span class="d-only">' + home + '</span>';
    backBtn.onclick = exitEditor;
    backBtn.title = 'Back to '+home;
  }
}

function switchMobileTab(tab) {
  STATE.mobileTab = tab;
  workspace.querySelector('.editor-left').classList.toggle('mob-active',tab==='add');
  workspace.querySelector('.editor-middle').classList.toggle('mob-active',tab==='props');
  workspace.querySelector('.editor-preview').classList.toggle('mob-hidden',tab!=='canvas');
  document.querySelectorAll('.mob-tab').forEach(button=>{
    const active = button.dataset.mob===tab;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  });
  updateBackButton();
}

function toggleMobileOverflow(e) {
  e && e.stopPropagation();
  const hidden = document.getElementById('mob-overflow-menu').classList.toggle('hidden');
  document.querySelector('.builder-menu-toggle').setAttribute('aria-expanded',String(!hidden));
  if (!hidden) document.querySelector('#mob-overflow-menu button:enabled')?.focus();
}

function closeMobileOverflow() {
  document.getElementById('mob-overflow-menu').classList.add('hidden');
  document.querySelector('.builder-menu-toggle').setAttribute('aria-expanded','false');
}

// Close overflow when clicking elsewhere
document.addEventListener('click', () => closeMobileOverflow());

window.deselectBlock = function(e) {
  clearBuilderSelection();
  showLayerSelection();
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
  try {
    const doc = document.getElementById('canvas-iframe').contentDocument;
    doc.querySelectorAll('.block-wrapper').forEach(el => el.classList.remove('selected'));
    doc.querySelectorAll('.fw-builder-column').forEach(el => el.classList.remove('selected-column'));
    document.getElementById('canvas-iframe').contentWindow?.hideMicroProps?.();
  } catch(e) {}
  renderProps();
  renderLayoutList();
  // On mobile return to canvas tab after deselecting
  if (isMobile() && STATE.mobileTab === 'props') switchMobileTab('canvas');
};

window.selectBlock = function(id, scrollToBlock = false, stayOnCanvas = false) {
  builderSelection.reset();
  activeLayer = null;
  if (findBlockById(id)?.type === 'element') {
    buildLayers();
    return selectLayer(layerNodes.find(n=>n.block?.id===id),scrollToBlock);
  }
  STATE.selectedBlockId = id;
  STATE.selectedColumn = null;
  showLayerSelection();
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
  // Highlight in iframe
  try {
    const iframe = document.getElementById('canvas-iframe');
    const doc = iframe.contentDocument;
    doc.querySelectorAll('.block-wrapper').forEach(el => el.classList.remove('selected'));
    doc.querySelectorAll('.fw-builder-column').forEach(el => el.classList.remove('selected-column'));
    const sel = doc.querySelector(`[data-block-id="${id}"]`);
    if (sel) sel.classList.add('selected');
    iframe.contentWindow?.showMicroProps?.(id, getCanvasMicroPropsConfig(id));
  } catch(e) {}
  renderProps();
  renderLayoutList();
  if (scrollToBlock) scrollCanvasToBlock(id);
  // On mobile, automatically jump to the props panel
  if (isMobile() && !stayOnCanvas) switchMobileTab('props');
};

window.updateInlineText = function(blockId, edit) {
  const block = findBlockById(blockId);
  if (!block || !edit) return;
  pushUndoDebounced();
  if (!block.props) block.props = {};

  if (edit.list) {
    const list = block.props[edit.list];
    const index = Number(edit.index);
    if (!Array.isArray(list) || !list[index] || !edit.key) return;
    list[index][edit.key] = edit.value;
    if (block.brandLinks && block.brandLinks[edit.list]) delete block.brandLinks[edit.list];
  } else if (edit.prop) {
    block.props[edit.prop] = edit.value;
    if (block.brandLinks && block.brandLinks[edit.prop]) delete block.brandLinks[edit.prop];
  }

  STATE.selectedBlockId = blockId;
  STATE.selectedColumn = null;
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
  renderProps();
  renderLayoutList();
};

window.finishInlineTextEdit = function() {
  renderCanvas();
  renderLayoutList();
  renderProps();
};

// One undo step per drag, regardless of how long the pointer stays down.
let resizingBlock = false;
function recordCanvasDrag() {
  if (!resizingBlock) pushUndo();
  resizingBlock = true;
}
window.updateCanvasResize = function(blockId, next) {
  const block = findBlockById(blockId);
  if (!block || !next?.prop) return;
  recordCanvasDrag();
  if (!block.props) block.props = {};
  block.props[next.prop] = next.value;
  if (block.brandLinks && block.brandLinks[next.prop]) delete block.brandLinks[next.prop];
  STATE.selectedBlockId = blockId;
  STATE.selectedColumn = null;
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
};

window.updateColumnWidths = function(blockId, template) {
  const block = findBlockById(blockId);
  if (!block || !['columns2', 'columns3'].includes(block.type)) return;
  recordCanvasDrag();
  if (!block.props) block.props = {};
  block.props.columnTemplate = template;
  STATE.selectedBlockId = blockId;
  STATE.selectedColumn = null;
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
};

window.finishCanvasResize = function() {
  resizingBlock = false;
  renderCanvas();
  renderLayoutList();
  renderProps();
};

function getCanvasMicroPropsConfig(blockId) {
  const block = findBlockById(blockId);
  if (!block || block.type==='element' || block.props.sectionCode?.html) return null;
  const p = block.props || {};
  const align = p.align || (block.type === 'hero' ? 'center' : 'left');
  const headingLevels = ['h1', 'h2', 'h3', 'h4'].map(value => ({ value, label: value.toUpperCase() }));
  const imageFits = ['contain', 'cover', 'fill', 'scale-down', 'none'].map(value => ({ value, label: value }));
  const ratios = [
    { value: '', label: 'free' },
    { value: '16 / 9', label: '16:9' },
    { value: '4 / 3', label: '4:3' },
    { value: '1 / 1', label: '1:1' },
    { value: '9 / 16', label: '9:16' },
  ];
  const buttonSizes = ['small', 'medium', 'large'].map(value => ({ value, label: value }));
  const bgSizes = ['cover', 'contain', 'auto', '100% auto', 'auto 100%'].map(value => ({ value, label: value }));

  if (block.type === 'heading') {
    return {
      type: block.type,
      levels: headingLevels,
      level: p.level || 'h2',
      textStyle: true,
      fontWeight: p.fontWeight || '700',
      fontStyle: p.fontStyle || 'normal',
      align,
    };
  }
  if (block.type === 'text') {
    return {
      type: block.type,
      textStyle: true,
      fontWeight: p.fontWeight || '400',
      fontStyle: p.fontStyle || 'normal',
      align,
    };
  }
  if (block.type === 'button') {
    return {
      type: block.type,
      textStyle: true,
      fontWeight: p.fontWeight || '600',
      fontStyle: p.fontStyle || 'normal',
      align: p.align || 'center',
      sizeOptions: buttonSizes,
      size: p.size || 'medium',
    };
  }
  if (block.type === 'image') {
    return {
      type: block.type,
      align: p.align || 'center',
      fitOptions: imageFits,
      fit: p.fit || 'contain',
      ratioOptions: ratios,
      aspectRatio: p.aspectRatio || '',
      rounded: Boolean(p.rounded),
    };
  }
  if (block.type === 'hero') {
    return {
      type: block.type,
      align: p.align || 'center',
      bgSizeOptions: bgSizes,
      bgSize: p.bgSize || 'cover',
      bgColorKey: 'bgColor',
      bgColor: p.bgColor || '#b9482e',
    };
  }
  if (block.type === 'cta') {
    return {
      type: block.type,
      textStyle: true,
      fontWeight: p.fontWeight || '700',
      fontStyle: p.fontStyle || 'normal',
      align: p.align || 'center',
      bgColorKey: 'bgColor',
      bgColor: p.bgColor || '#b9482e',
    };
  }
  if (block.type === 'cards' || block.type === 'features' || block.type === 'testimonialWall') {
    return {
      type: block.type,
      align: p.align || 'center',
      bgColorKey: 'bgColor',
      bgColor: p.bgColor || (block.type === 'testimonialWall' ? '#f5f8fc' : block.type === 'cards' ? '#f8f8f8' : '#ffffff'),
    };
  }
  if (block.type === 'columns2' || block.type === 'columns3' || block.type === 'section') {
    return {
      type: block.type,
      align: p.align || 'left',
      bgColorKey: 'bgColor',
      bgColor: p.bgColor || '#ffffff',
    };
  }
  if (block.type === 'form') {
    return {
      type: block.type,
      bgColorKey: 'bgColor',
      bgColor: p.bgColor || '#f8f8f8',
    };
  }
  if (block.type === 'youtubeEmbed') {
    return {
      type: block.type,
      bgColorKey: 'sectionBg',
      bgColor: p.sectionBg || '#ffffff',
    };
  }
  return null;
}

window.applyCanvasMicroProp = function(blockId, key, value) {
  const block = findBlockById(blockId);
  if (!block || !key) return;
  pushUndoDebounced();
  if (!block.props) block.props = {};
  block.props[key] = value;
  if (block.brandLinks && block.brandLinks[key]) delete block.brandLinks[key];
  STATE.selectedBlockId = blockId;
  STATE.selectedColumn = null;
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
  renderCanvas();
  renderLayoutList();
  renderProps();
};

window.selectColumn = function(parentId, index, scrollToColumn = false) {
  activeLayer = null;
  const parent = findBlockById(parentId);
  const columnIndex = Number(index);
  if (!parent || !Array.isArray(parent.props?.columns) || !Array.isArray(parent.props.columns[columnIndex])) return;
  STATE.selectedBlockId = null;
  STATE.selectedColumn = { parentId, index: columnIndex };
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
  try {
    const iframe = document.getElementById('canvas-iframe');
    const doc = iframe.contentDocument;
    doc.querySelectorAll('.block-wrapper').forEach(el => el.classList.remove('selected'));
    doc.querySelectorAll('.fw-builder-column').forEach(el => el.classList.remove('selected-column'));
    const sel = doc.querySelector(`[data-column-parent="${parentId}"][data-column-index="${columnIndex}"]`);
    if (sel) {
      sel.classList.add('selected-column');
      if (scrollToColumn) sel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  } catch(e) {}
  renderProps();
  renderLayoutList();
  if (isMobile()) switchMobileTab('props');
};

window.moveBlock = function(id, dir) {
  const ctx = findBlockContext(id);
  if (!ctx) return;
  const blocks = ctx.blocks;
  const idx = ctx.index;
  const newIdx = idx + dir;
  if (newIdx < 0 || newIdx >= blocks.length) return;
  pushUndo();
  const tmp = blocks[idx];
  blocks[idx] = blocks[newIdx];
  blocks[newIdx] = tmp;
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
  renderCanvas();
  renderLayoutList();
  renderProps();
};

window.removeBlock = function(id) {
  const ctx = findBlockContext(id);
  if (!ctx) return;
  pushUndo();
  ctx.blocks.splice(ctx.index, 1);
  if (!getCurrentPageBlocks().length || (STATE.selectedBlockId && !findBlockById(STATE.selectedBlockId)) ||
      (STATE.selectedColumn && !findBlockById(STATE.selectedColumn.parentId))) {
    clearBuilderSelection();
  }
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
  renderCanvas();
  renderLayoutList();
  renderProps();
};
