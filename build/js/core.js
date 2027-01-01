// Site builder core. Loaded by build/index.html in dependency order.
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}
const STATE = {
  projects: [],        // list of {id, name, created, modified}
  currentProjectId: null,
  currentPageIndex: 0,
  currentMode: 'visual',
  selectedBlockId: null,
  selectedColumn: null,
  deployTarget: null,
  editingBlockId: null,
  propsTab: 'page',
  mobileTab: 'canvas',
  imgLibTargetBlockId: null,
  imgLibSelectedId: null,
  imgLibCallback: null,
  pendingScrollBlockId: null,
  pendingScrollColumn: null,
};

const BUILDER_MANIFEST_FILE = 'functional-websites-manifest.json';
const BUILDER_PROJECT_FILE = 'functional-websites-project.json';
const LIBRARY_PACK_VERSION = 1;
const BUILDER_PROJECT_QUERY_PARAM = 'project';
const BUILDER_PAGE_QUERY_PARAM = 'page';
const BUILDER_BLOCK_QUERY_PARAM = 'block';
const BUILDER_COLUMN_QUERY_PARAM = 'column';
const BUILDER_CONTACT_FORM_QUERY_PARAM = 'contactForm';

// ============================================================
// UNDO / REDO  (max 50 states, snapshots everything except images)
// ============================================================
const UNDO_LIMIT = 50;
let _undoStack = [];
let _redoStack = [];
let _undoPending = false;
let undoTimer;
let _saveState = 'saved';
let _projectOpenedAt = Date.now();
let _zipBackupReminderShown = false;

const ZIP_BACKUP_REMINDER_EDIT_THRESHOLD = 12;
const ZIP_BACKUP_REMINDER_TIME_MS = 20 * 60 * 1000;
const ZIP_BACKUP_REMINDER_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function zipBackupStorageKey(projectId = STATE.currentProjectId) {
  return projectId ? `fw_zip_backup_reminder_${projectId}` : '';
}

function startZipBackupReminderWindow() {
  _projectOpenedAt = Date.now();
  _zipBackupReminderShown = false;
}

function recordZipBackupDownload(projectId = STATE.currentProjectId) {
  const key = zipBackupStorageKey(projectId);
  if (!key) return;
  try { localStorage.setItem(key, String(Date.now())); } catch (error) {}
  _zipBackupReminderShown = true;
}

function maybeShowZipBackupReminder() {
  if (!STATE.currentProjectId || _zipBackupReminderShown) return;
  const now = Date.now();
  const key = zipBackupStorageKey();
  try {
    const lastShown = Number(localStorage.getItem(key) || 0);
    if (lastShown && now - lastShown < ZIP_BACKUP_REMINDER_COOLDOWN_MS) return;
  } catch (error) {}

  const enoughEdits = _undoStack.length >= ZIP_BACKUP_REMINDER_EDIT_THRESHOLD;
  const enoughTime = now - _projectOpenedAt >= ZIP_BACKUP_REMINDER_TIME_MS;
  if (!enoughEdits && !enoughTime) return;

  _zipBackupReminderShown = true;
  try { localStorage.setItem(key, String(now)); } catch (error) {}
  // Opening a dialog during an input event would end the canvas editing session.
  const editing = document.activeElement?.matches('iframe,input,textarea,select,[contenteditable]') ||
    document.querySelector('dialog[open],#svg-tools:not([hidden])');
  if (STATE.currentMode !== 'code' && !editing && document.getElementById('modal-backup-reminder')) {
    openModal('modal-backup-reminder');
  } else {
    toast('Download a ZIP to keep a backup of your website.', 'info');
  }
}

function setSaveStatus(state, text = '') {
  _saveState = state;
  const el = document.getElementById('save-status');
  if (!el) return;
  el.dataset.state = state;
  el.textContent = text || (state === 'dirty' ? 'Unsaved changes' : state === 'saving' ? 'Saving...' : state === 'error' ? 'Save failed' : 'Saved in this browser');
}

function markDirty() {
  if (builderSelection.fileGroup || builderSelection.layerGroup) builderSelection.clear();
  liveSource.schedule();
  if (_saveState !== 'saving') setSaveStatus('dirty');
  maybeShowZipBackupReminder();
}

function _snapshot() {
  return JSON.stringify({
    pages:     _projectData.pages,
    sectionPresets: _projectData.sectionPresets,
    sourceFiles: _projectData.sourceFiles,
    brand: _projectData.brand,
    name: _projectData.name,
    brandName: _projectData.brandName,
    globalCSS: _projectData.globalCSS,
    globalJS:  _projectData.globalJS,
    meta:      _projectData.meta,
    navbars:   _projectData.navbars,
    logo:      _projectData.logo,
    favicons:  _projectData.favicons,
    siteTheme: _projectData.siteTheme,
    styleSystem: _projectData.styleSystem,
  });
}

function _restore(snap) {
  const s = JSON.parse(snap);
  _projectData.pages     = s.pages;
  _projectData.sectionPresets = s.sectionPresets;
  _projectData.sourceFiles = s.sourceFiles;
  STATE.currentPageIndex = Math.min(STATE.currentPageIndex, s.pages.length - 1);
  refreshDesignRecipes();
  if (s.brand) _projectData.brand = s.brand;
  if (s.name) _projectData.name = s.name;
  if (s.brandName) _projectData.brandName = s.brandName;
  _projectData.globalCSS = s.globalCSS;
  _projectData.globalJS  = s.globalJS;
  _projectData.meta      = s.meta;
  _projectData.navbars   = s.navbars || {};
  _projectData.logo      = s.logo || { src: '', alt: _projectData.brandName || _projectData.name || 'Logo' };
  _projectData.favicons  = Array.isArray(s.favicons) ? s.favicons : [];
  _projectData.siteTheme = s.siteTheme || 'light';
  _projectData.styleSystem = normalizeStyleSystem(s.styleSystem);
}

function clearBuilderSelection() {
  builderSelection.reset();
  activeLayer = null;
  STATE.selectedBlockId = null;
  STATE.selectedColumn = null;
  STATE.pendingScrollBlockId = null;
  STATE.pendingScrollColumn = null;
}

function pushUndo() {
  _undoStack.push(_snapshot());
  if (_undoStack.length > UNDO_LIMIT) _undoStack.shift();
  _redoStack = [];
  _updateUndoUI();
  markDirty();
}

// Debounced version for high-frequency inputs (typing in a field)
function pushUndoDebounced() {
  markDirty();
  if (_undoPending) return;
  _undoPending = true;
  pushUndo();
  clearTimeout(undoTimer);
  undoTimer=setTimeout(() => { _undoPending = false; }, 600);
}

function undo() {
  _undoPending = false;
  if (!_undoStack.length) return;
  _redoStack.push(_snapshot());
  restoreHistory(_undoStack.pop());
  toast('Undone', 'info');
}

function redo() {
  _undoPending = false;
  if (!_redoStack.length) return;
  _undoStack.push(_snapshot());
  restoreHistory(_redoStack.pop());
  toast('Redone', 'info');
}

function restoreHistory(snapshot) {
  const inspector=liveSource.enabled && rememberInspector();
  _restore(snapshot);
  clearBuilderSelection();
  setProjectIdInUrl(STATE.currentProjectId, STATE.currentPageIndex);
  renderCanvas();
  renderLayoutList();
  svgDrawing.restore();
  if (liveSource.enabled) liveSource.restore(inspector);
  else renderProps();
  renderTemplatesSection();
  _updateUndoUI();
  markDirty();
}

function _updateUndoUI() {
  const canUndo = _undoStack.length > 0;
  const canRedo = _redoStack.length > 0;
  const u = document.getElementById('btn-undo');
  const r = document.getElementById('btn-redo');
  if (u) u.disabled = !canUndo;
  if (r) r.disabled = !canRedo;
}

// Clear stacks when a new project is opened
function _resetUndo() { _undoPending = false; _undoStack = []; _redoStack = []; _updateUndoUI(); }

// ============================================================
// STORAGE
// ============================================================
const LS = {
  PREFIX: 'fw_',
  get(k) { try { return JSON.parse(localStorage.getItem(this.PREFIX+k)); } catch(e) { return null; } },
  set(k,v) { localStorage.setItem(this.PREFIX+k, JSON.stringify(v)); },
  del(k) { localStorage.removeItem(this.PREFIX+k); },
  keys() { return Object.keys(localStorage).filter(k=>k.startsWith(this.PREFIX)).map(k=>k.slice(this.PREFIX.length)); }
};

function applyBuilderLightAppearance() {
  document.body.classList.add('builder-light');
  document.documentElement.dataset.theme = 'light';
  document.documentElement.style.colorScheme = 'only light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#f5efe0');
  try {
    localStorage.removeItem('fw_builderTheme');
    localStorage.removeItem('fw_site_theme');
  } catch (e) {}
}

// Keep the original storage keys. The preview fills the remaining width.
const panelWidths = {
  left: {min:180, initial:220},
  right: {min:220, initial:350},
  preview: {min:268}
};
// "left" and "right" identify the two tools, independent of their location.
const panelOrders = [
  'left preview right', 'left right preview', 'right left preview',
  'right preview left', 'preview left right', 'preview right left'
];
function labelPanelOrders(labels) {
  const select = document.getElementById('panel-order');
  const names = {...labels,preview:'Preview'};
  for (const [index,order] of panelOrders.entries()) {
    if (!select.options[index]) select.add(new Option());
    const option = select.options[index];
    option.value = order;
    option.textContent = order.split(' ').map(key=>names[key]).join(' / ');
  }
}
function getBuilderPanelState() {
  const saved = LS.get('builderPanelState') || {};
  const width = side => Math.max(panelWidths[side].min,Number.parseInt(saved[side+'Width'],10) || panelWidths[side].initial);
  return {
    order: panelOrders.includes(saved.order) ? saved.order : panelOrders[0],
    leftCollapsed: !!saved.leftCollapsed,
    rightCollapsed: !!saved.rightCollapsed,
    leftWidth: width('left'),
    rightWidth: width('right')
  };
}
function resetBuilderPanels() {
  setBuilderPanelState({
    order:panelOrders[0], leftCollapsed:false, rightCollapsed:false,
    leftWidth:panelWidths.left.initial, rightWidth:panelWidths.right.initial
  });
  document.querySelector('.builder-tools summary').focus();
}
function arrangeBuilderPanels(layout,order) {
  if (layout.dataset.order===order) return;
  layout.dataset.order = order;
  document.getElementById('panel-order').value = order;
  const preview = layout.querySelector('.editor-preview');
  // Match reading and keyboard order without ever disconnecting the live iframe.
  let anchor = null;
  for (const side of order.split(' ').reverse()) {
    if (side==='preview') {
      anchor = preview;
      continue;
    }
    const rail = layout.querySelector(`.panel-restore-btn[data-panel="${side}"]`);
    const panel = document.getElementById(rail.getAttribute('aria-controls'));
    for (const node of [panel,rail]) {
      if (node.nextElementSibling!==anchor) {
        if (layout.moveBefore) layout.moveBefore(node,anchor);
        else layout.insertBefore(node,anchor);
      }
      anchor = node;
    }
    const after = order.indexOf(side)>order.indexOf('preview');
    const position = ['left','middle','right'][order.split(' ').indexOf(side)];
    const handle = panel.querySelector('.panel-resize-handle');
    rail.dataset.edge = handle.dataset.edge = after ? 'left' : 'right';
    handle.setAttribute('aria-label','Resize '+position+' panel');
    const collapse = panel.querySelector('.panel-collapse-btn');
    collapse.textContent = after ? '›' : '‹';
    collapse.title = 'Collapse '+position+' panel';
    collapse.setAttribute('aria-label',collapse.title);
  }
}
function applyBuilderPanelState(state = getBuilderPanelState()) {
  const layout = document.getElementById('mode-visual');
  if (!layout) return;
  arrangeBuilderPanels(layout,state.order);
  const gap = parseFloat(getComputedStyle(layout).columnGap) || 0;
  let available = (layout.clientWidth || window.innerWidth) - panelWidths.preview.min - 2*gap;
  // Allocate from the outside in. When Preview is centered each tool
  // has its own divider and cannot take space from the opposite tool.
  const order = state.order.split(' ');
  const split = order[1]==='preview';
  const sides = order.filter(side=>side!=='preview');
  if (order[0]==='preview') sides.reverse();
  const widths = {};
  for (const side of sides) {
    if (state[side+'Collapsed']) available -= 36;
  }
  for (const side of sides) {
    const other = side==='left' ? 'right' : 'left';
    const reserve = widths[other] ?? (state[other+'Collapsed'] ? 0 : panelWidths[other].min);
    widths[side] = state[side+'Collapsed'] ? 0 : Math.max(panelWidths[side].min,Math.min(available-reserve,Math.round(state[side+'Width'])));
  }
  for (const [index,side] of sides.entries()) {
    const other = sides[1-index];
    const collapsed = state[side+'Collapsed'];
    layout.classList.toggle('panel-'+side+'-collapsed',collapsed);
    const handle = layout.querySelector(`.panel-resize-handle[data-panel="${side}"]`);
    handle.parentElement.querySelector('.panel-collapse-btn').setAttribute('aria-expanded',String(!collapsed));
    const coupled = !split && index===0 && !state[other+'Collapsed'];
    handle.dataset.neighbor = coupled ? other : '';
    const min = panelWidths[side].min;
    const max = Math.max(min,available - (coupled ? panelWidths[other].min : widths[other]));
    const size = widths[side] || min;
    layout.style.setProperty('--builder-'+side+'-width',size+'px');
    handle.setAttribute('aria-valuemin',String(min));
    handle.setAttribute('aria-valuemax',String(max));
    handle.setAttribute('aria-valuenow',String(size));
    handle.setAttribute('aria-valuetext',size+' pixels');
  }
}

function setBuilderPanelState(nextState) {
  const state = {
    ...getBuilderPanelState(),
    ...nextState
  };
  LS.set('builderPanelState', state);
  applyBuilderPanelState(state);
}

function toggleBuilderPanel(panel, forceCollapsed) {
  const state = getBuilderPanelState();
  const trigger = document.activeElement;
  if (panel === 'left') {
    setBuilderPanelState({
      leftCollapsed: typeof forceCollapsed === 'boolean' ? forceCollapsed : !state.leftCollapsed
    });
  }
  if (panel === 'right') {
    setBuilderPanelState({
      rightCollapsed: typeof forceCollapsed === 'boolean' ? forceCollapsed : !state.rightCollapsed
    });
  }
  if (trigger?.matches('.panel-collapse-btn, .panel-restore-btn')) {
    const collapsed = getBuilderPanelState()[panel + 'Collapsed'];
    const selector = collapsed ? `.panel-restore-btn[data-panel="${panel}"]` : `.editor-${panel === 'left' ? 'left' : 'middle'} .panel-collapse-btn`;
    document.querySelector(selector)?.focus();
  }
}

function toggleCanvasFocusMode() {
  const state = getBuilderPanelState();
  const focused = state.leftCollapsed && state.rightCollapsed;
  setBuilderPanelState({
    leftCollapsed: !focused,
    rightCollapsed: !focused
  });
}

function getCanvasToolbarSettings() {
  const saved = LS.get('canvasToolbarSettings') || {};
  return {
    blockControls: saved.blockControls !== false,
    contextToolbar: saved.contextToolbar !== false
  };
}

function setCanvasToolbarSettings(nextState = {}) {
  const current = getCanvasToolbarSettings();
  const next = {
    ...current,
    ...nextState
  };
  LS.set('canvasToolbarSettings', next);
  syncCanvasToolbarButtons(next);
  if (typeof syncCanvasToolbarSettingsForm === 'function') syncCanvasToolbarSettingsForm(next);
  if (typeof renderCanvas === 'function' && STATE.currentProjectId) renderCanvas();
}

function syncCanvasToolbarButtons(settings = getCanvasToolbarSettings()) {
  const blockControlsBtn = document.getElementById('btn-toggle-block-controls');
  const contextToolbarBtn = document.getElementById('btn-toggle-context-toolbar');
  if (blockControlsBtn) {
    blockControlsBtn.classList.toggle('active', !!settings.blockControls);
    blockControlsBtn.setAttribute('aria-pressed', settings.blockControls ? 'true' : 'false');
  }
  if (contextToolbarBtn) {
    contextToolbarBtn.classList.toggle('active', !!settings.contextToolbar);
    contextToolbarBtn.setAttribute('aria-pressed', settings.contextToolbar ? 'true' : 'false');
  }
}

function toggleCanvasToolbarSetting(key) {
  const current = getCanvasToolbarSettings();
  setCanvasToolbarSettings({ [key]: !current[key] });
}

function initBuilderPanelResizers() {
  const layout = document.getElementById('mode-visual');
  if (!layout || layout.dataset.resizersReady) return;
  layout.dataset.resizersReady = 'true';
  // Fit saved widths to a smaller window without overwriting the user's defaults.
  new ResizeObserver(()=>applyBuilderPanelState()).observe(layout);
  for (const handle of layout.querySelectorAll('.panel-resize-handle')) {
    const side = handle.dataset.panel;
    const key = side+'Width';
    function measure() {
      const width = handle.parentElement.offsetWidth;
      const direction = handle.dataset.edge==='left' ? -1 : 1;
      const neighbor = handle.dataset.neighbor;
      const adjacent = neighbor && layout.querySelector(`.panel-resize-handle[data-panel="${neighbor}"]`).parentElement.offsetWidth;
      const min = Number(handle.getAttribute('aria-valuemin'));
      const max = Number(handle.getAttribute('aria-valuemax'));
      return {width,direction,resize(value) {
        const next = Math.max(min,Math.min(Math.round(value),max));
        const changes = {[key]:next};
        if (neighbor) {
          changes[neighbor+'Width'] = Math.max(panelWidths[neighbor].min,adjacent+width-next);
        }
        return changes;
      }};
    }
    handle.addEventListener('pointerdown',event=>{
      if (event.button!==0 || !event.isPrimary || isMobile()) return;
      event.preventDefault();
      const {width,direction,resize} = measure();
      const start = event.clientX;
      const state = getBuilderPanelState();
      handle.setPointerCapture(event.pointerId);
      document.body.classList.add('panel-resizing');
      handle.onpointermove = move=>{
        if (move.pointerId===event.pointerId) applyBuilderPanelState({...state,...resize(width+direction*(move.clientX-start))});
      };
      const end = up=>{
        if (up.pointerId!==event.pointerId) return;
        document.body.classList.remove('panel-resizing');
        handle.onpointermove = handle.onpointerup = handle.onlostpointercapture = null;
        if (up.type==='pointerup') setBuilderPanelState(resize(width+direction*(up.clientX-start)));
        else applyBuilderPanelState(state);
      };
      handle.onpointerup = handle.onlostpointercapture = end;
    });
    handle.addEventListener('keydown',event=>{
      const {width,direction,resize} = measure();
      const step = direction*(event.shiftKey ? 50 : 10);
      const sizes = {ArrowLeft:width-step,ArrowRight:width+step,Home:0,End:Infinity};
      if (!Object.hasOwn(sizes,event.key)) return;
      event.preventDefault();
      setBuilderPanelState(resize(sizes[event.key]));
    });
    handle.ondblclick = ()=>setBuilderPanelState({[key]:panelWidths[side].initial});
  }
}

function getProjectIdFromUrl() {
  try {
    return new URL(window.location.href).searchParams.get(BUILDER_PROJECT_QUERY_PARAM);
  } catch(e) {
    return null;
  }
}

function getPageIndexFromUrl(maxPages = 1) {
  try {
    const value = new URL(window.location.href).searchParams.get(BUILDER_PAGE_QUERY_PARAM);
    const index = Number.parseInt(value, 10);
    if (!Number.isFinite(index)) return 0;
    return Math.min(Math.max(index, 0), Math.max(maxPages - 1, 0));
  } catch(e) {
    return 0;
  }
}

function getBuilderSelectionFromUrl() {
  try {
    const params = new URL(window.location.href).searchParams;
    const blockId = params.get(BUILDER_BLOCK_QUERY_PARAM);
    if (blockId) return { type: 'block', id: blockId };
    const columnValue = params.get(BUILDER_COLUMN_QUERY_PARAM);
    if (columnValue) {
      const [parentId, indexValue] = columnValue.split(':');
      const index = Number.parseInt(indexValue, 10);
      if (parentId && Number.isFinite(index)) return { type: 'column', parentId, index };
    }
  } catch(e) {}
  return null;
}

function applyBuilderSelectionFromUrl(selection) {
  if (!selection) return;
  if (selection.type === 'block' && findBlockById(selection.id)) {
    STATE.selectedBlockId = selection.id;
    STATE.selectedColumn = null;
    STATE.pendingScrollBlockId = selection.id;
    return;
  }
  if (selection.type === 'column') {
    const block = findBlockById(selection.parentId);
    if (block && Array.isArray(block.props?.columns) && Array.isArray(block.props.columns[selection.index])) {
      STATE.selectedBlockId = null;
      STATE.selectedColumn = { parentId: selection.parentId, index: selection.index };
      STATE.pendingScrollColumn = { parentId: selection.parentId, index: selection.index };
    }
  }
}

function setProjectIdInUrl(projectId, pageIndex = STATE.currentPageIndex) {
  if (!window.history || !projectId) return;
  const url = new URL(window.location.href);
  url.searchParams.set(BUILDER_PROJECT_QUERY_PARAM, projectId);
  url.searchParams.set(BUILDER_PAGE_QUERY_PARAM, String(Math.max(Number(pageIndex) || 0, 0)));
  url.searchParams.delete(BUILDER_BLOCK_QUERY_PARAM);
  url.searchParams.delete(BUILDER_COLUMN_QUERY_PARAM);
  if (STATE.selectedBlockId) {
    url.searchParams.set(BUILDER_BLOCK_QUERY_PARAM, STATE.selectedBlockId);
  } else if (STATE.selectedColumn) {
    url.searchParams.set(BUILDER_COLUMN_QUERY_PARAM, `${STATE.selectedColumn.parentId}:${STATE.selectedColumn.index}`);
  }
  window.history.replaceState({ view: 'editor', projectId, pageIndex }, '', url);
}

function clearProjectIdFromUrl() {
  if (!window.history) return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has(BUILDER_PROJECT_QUERY_PARAM) && !url.searchParams.has(BUILDER_PAGE_QUERY_PARAM)) return;
  url.searchParams.delete(BUILDER_PROJECT_QUERY_PARAM);
  url.searchParams.delete(BUILDER_PAGE_QUERY_PARAM);
  url.searchParams.delete(BUILDER_BLOCK_QUERY_PARAM);
  url.searchParams.delete(BUILDER_COLUMN_QUERY_PARAM);
  window.history.replaceState({ view: 'dashboard' }, '', url);
}

function restoreProjectFromUrl() {
  const projectId = getProjectIdFromUrl();
  if (!projectId) return false;
  const exists = (projectId.startsWith('component-') || STATE.projects.some(project => project.id === projectId)) && !!LS.get('proj_' + projectId);
  if (!exists) {
    clearProjectIdFromUrl();
    toast('That saved website could not be found in this browser.', 'error');
    return false;
  }
  const projectData = LS.get('proj_' + projectId);
  openEditor(projectId, {
    pageIndex: getPageIndexFromUrl(projectData?.pages?.length || 1),
    selection: getBuilderSelectionFromUrl()
  });
  return true;
}

function normalizeImportedContactFormConfig(config = {}) {
  const allowedTypes = ['text', 'email', 'tel', 'number', 'date', 'select', 'textarea'];
  const rawFields = Array.isArray(config.fields) && config.fields.length ? config.fields : [
    { id: 'name', label: 'Full Name', type: 'text', required: true, placeholder: 'Your name' },
    { id: 'email', label: 'Email Address', type: 'email', required: true, placeholder: 'your@email.com' },
    { id: 'message', label: 'Message', type: 'textarea', required: false, placeholder: 'How can we help?', rows: 5 }
  ];
  return {
    id: `form_${Date.now()}`,
    name: String(config.name || config.title || 'Imported Contact Form'),
    title: String(config.title || 'Contact Us'),
    introText: String(config.introText || ''),
    mailtoEmail: String(config.mailtoEmail || ''),
    subjectTemplate: String(config.subjectTemplate || 'New message from {{name}}'),
    submitText: String(config.submitText || 'Send Message'),
    successTitle: String(config.successTitle || 'Thank you for reaching out!'),
    successMessage: String(config.successMessage || ''),
    fields: rawFields.map((field, index) => {
      const type = allowedTypes.includes(field.type) ? field.type : 'text';
      return {
        id: String(field.id || field.name || `field_${index + 1}`).trim().replace(/[^a-zA-Z0-9_-]/g, '_') || `field_${index + 1}`,
        label: String(field.label || `Field ${index + 1}`),
        type,
        required: Boolean(field.required),
        placeholder: String(field.placeholder || ''),
        defaultValue: String(field.defaultValue || ''),
        options: Array.isArray(field.options)
          ? field.options.map(option => String(option))
          : String(field.options || '').split('\n').map(option => option.trim()).filter(Boolean),
        rows: Math.max(2, Math.min(12, Number(field.rows || 5)))
      };
    })
  };
}

function importContactFormFromUrlParam() {
  let url;
  try {
    url = new URL(window.location.href);
  } catch (error) {
    return;
  }
  const rawConfig = url.searchParams.get(BUILDER_CONTACT_FORM_QUERY_PARAM);
  if (!rawConfig) return;
  url.searchParams.delete(BUILDER_CONTACT_FORM_QUERY_PARAM);
  window.history.replaceState(window.history.state || {}, '', url);
  try {
    const imported = normalizeImportedContactFormConfig(JSON.parse(rawConfig));
    const saved = JSON.parse(localStorage.getItem('fw_mailto_form_builder_forms') || '[]');
    const forms = Array.isArray(saved) ? saved : [];
    forms.unshift(imported);
    localStorage.setItem('fw_mailto_form_builder_forms', JSON.stringify(forms.slice(0, 40)));
    toast('Contact form imported into the builder library.', 'success');
  } catch (error) {
    toast('Contact form import link was invalid.', 'error');
  }
}

// ============================================================
// PRO TIER SYSTEM
// ============================================================

// Pro token validation API endpoint
const PRO_API_URL = `${window.location.origin}/api/validate-token`;

// Check if user has Pro tier unlocked
function isProUnlocked() {
  const token = localStorage.getItem('fw_pro_token');
  return token && token.length > 0;
}

// Get the stored pro token
function getProToken() {
  return localStorage.getItem('fw_pro_token') || null;
}

// Store pro token locally
function activateProToken(token) {
  if (!token || token.length < 20) {
    toast('Invalid token format', 'error');
    return false;
  }
  localStorage.setItem('fw_pro_token', token);
  localStorage.setItem('fw_pro_activated_at', new Date().toISOString());
  toast('Pro unlocked! ✓', 'success');
  location.reload();
  return true;
}

// Validate token with API (optional - for security)
async function validateProTokenWithAPI(token) {
  try {
    const response = await fetch(PRO_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    });
    const data = await response.json();
    return data.valid === true;
  } catch (error) {
    console.error('Token validation error:', error);
    // Fall back to local validation if API is down
    return true;
  }
}

// Show pro upsell modal for a feature
function showProUpsell(featureName, featureDescription) {
  const modal = document.createElement('dialog');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal" style="width: 420px;">
      <div>
        <h2 class="modal-title">Pro Feature</h2>
        <p style="color: var(--text2); font-size: 14px; margin: 0;">${featureDescription}</p>
      </div>

      <div style="background: var(--bg3); border-radius: 8px; padding: 16px; margin-bottom: 20px;">
        <p style="margin: 0; color: var(--text); font-weight: 600; margin-bottom: 8px;">Get Pro Today</p>
        <p style="margin: 0; color: var(--text2); font-size: 13px;">Unlock all premium features for a one-time fee of $9.99</p>
      </div>

      <div class="modal-actions">
        <button class="btn btn-primary" onclick="window.open('https://funweb.dev/pricing/', '_blank'); this.closest('dialog').close();">
          Buy Pro
        </button>
        <button class="btn btn-secondary" onclick="this.closest('dialog').close(); showPromoCodeModal();">
          Use Promo Code
        </button>
        <button class="btn btn-secondary" onclick="this.closest('dialog').close();">
          Cancel
        </button>
      </div>
    </div>
  `;
  openTemporaryDialog(modal);
}

function showWhyGoProModal() {
  const modal = document.createElement('dialog');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal" style="width: 500px;">
      <h2 class="modal-title">Why Go Pro?</h2>
      <p style="color: var(--text2); line-height: 1.55; margin-bottom: 16px;">
        Pro is for people who use the builder as a real workflow, not just a quick export tool.
      </p>
      <div style="display: grid; gap: 10px; margin-bottom: 18px;">
        <div style="background: var(--bg3); border: 1px solid var(--border); border-radius: 8px; padding: 12px;">
          <strong>Direct deploys</strong>
          <p style="color: var(--text2); margin: 4px 0 0; font-size: 13px; line-height: 1.45;">Publish to Cloudflare Pages or upload files to a GitHub repository directly from the builder.</p>
        </div>
        <div style="background: var(--bg3); border: 1px solid var(--border); border-radius: 8px; padding: 12px;">
          <strong>Reusable libraries</strong>
          <p style="color: var(--text2); margin: 4px 0 0; font-size: 13px; line-height: 1.45;">Save custom blocks and full website templates so repeated client or business sites start faster.</p>
        </div>
        <div style="background: var(--bg3); border: 1px solid var(--border); border-radius: 8px; padding: 12px;">
          <strong>Keep ownership</strong>
          <p style="color: var(--text2); margin: 4px 0 0; font-size: 13px; line-height: 1.45;">ZIP export stays free, but Pro removes more of the repetitive publishing and reuse work.</p>
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-secondary" onclick="this.closest('dialog').close();">Close</button>
        <button class="btn btn-primary" onclick="this.closest('dialog').close(); showProTokenModal();">Unlock Pro</button>
      </div>
    </div>
  `;
  openTemporaryDialog(modal);
}

// Show modal for entering pro token or promo code
function showProTokenModal() {
  const modal = document.createElement('dialog');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal" style="width: 420px;">
      <h2 class="modal-title">Unlock Pro Features</h2>
      <p style="color: var(--text2); margin-bottom: 20px;">
        Choose how to unlock premium features.
      </p>

      <div style="display: flex; gap: 8px; margin-bottom: 20px;">
        <button class="btn btn-secondary" id="tab-token" style="flex: 1;" onclick="switchToTokenTab()">Enter Token</button>
        <button class="btn btn-secondary" id="tab-promo" style="flex: 1;" onclick="switchToPromoTab()">Use Promo Code</button>
      </div>

      <div id="token-section">
        <input
          type="text"
          id="pro-token-input"
          class="input"
          placeholder="Paste your Pro token here..."
          style="margin-bottom: 16px; font-family: monospace; font-size: 12px;"
        />

        <p style="color: var(--text2); font-size: 12px; margin-bottom: 16px;">
          Don't have a token? <a href="https://funweb.dev/pricing/" target="_blank" rel="noopener" style="color: var(--green); text-decoration: underline; cursor: pointer;">Buy Pro for $9.99</a>
        </p>
      </div>

      <div id="promo-section" style="display: none;">
        <input
          type="email"
          id="promo-email-input"
          class="input"
          placeholder="Your email address"
          style="margin-bottom: 12px;"
        />

        <input
          type="text"
          id="promo-code-input"
          class="input"
          placeholder="Promo code"
          style="margin-bottom: 16px;"
        />

        <p style="color: var(--text2); font-size: 12px; margin-bottom: 16px;">
          Don't have a promo code? <a href="https://funweb.dev/pricing/" target="_blank" rel="noopener" style="color: var(--green); text-decoration: underline; cursor: pointer;">Buy Pro for $9.99</a>
        </p>

        <div
          id="promo-result"
          style="display:none; white-space:pre-wrap; background: var(--bg3); border-radius: 8px; padding: 12px; margin-bottom: 16px; font-size: 12px; color: var(--text);"
        ></div>
      </div>

      <div class="modal-actions">
        <button class="btn btn-secondary" onclick="this.closest('dialog').close();">
          Cancel
        </button>
        <button class="btn btn-primary" id="unlock-btn" onclick="confirmProToken();">
          Unlock Pro
        </button>
      </div>
    </div>
  `;
  openTemporaryDialog(modal);
  document.getElementById('pro-token-input').focus();
  // Set initial state
  document.getElementById('tab-token').className = 'btn btn-primary';
  document.getElementById('tab-promo').className = 'btn btn-secondary';
  document.getElementById('unlock-btn').onclick = () => confirmProToken();
  document.getElementById('unlock-btn').textContent = 'Unlock Pro';
}

// Confirm pro token entry
async function confirmProToken() {
  const token = document.getElementById('pro-token-input').value.trim();

  if (!token || token.length < 20) {
    toast('Invalid token format', 'error');
    return;
  }

  try {
    // Validate token with API
    const isValid = await validateProTokenWithAPI(token);

    if (isValid) {
      activateProToken(token);
    } else {
      toast('Invalid or expired token', 'error');
    }
  } catch (error) {
    console.error('Error validating token:', error);
    toast('Error validating token', 'error');
  }
}

// Switch to token tab
function switchToTokenTab() {
  document.getElementById('token-section').style.display = 'block';
  document.getElementById('promo-section').style.display = 'none';
  document.getElementById('tab-token').className = 'btn btn-primary';
  document.getElementById('tab-promo').className = 'btn btn-secondary';
  document.getElementById('unlock-btn').onclick = () => confirmProToken();
  document.getElementById('unlock-btn').textContent = 'Unlock Pro';
  document.getElementById('pro-token-input').focus();
}

// Switch to promo tab
function switchToPromoTab() {
  document.getElementById('token-section').style.display = 'none';
  document.getElementById('promo-section').style.display = 'block';
  document.getElementById('tab-token').className = 'btn btn-secondary';
  document.getElementById('tab-promo').className = 'btn btn-primary';
  document.getElementById('unlock-btn').onclick = () => confirmPromoCode();
  document.getElementById('unlock-btn').textContent = 'Get Free Pro';
  document.getElementById('promo-email-input').focus();
}

// Show modal for entering promo code
function showPromoCodeModal() {
  showProTokenModal();
  setTimeout(() => switchToPromoTab(), 100);
}

function renderPromoResult(message, isError = false) {
  const el = document.getElementById('promo-result');
  if (!el) return;
  el.style.display = 'block';
  el.style.border = isError ? '1px solid #ef4444' : '1px solid #4ade80';
  el.textContent = message;
}

// Confirm promo code entry
async function confirmPromoCode() {
  const email = document.getElementById('promo-email-input').value.trim();
  const code = document.getElementById('promo-code-input').value.trim();

  if (!email || !code) {
    toast('Please fill in all fields', 'error');
    return;
  }

  try {
    const response = await fetch('/api/free-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code })
    });

    const result = await response.json();
    if (response.ok) {
      const lines = [
        'Promo code accepted.',
        `Email sent: ${result.emailSent ? 'yes' : 'no'}`
      ];
      if (result.emailError) lines.push(`Email error: ${result.emailError}`);
      lines.push('', result.emailSent
        ? 'Check your email for your Pro token, then paste it into "Enter Token".'
        : 'The token was not shown here. Use a valid email and try again so it can be delivered by email.');
      renderPromoResult(lines.join('\n'), !result.emailSent);

      document.getElementById('tab-token').className = 'btn btn-primary';
      document.getElementById('tab-promo').className = 'btn btn-secondary';
      toast(result.emailSent ? 'Promo code worked. Check your email for the token.' : 'Promo code worked, but email did not send.', result.emailSent ? 'success' : 'error');
    } else {
      renderPromoResult(result.error || 'Invalid promo code', true);
      toast(result.error || 'Invalid promo code', 'error');
    }
  } catch (error) {
    console.error('Promo code error:', error);
    renderPromoResult('Network error. Please try again.', true);
    toast('Network error. Please try again.', 'error');
  }
}

// ============================================================
// PRO-GATED FEATURES
// ============================================================

// Wrap upload custom blocks with pro check
const originalImportLibraryPack = window.importLibraryPack;
window.importLibraryPack = async function(input) {
  if (!isProUnlocked()) {
    showProUpsell(
      'Custom Blocks Library',
      'Import custom block packs to expand your builder capabilities.'
    );
    return;
  }
  return originalImportLibraryPack.call(this, input);
};

// Button click handler for import library (with pro check)
function clickImportLibrary() {
  if (!isProUnlocked()) {
    showProUpsell(
      'Custom Blocks & Templates Library',
      'Import and create custom blocks and templates with Pro tier.'
    );
    return;
  }
  document.getElementById('library-import-input').click();
}

// Button handler for save template (with pro check)
function checkProThenSaveTemplate() {
  if (!isProUnlocked()) {
    showProUpsell(
      'Save Custom Templates',
      'Save the current page as a reusable template with Pro tier.'
    );
    return;
  }
  saveCurrentPageAsLibraryTemplate();
}

// Button handler for save block (with pro check)
function checkProThenSaveBlock() {
  if (!isProUnlocked()) {
    showProUpsell(
      'Save Custom Blocks',
      'Save selected blocks as reusable components with Pro tier.'
    );
    return;
  }
  saveSelectedBlockToLibrary();
}

// Button handler for export bundle (with pro check)
function checkProThenExportBundle() {
  if (!isProUnlocked()) {
    showProUpsell(
      'Export Library Bundle',
      'Export your custom blocks and templates with Pro tier.'
    );
    return;
  }
  exportLibraryBundle();
}

function checkProThenDeploy() {
  if (!isProUnlocked()) {
    showProUpsell(
      'Deploy Website',
      'With Pro, publish to Cloudflare Pages or upload files to a GitHub repository. ZIP export stays free for all users.'
    );
    return false;
  }
  return true;
}

// Wrap upload images with pro check (if image uploads should be pro)
// Uncomment below if you want to gate image uploads
// const originalUploadImages = window.uploadImages;
// window.uploadImages = function(input) {
//   if (!isProUnlocked()) {
//     showProUpsell('Upload Images', 'Upload and manage custom images for your sites.');
//     return;
//   }
//   return originalUploadImages.call(this, input);
// };

// Initialize pro features on load
function initProFeatures() {
  const isPro = isProUnlocked();
  const unlockProBtn = document.getElementById('btn-unlock-pro');
  if (unlockProBtn) unlockProBtn.style.display = isPro ? 'none' : 'inline-flex';

  const settingsBtn = document.getElementById('btn-settings');
  if (settingsBtn) {
    settingsBtn.style.display = isPro ? 'inline-flex' : 'none';
  }

  const deployDesktopBtn = document.getElementById('btn-deploy-desktop');
  if (deployDesktopBtn && !isPro) {
    deployDesktopBtn.style.opacity = '0.7';
    deployDesktopBtn.title = 'Pro feature. ZIP export is still free.';
    deployDesktopBtn.textContent = 'Deploy';
  }

  const deployMobileBtn = document.getElementById('btn-deploy-mobile');
  if (deployMobileBtn && !isPro) {
    deployMobileBtn.style.opacity = '0.7';
    deployMobileBtn.title = 'Pro feature. ZIP export is still free.';
    deployMobileBtn.innerHTML = '◈ &nbsp;Deploy';
  }

  // Disable pro-only buttons for free users
  document.querySelectorAll('[data-pro-only]').forEach(button => {
    if (!isPro) {
      button.style.opacity = '0.5';
      button.style.cursor = 'not-allowed';
      button.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        showProUpsell(
          button.dataset.featureName || 'Pro Feature',
          button.dataset.featureDesc || 'This feature is only available in Pro tier.'
        );
      });
    }
  });

  // Update pro badge visibility
  const proBadges = document.querySelectorAll('.pro-badge');
  if (isPro) {
    proBadges.forEach(badge => badge.style.display = 'inline-block');
  }
}

function loadProjects() {
  STATE.projects = LS.get('projects') || [];
}
function saveProjectsMeta() {
  LS.set('projects', STATE.projects);
}
function getProjectData(id) {
  return normalizeProjectData(LS.get('proj_'+id) || createBlankProjectData('Untitled'));
}
function saveProjectData(id, data) {
  LS.set('proj_'+id, normalizeProjectData(data));
}

function normalizeProjectData(data) {
  if (!data) return createBlankProjectData('Untitled');
  data.siteTheme = 'light';
  data.styleSystem = normalizeStyleSystem(data.styleSystem);
  if (!Array.isArray(data.images)) data.images = [];
  data.images = data.images.map(img => {
    const next = Object.assign({}, img);
    if (!next.id) next.id = uid();
    if (!next.name) next.name = `${next.id}.jpg`;
    if (!next.type && next.dataURL) {
      const match = String(next.dataURL).match(/^data:([^;]+);/);
      next.type = match ? match[1] : 'image/jpeg';
    }
    return next;
  });
  if (!data.logo) data.logo = { src: '', alt: data.brandName || data.name || 'Logo' };
  if (!Array.isArray(data.favicons)) data.favicons = [];
  if (!Array.isArray(data.templates)) data.templates = [];
  if (!data.navbars) data.navbars = {};
  return data;
}

function normalizeLibraryData(data = {}) {
  const library = {
    pageTemplates: Array.isArray(data.pageTemplates) ? data.pageTemplates : [],
    blocks: Array.isArray(data.blocks) ? data.blocks : []
  };

  library.pageTemplates = library.pageTemplates
    .filter(item => item && item.projectData)
    .map(item => ({
      id: item.id || uid(),
      name: item.name || 'Custom Website Template',
      description: item.description || '',
      author: item.author || '',
      priceLabel: item.priceLabel || '',
      source: item.source || 'Imported',
      projectData: JSON.parse(JSON.stringify(item.projectData))
    }));

  library.blocks = library.blocks
    .filter(item => item && item.block)
    .map(item => ({
      id: item.id || uid(),
      name: item.name || 'Custom Block',
      description: item.description || '',
      category: item.category || 'Custom',
      author: item.author || '',
      priceLabel: item.priceLabel || '',
      source: item.source || 'Imported',
      block: JSON.parse(JSON.stringify(item.block))
    }));

  return library;
}

function getLibraryData() {
  return normalizeLibraryData(LS.get('library') || {});
}

function saveLibraryData(library) {
  LS.set('library', normalizeLibraryData(library));
}

function mergeLibraryData(nextLibrary) {
  const current = getLibraryData();
  const incoming = normalizeLibraryData(nextLibrary);
  const merged = {
    pageTemplates: [...current.pageTemplates],
    blocks: [...current.blocks]
  };

  incoming.pageTemplates.forEach(item => {
    const idx = merged.pageTemplates.findIndex(existing => existing.name === item.name);
    if (idx >= 0) merged.pageTemplates[idx] = item;
    else merged.pageTemplates.push(item);
  });

  incoming.blocks.forEach(item => {
    const idx = merged.blocks.findIndex(existing => existing.name === item.name);
    if (idx >= 0) merged.blocks[idx] = item;
    else merged.blocks.push(item);
  });

  saveLibraryData(merged);
  return merged;
}

// ============================================================
// PROJECT DATA STRUCTURE
// ============================================================
const BRAND_COLORS = [
  { key: 'pageBg',           label: 'Page Background',        cssVar: '--color-page-bg',           default: '#ffffff' },
  { key: 'sectionBg',        label: 'Section Background',     cssVar: '--color-section-bg',        default: '#f8f8f8' },
  { key: 'textDark',         label: 'Text (Dark)',            cssVar: '--color-text-dark',         default: '#111111' },
  { key: 'textMuted',        label: 'Text (Muted)',           cssVar: '--color-text-muted',        default: '#666666' },
  { key: 'textLight',        label: 'Text (Light)',           cssVar: '--color-text-light',        default: '#ffffff' },
  { key: 'accent',           label: 'Brand Accent',           cssVar: '--color-accent',            default: '#173ce6' },
  { key: 'accentText',       label: 'Accent Text',            cssVar: '--color-accent-text',       default: '#ffffff' },
  { key: 'btnPrimary',       label: 'Button Primary',         cssVar: '--color-btn-primary',       default: '#173ce6' },
  { key: 'btnPrimaryText',   label: 'Button Primary Text',    cssVar: '--color-btn-primary-text',  default: '#ffffff' },
  { key: 'btnSecondary',     label: 'Button Secondary',       cssVar: '--color-btn-secondary',     default: '#f0f0f0' },
  { key: 'btnSecondaryText', label: 'Button Secondary Text',  cssVar: '--color-btn-secondary-text',default: '#333333' },
  { key: 'navBg',            label: 'Navbar Background',      cssVar: '--color-nav-bg',            default: '#ffffff' },
  { key: 'footerBg',         label: 'Footer Background',      cssVar: '--color-footer-bg',         default: '#1a1a1a' },
  { key: 'border',           label: 'Border',                 cssVar: '--color-border',            default: '#e0e0e0' },
];

const STYLE_SYSTEM_FIELDS = [
  { key: 'fontFamily', label: 'Body Font Family', cssVar: '--site-font-family', default: "'Segoe UI', system-ui, sans-serif", type: 'text' },
  { key: 'bodySize', label: 'Body Text Size', cssVar: '--site-body-size', default: '16px', type: 'text' },
  { key: 'lineHeight', label: 'Line Height', cssVar: '--site-line-height', default: '1.6', type: 'text' },
  { key: 'headingFontFamily', label: 'Heading Font Family', cssVar: '--site-heading-font-family', default: 'inherit', type: 'text' },
  { key: 'headingScale', label: 'Heading Scale', cssVar: '--site-heading-scale', default: '1', type: 'range', min: '0.85', max: '1.25', step: '0.05' },
  { key: 'sectionPadding', label: 'Section Padding', cssVar: '--site-section-padding', default: '72px 20px', type: 'text' },
  { key: 'sectionWidth', label: 'Section Width', cssVar: '--site-section-width', default: '1100px', type: 'text' },
  { key: 'contentGap', label: 'Content Gap', cssVar: '--site-content-gap', default: '24px', type: 'text' },
  { key: 'buttonRadius', label: 'Button Radius', cssVar: '--site-button-radius', default: '6px', type: 'text' },
  { key: 'cardRadius', label: 'Card Radius', cssVar: '--site-card-radius', default: '8px', type: 'text' }
];

function defaultStyleSystem() {
  const out = {};
  STYLE_SYSTEM_FIELDS.forEach(field => { out[field.key] = field.default; });
  return out;
}

function normalizeStyleSystem(styleSystem = {}) {
  return Object.assign(defaultStyleSystem(), styleSystem || {});
}

let _brandContext = null;
let _projectNameContext = '';
let _canvasBodyResizeObserver = null;
let _lastCanvasHeight = 0;
const CANVAS_MIN_HEIGHT = 320;

// Plain pages use the same source-backed editing path as hand-written HTML.
function plainDocument(title) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escAttr(title)}</title>
</head>
<body>
</body>
</html>
`;
}
function newSitePage(data,name,slug) {
  const page={id:uid(),name,slug,blocks:[],meta:{}};
  if (data.projectType==='plain') page.codeHTML=plainDocument(name);
  return page;
}

function createBlankProjectData(name, setup = {}) {
  const brand = {};
  BRAND_COLORS.forEach(c => { brand[c.key] = c.default; });
  Object.assign(brand, setup.brand || {});
  const brandName = setup.brandName || name;
  return {
    name,
    brandName,
    siteTheme: 'light',
    styleSystem: normalizeStyleSystem(setup.styleSystem),
    globalCSS: `/* Global styles */\nbody { margin: 0; font-family: var(--site-font-family, 'Segoe UI', system-ui, sans-serif); font-size: var(--site-body-size, 16px); line-height: var(--site-line-height, 1.6); background: var(--color-page-bg, #ffffff); color: var(--color-text-dark, #111111); }\n* { box-sizing: border-box; }\nh1, h2, h3, h4 { font-family: var(--site-heading-font-family, inherit); }`,
    globalJS: `// Global scripts\n`,
    meta: { description: setup.description || '', keywords: '', author: setup.author || '', favicon: '', ogType: 'website', ogImage: '', twitterCard: 'summary_large_image' },
    brand,
    logo: { src: '', alt: brandName },
    favicons: [],
    images: [],
    templates: [],
    navbars: {},
    pages: [
      { id: uid(), name: 'Home', slug: 'index', blocks: [], meta: {} }
    ]
  };
}

// Keep example copy together so design review can recognize untouched text.
const starterExamples = {
  landing: {
    title:'Sunday sketch walk',
    intro:'A pencil, a pocket notebook and an hour by the sea. All drawing levels welcome.',
    action:'See the route',
    topics:[
      ['Meet at the pier','Find the blue sketchbooks by the pier entrance at 10 am. We’ll spend ten minutes drawing the same view.'],
      ['Follow the shoreline','Walk north together. Pick a moving subject and try drawing it without looking down at the page.'],
      ['Trade sketches','Back at the pier, compare the details each person noticed. Sharing is optional.']
    ]
  },
  portfolio: {
    title:'Paper studies',
    intro:'I make posters with cut paper and a photocopier. These are two experiments from the same sheet.',
    action:'Selected work',
    topics:[
      ['Fold / unfold','Eight folds, one cut. The creases left by the paper became the grid for a concert poster.'],
      ['Negative space','I kept the scraps from the first print. Rearranging the gaps between them gave me a second alphabet.']
    ]
  },
  blog: {
    title:'The color of a shadow',
    intro:'I took a blue pencil to the beach to draw the ocean. I used most of it on the sand.',
    topics:[
      ['A second look','At noon the sand looked almost white. Under the pier, each piling cast a long blue stripe. I held the pencil against the horizon and the water looked green.'],
      ['A little exercise','Pick a color before you go outside. Write down the first three places you see it. Then look for it in the shadows.']
    ]
  },
  docs: {
    title:'Make your first page',
    intro:'Start with a sentence. Turn it into a heading, then give it a color.',
    action:'Open the guide',
    topics:[
      ['Write a heading','Add a Heading 1 in Elements. Change the words in Properties. In Code, find the words between the opening and closing h1 tags.'],
      ['Give it a color','Select your heading and change its text color. In Code, look for the color property and change its value to blue. Check the result in Preview.']
    ]
  }
};

function applyTemplate(data, template) {
  if (!Object.hasOwn(starterExamples,template)) return data;
  const {title,intro,action,topics}=starterExamples[template];
  const {accent,pageBg,sectionBg,textDark}=data.brand;
  const editorial=template==='blog';
  const portfolio=template==='portfolio';
  const docs=template==='docs';
  const width=editorial ? '39rem' : '60rem';
  Object.assign(data.styleSystem,{
    sectionWidth:width, buttonRadius:'0px', bodySize:'18px',
    headingFontFamily:editorial ? 'Georgia, serif' : docs ? 'monospace' : 'system-ui, sans-serif'
  });
  const hero=mkBlock('hero',{
    heading:title, subheading:intro, align:'left', contentWidth:width,
    padding:editorial ? '3rem 24px 0' : 'clamp(3rem, 9vw, 9rem) 24px',
    bgColor:editorial || portfolio ? pageBg : accent,
    buttonText:action || '', buttonHref:docs ? 'getting-started.html' : '#work',
    btnBg:portfolio ? accent : pageBg, btnColor:portfolio ? pageBg : accent
  });
  if (editorial || portfolio) hero.brandLinks=portfolio ? {btnBg:'accent'} : {};
  const topic=([heading,copy])=>[
    mkBlock('heading',{text:heading,color:textDark}),
    mkBlock('text',{content:'<p>'+escapeHtml(copy)+'</p>',color:textDark})
  ];
  const body=portfolio
    ? mkBlock('columns2',{anchor:'work',bgColor:sectionBg,columns:topics.map(topic),padding:'3rem 0'})
    : mkBlock('section',{anchor:'work',bgColor:pageBg,maxWidth:'calc('+width+' + 48px)',
        padding:'2rem 0 4rem',blocks:topics.flatMap(topic)});
  data.pages[0].blocks=[mkBlock('nav'),hero];
  if (docs) {
    const page=newSitePage(data,'Getting started','getting-started');
    page.blocks=[mkBlock('nav'),mkBlock('heading',{level:'h1',text:page.name,color:textDark}),body];
    data.pages.push(page);
  } else data.pages[0].blocks.push(body);
  return data;
}

const SITE_BRIEF_RECIPES = {
  'local-service': {
    cta: 'Request Service',
    hero: 'Reliable local service without the stress',
    subheading: 'Clear communication, practical options, and professional work for customers in your service area.',
    pages: ['Home', 'Services', 'About', 'Contact'],
    features: ['Fast Response', 'Clear Pricing', 'Professional Work'],
  },
  saas: {
    cta: 'Start Free',
    hero: 'A simpler way to run your workflow',
    subheading: 'Launch a clear SaaS landing page with benefits, proof, pricing, and a direct call to action.',
    pages: ['Home', 'Features', 'Pricing', 'FAQ'],
    features: ['Save Time', 'Automate Repetitive Work', 'Measure Results'],
  },
  portfolio: {
    cta: 'View Work',
    hero: 'Selected work with a clear point of view',
    subheading: 'Show your best projects, explain your process, and make it easy for the right clients to reach out.',
    pages: ['Home', 'Work', 'About', 'Contact'],
    features: ['Case Studies', 'Creative Direction', 'Client Results'],
  },
  restaurant: {
    cta: 'Reserve a Table',
    hero: 'Memorable food, easy reservations, and local flavor',
    subheading: 'Give visitors the menu, atmosphere, location, and next step they need in seconds.',
    pages: ['Home', 'Menu', 'Reservations', 'Location'],
    features: ['Seasonal Menu', 'Private Events', 'Local Ingredients'],
  },
  ecommerce: {
    cta: 'Shop Now',
    hero: 'Products worth paying attention to',
    subheading: 'Introduce your product line with clear benefits, social proof, and a confident path to purchase.',
    pages: ['Home', 'Shop', 'Reviews', 'Contact'],
    features: ['Quality Materials', 'Easy Ordering', 'Helpful Support'],
  },
  nonprofit: {
    cta: 'Donate',
    hero: 'Make the mission clear and easy to support',
    subheading: 'Explain the cause, show the impact, and help supporters take meaningful action.',
    pages: ['Home', 'Mission', 'Impact', 'Donate'],
    features: ['Community Impact', 'Transparent Goals', 'Volunteer Support'],
  },
  custom: {
    cta: 'Get Started',
    hero: 'A clear website for your next idea',
    subheading: 'Start with a flexible structure, then customize the copy, pages, and design system.',
    pages: ['Home', 'About', 'Contact'],
    features: ['Clear Message', 'Flexible Sections', 'Simple Editing'],
  }
};

function slugFromPageName(name) {
  const slug = String(name || 'page').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return slug || 'page';
}

function tonePrefix(tone) {
  return {
    premium: 'Polished, confident, and focused on quality.',
    friendly: 'Approachable, helpful, and easy to understand.',
    bold: 'Direct, energetic, and built to stand out.',
    clear: 'Straightforward, practical, and easy to scan.'
  }[tone] || 'Straightforward, practical, and easy to scan.';
}

function applySiteBriefStarter(data, brief = {}) {
  const recipe = SITE_BRIEF_RECIPES[brief.businessType] || SITE_BRIEF_RECIPES.custom;
  const cta = brief.primaryCta || recipe.cta;
  const audience = brief.location ? ` for ${brief.location}` : '';
  const brandName = data.brandName || data.name || 'Your Brand';
  const actionPageName = recipe.pages.find(pageName => /contact|reserve|booking|donate|checkout|pricing/i.test(pageName)) || recipe.pages[recipe.pages.length - 1] || 'Contact';
  const actionHref = `${slugFromPageName(actionPageName)}.html`;
  const featureItems = recipe.features.map((title, index) => ({
    icon: ['ϟ', '✦', '◈'][index] || '✦',
    title,
    desc: `${tonePrefix(brief.tone)} Replace this with a specific proof point from ${brandName}.`
  }));

  data.meta.description = data.meta.description || `${brandName}: ${recipe.subheading}`;
  data.styleSystem = normalizeStyleSystem(Object.assign({}, data.styleSystem, {
    sectionWidth: '1120px',
    sectionPadding: '84px 24px',
    contentGap: '24px',
    buttonRadius: '0px',
    cardRadius: '0px'
  }));
  data.navbars = {
    main: {
      name: 'Main Navigation',
      brand: brandName,
      logoSrc: data.logo?.src || '',
      logoAlt: data.logo?.alt || brandName,
      logoHeight: '32px',
      showBrandText: true,
      bgColor: data.brand.navBg || '#ffffff',
      textColor: data.brand.textDark || '#111111',
      linkColor: data.brand.textDark || '#111111',
      pageLinks: 'all',
      customLinks: [{ id: uid(), label: cta, href: actionHref, asButton: true }],
      mobileLayout: 'hamburger',
      mobileBreakpoint: 768,
      align: 'split'
    }
  };

  const pages = recipe.pages.map((pageName, index) => {
    const slug = index === 0 ? 'index' : slugFromPageName(pageName);
    const blocks = index === 0
      ? [
          mkBlock('nav', {}),
          mkBlock('hero', {
            heading: `${recipe.hero}${audience}`,
            subheading: recipe.subheading,
            buttonText: cta,
            buttonHref: actionHref,
            bgColor: data.brand.accent,
            textColor: '#ffffff',
            align: 'left',
            contentWidth: '980px',
            minHeight: 'clamp(22rem, 55vh, 38rem)'
          }),
          mkBlock('features', { title: 'Why people choose us', features: featureItems }),
          mkBlock('footer', {tagline:''})
        ]
      : [
          mkBlock('nav', {}),
          mkBlock('heading', { text: pageName, level: 'h1', align: 'center', color: data.brand.textDark }),
          mkBlock('section', {
            bgColor: data.brand.sectionBg,
            content: `<h2>${pageName} overview</h2>\n<p>${tonePrefix(brief.tone)} Use this page to explain the details visitors need before they take action.</p>\n<ul>\n  <li>Replace this with a specific benefit.</li>\n  <li>Add proof, pricing, process, or frequently asked questions.</li>\n  <li>End with a clear next step.</li>\n</ul>`
          }),
          pageName === 'Contact' || pageName === 'Reservations' || pageName === 'Donate'
            ? mkBlock('form', { title: cta, submitText: cta })
            : mkBlock('cta', { heading: `Interested in ${pageName.toLowerCase()}?`, buttonText: cta, buttonHref: actionHref }),
          mkBlock('footer', {})
        ];
    return {
      id: uid(),
      name: pageName,
      slug,
      blocks,
      meta: { description: index === 0 ? data.meta.description : `${pageName} information from ${brandName}.` }
    };
  });

  data.pages = pages;
  return data;
}

function applyLibraryProjectTemplate(baseData, templateEntry, brandOverrides = {}) {
  const incoming = JSON.parse(JSON.stringify(templateEntry.projectData || {}));
  const brandName = baseData.brandName || baseData.name;
  updateGeneratedBrandReferences(incoming.brandName || incoming.name, brandName, true, incoming);
  const merged = Object.assign({}, baseData, incoming);
  const mergedMeta = Object.assign({}, incoming.meta || {});
  Object.entries(baseData.meta || {}).forEach(([key, value]) => {
    if (value !== '' && value != null) mergedMeta[key] = value;
  });
  merged.name = baseData.name;
  merged.brandName = brandName;
  merged.brand = Object.assign({}, baseData.brand || {}, incoming.brand || {}, brandOverrides);
  merged.meta = mergedMeta;
  merged.images = Array.isArray(incoming.images) ? incoming.images : [];
  merged.templates = Array.isArray(incoming.templates) ? incoming.templates : [];
  merged.navbars = incoming.navbars || {};
  merged.siteTheme = incoming.siteTheme || baseData.siteTheme || 'light';
  merged.styleSystem = normalizeStyleSystem(Object.assign({}, baseData.styleSystem || {}, incoming.styleSystem || {}));
  merged.pages = Array.isArray(incoming.pages) && incoming.pages.length
    ? incoming.pages
    : JSON.parse(JSON.stringify(baseData.pages));
  const applyBrandLinks = blocks => (blocks || []).forEach(block => {
    Object.entries(block.brandLinks || {}).forEach(([prop, key]) => {
      if (merged.brand[key]) block.props[prop] = merged.brand[key];
    });
    applyBrandLinks(block.props?.blocks);
    (block.props?.columns || []).forEach(column => { if (Array.isArray(column)) applyBrandLinks(column); });
  });
  merged.pages.forEach(page => applyBrandLinks(page.blocks));
  return merged;
}

// ============================================================
// BLOCK DEFINITIONS
// ============================================================
function uid() {
  return Math.random().toString(36).slice(2,10) + Date.now().toString(36);
}

const starterTestimonials = [
  { name: 'Jordan M.', role: 'Homeowner', quote: 'Fast response, fair pricing, and clear communication from start to finish.', rating: '5' },
  { name: 'Taylor R.', role: 'Local Customer', quote: 'Professional, efficient, and respectful of our home. We would absolutely hire them again.', rating: '5' },
  { name: 'Avery S.', role: 'Repeat Client', quote: 'One of the easiest contractor experiences we have had. Everything felt organized and trustworthy.', rating: '5' }
];

function mkBlock(type, props = {}) {
  const brand = _brandContext || _projectData?.brand || {};
  const projectBrandName = _projectNameContext || _projectData?.brandName || _projectData?.name || 'My Site';
  const defaults = {
    nav: { navbarId: 'main' },
    hero: { heading: 'Welcome', subheading: 'Your tagline here.', buttonText: 'Learn More', buttonHref: '#', bgColor: brand.accent || '#173ce6', textColor: '#ffffff', btnBg: '#ffffff', btnColor: brand.accent || '#173ce6', minHeight: 'auto', contentWidth: '', padding: '', align: 'center', bgImage: '', bgSize: 'cover', bgPosition: 'center', overlayColor: '#000000', overlayOpacity: '0' },
    heading: { text: 'Section Title', level: 'h2', align: 'left', color: '#111111' },
    text: { content: '<p>Add your text content here. Click to edit.</p>', align: 'left', color: '#333333' },
    image: { src: '', alt: 'Image', width: '100%', height: 'auto', aspectRatio: '', fit: 'contain', align: 'center', rounded: true, caption: '' },
    button: { text: 'Click Here', href: '#', bgColor: brand.accent || '#173ce6', textColor: '#ffffff', align: 'center', size: 'medium', rounded: true },
    section: { bgColor: '#ffffff', padding: '', maxWidth: '', content: '<h2>Section Title</h2>\n<p>Add your section content here.</p>' },
    columns2: { bgColor: '#ffffff', padding: '', col1: '<p>Column 1 content</p>', col2: '<p>Column 2 content</p>', gap: '', verticalAlign: 'top' },
    columns3: { bgColor: '#ffffff', padding: '', col1: '<p>Column 1</p>', col2: '<p>Column 2</p>', col3: '<p>Column 3</p>', gap: '', verticalAlign: 'top' },
    divider: { color: '#dddddd', thickness: '1px', margin: '20px 0' },
    spacer: { height: '40px' },
    cards: { bgColor: '#f8f8f8', padding: '', title: 'Our Work', cards: [
      { title: 'Project One', desc: 'Description of this project.', img: '' },
      { title: 'Project Two', desc: 'Description of this project.', img: '' },
      { title: 'Project Three', desc: 'Description of this project.', img: '' },
    ]},
    features: { bgColor: '#ffffff', padding: '', title: 'Features', features: [
      { icon: 'ϟ', title: 'Fast', desc: 'Lightning fast performance.' },
      { icon: '✦', title: 'Beautiful', desc: 'Stunning designs out of the box.' },
      { icon: '◈', title: 'Secure', desc: 'Built with security in mind.' },
    ]},
    cta: { bgColor: brand.accent || '#173ce6', textColor: '#ffffff', padding: '', heading: 'Ready to get started?', subheading: 'Join thousands of happy users today.', buttonText: 'Get Started Free', buttonHref: '#', btnBg: '#ffffff', btnColor: brand.accent || '#173ce6' },
    footer: { bgColor: brand.dark || '#1a1a1a', textColor: '#aaaaaa', linkColor: '#cccccc', brand: projectBrandName, tagline: 'Building the web.', copyright: `© ${new Date().getFullYear()} ${projectBrandName}. All rights reserved.` },
    form: { bgColor: '#f8f8f8', padding: '', title: 'Contact Us', introText: '', submitText: 'Prepare Email', action: '', mailtoEmail: '', subjectTemplate: 'New message from {{name}}', successTitle: 'Your email draft is ready', successMessage: 'Review the message in your email app, then press Send. Your message has not been sent automatically.', btnBg: brand.accent || '#173ce6', btnColor: '#ffffff', fields: [
      { id: 'name', label: 'Full Name', type: 'text', required: true, placeholder: 'Your name' },
      { id: 'email', label: 'Email Address', type: 'email', required: true, placeholder: 'your@email.com' },
      { id: 'phone', label: 'Phone Number', type: 'tel', required: false, placeholder: '' },
      { id: 'message', label: 'Message', type: 'textarea', required: false, placeholder: 'How can we help?', defaultValue: '', rows: 5 }
    ] },
    youtubeEmbed: { title: 'Featured Video', description: 'Use a YouTube video to explain your offer or show your work.', videoUrl: '', maxWidth: '960px', aspectRatio: '16 / 9', autoplay: false, showControls: true, privacyMode: true, rounded: true, sectionBg: '#ffffff' },
    testimonialWall: { title: 'What Customers Say', intro: 'Social proof helps visitors trust you faster. Add a few real reviews to show the quality of your work.', bgColor: '#f5f8fc', padding: '80px 20px', maxWidth: '1100px', columns: '3', showStars: true, highlightFirst: false, testimonials: starterTestimonials.map(item=>({...item}))},
    html: { code: '<div style="padding:20px;background:#f0f0f0;border-radius:8px;text-align:center;">\n  <p>Custom HTML block. Click Properties to edit.</p>\n</div>' },
  };
  // Track which props are linked to brand color keys so they auto-update when brand changes
  const brandLinkDefaults = {
    hero:   { bgColor: 'accent', btnColor: 'accent' },
    button: { bgColor: 'accent' },
    cta:    { bgColor: 'accent', btnColor: 'accent' },
    footer: { bgColor: 'dark' },
    form:   { btnBg: 'accent' },
  };
  const block = { id: uid(), type, props: Object.assign({}, JSON.parse(JSON.stringify(defaults[type] || {})), props) };
  if (type === 'section' && !Array.isArray(block.props.blocks)) {
    const legacyContent = block.props.content;
    block.props.blocks = [
      ...(legacyContent ? [] : [mkBlock('heading', { text: 'Section Title', level: 'h2' })]),
      mkBlock('text', { content: legacyContent || '<p>Add your section content here.</p>' })
    ];
    delete block.props.content;
  }
  if ((type === 'columns2' || type === 'columns3') && !Array.isArray(block.props.columns)) {
    const count = type === 'columns3' ? 3 : 2;
    block.props.columns = Array.from({ length: count }, (_, index) => [
      ...(block.props[`col${index + 1}`] ? [] : [mkBlock('heading', { text: `Column ${index + 1}`, level: 'h3' })]),
      mkBlock('text', { content: block.props[`col${index + 1}`] || `<p>Add column ${index + 1} content here.</p>` })
    ]);
    delete block.props.col1;
    delete block.props.col2;
    delete block.props.col3;
  }
  if (brandLinkDefaults[type] && brand.accent) {
    block.brandLinks = Object.assign({}, brandLinkDefaults[type]);
  }
  return block;
}

function getCurrentPageBlocks() {
  return _projectData?.pages?.[STATE.currentPageIndex]?.blocks || [];
}

function getBlockChildGroups(block) {
  if (!block?.props || block.props.sectionCode?.html) return [];
  if (block.type === 'section' || block.type === 'element') {
    return Array.isArray(block.props.blocks) ? [block.props.blocks] : [];
  }
  if (block.type === 'columns2' || block.type === 'columns3') {
    return Array.isArray(block.props.columns) ? block.props.columns.filter(Array.isArray) : [];
  }
  return [];
}

function findBlockContext(id, blocks = getCurrentPageBlocks(), parentBlock = null, groupIndex = null) {
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block.id === id) return { block, blocks, index, parentBlock, groupIndex };
    const childGroups = getBlockChildGroups(block);
    for (let childGroupIndex = 0; childGroupIndex < childGroups.length; childGroupIndex += 1) {
      const found = findBlockContext(id, childGroups[childGroupIndex], block, childGroupIndex);
      if (found) return found;
    }
  }
  return null;
}

function findBlockById(id) {
  return findBlockContext(id)?.block || null;
}

function normalizeContainerBlock(block) {
  if (!block?.props) return block;
  if (block.type === 'section' && !Array.isArray(block.props.blocks) && block.props.content) {
    block.props.blocks = [mkBlock('text', { content: block.props.content })];
    delete block.props.content;
  }
  if ((block.type === 'columns2' || block.type === 'columns3') && !Array.isArray(block.props.columns)) {
    const count = block.type === 'columns3' ? 3 : 2;
    block.props.columns = Array.from({ length: count }, (_, index) => {
      const legacy = block.props[`col${index + 1}`];
      return legacy ? [mkBlock('text', { content: legacy })] : [];
    });
    delete block.props.col1;
    delete block.props.col2;
    delete block.props.col3;
  }
  return block;
}

// ============================================================
// BLOCK RENDERERS
// ============================================================
