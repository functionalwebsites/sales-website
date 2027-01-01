// Site builder app. Loaded by build/index.html in dependency order.
// Dialogs occupy the active workspace. Include the safe area above the header on mobile.
const editorHeader = document.querySelector('#view-editor .editor-header');
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--editor-top', editorHeader.getBoundingClientRect().bottom+'px');
}).observe(editorHeader);

// Only the body of the editor is replaced. A native modal would make the
// header inert too, regardless of the position of its backdrop.
const editorView = document.getElementById('view-editor');
const desktopTools = editorHeader.querySelector('.builder-tools');
const mobileTools = document.getElementById('mob-overflow-menu');
const mobileTrigger = editorHeader.querySelector('.builder-menu-toggle');
const openScreens = () => [...editorView.querySelectorAll(':scope > dialog[open]')];

function showBuilderScreen(screen) {
  labelShortcuts(screen);
  if (screen.open) return;
  if (!editorView.classList.contains('active')) {
    if (screen.parentElement === editorView) document.body.append(screen);
    screen.showModal();
    return;
  }
  const trigger = document.activeElement;
  const returnTo = desktopTools.contains(trigger) ? desktopTools.querySelector('summary')
    : mobileTools.contains(trigger) ? mobileTrigger : trigger;
  delete screen.dataset.edited;
  // DOM order doubles as the back stack for a confirmation or a tool over a draft.
  editorView.append(screen);
  screen.setAttribute('closedby','closerequest');
  screen.show();
  screen.addEventListener('close',()=>{
    if (screen.open || document.activeElement !== document.body) return;
    const previous = openScreens().at(-1);
    if (previous && !previous.contains(returnTo)) {
      previous.querySelector('input:not([type=hidden]),textarea,button:enabled')?.focus({preventScroll:true});
    } else if (returnTo?.isConnected) returnTo.focus({preventScroll:true});
  },{once:true});
}

editorView.addEventListener('input',event=>{
  const screen = event.target.closest('dialog[open]');
  if (screen && !event.target.matches('input[type=file],#preset-part select,.width-tools *,[data-view-only]')) screen.dataset.edited = '';
});

function dismissScreen(screen) {
  // The generic prompt must also resolve the promise awaiting its answer.
  if (screen.id==='modal-builder-dialog') screen.querySelector('[data-dialog-action=cancel]').click();
  else screen.close();
}

// Run before the existing actions. Opening a menu, saving, and downloading
// leave the active tool in place. A temporary tool can sit over an unfinished form.
editorView.addEventListener('click',event=>{
  const button = event.target.closest('.editor-header button, #mob-overflow-menu button');
  if (!desktopTools.contains(event.target)) desktopTools.open=false;
  if (!button || button.disabled || button.hasAttribute('data-keep-screen')) return;
  const screens = openScreens();
  if (!screens.length) return;
  const draft = screens.findLastIndex(screen=>screen.hasAttribute('data-edited'));
  if (draft>=0 && !button.hasAttribute('data-tool-screen')) {
    event.preventDefault();
    event.stopImmediatePropagation();
    desktopTools.open=false;
    closeMobileOverflow();
    const warning = document.getElementById('leave-draft');
    warning.querySelector('[data-discard]').onclick=()=>{
      openScreens().reverse().forEach(dismissScreen);
      button.click();
    };
    showBuilderScreen(warning);
    return;
  }
  // The standalone component editor is the workspace underneath temporary tools.
  const base = codeSession?.standalone && button.hasAttribute('data-tool-screen') ? 1 : 0;
  screens.slice(Math.max(base,draft+1)).reverse().forEach(dismissScreen);
},true);

editorView.addEventListener('keydown',event=>{
  if (event.key!=='Escape' || event.defaultPrevented || event.isComposing) return;
  const screen = openScreens().at(-1);
  if (desktopTools.open) {
    desktopTools.open=false;
    desktopTools.querySelector('summary').focus();
  } else if (!mobileTools.classList.contains('hidden')) {
    closeMobileOverflow();
    mobileTrigger.focus();
  } else if (screen) {
    if (screen.requestClose) screen.requestClose();
    else if (screen.dispatchEvent(new Event('cancel',{cancelable:true}))) screen.close();
  } else return;
  event.preventDefault();
  event.stopPropagation();
});

function openModal(id) {
  const screen = document.getElementById(id);
  if (id === 'modal-new-project') {
    screen.classList.remove('hidden');
    onWebsiteSetupOpen();
    return;
  }
  showBuilderScreen(screen);
  screen.scrollTop = 0;
}
function closeModal(id) {
  const screen = document.getElementById(id);
  if (id === 'modal-new-project') {
    if (setupCreating) return;
    screen.classList.add('hidden');
    onWebsiteSetupClose();
    return;
  }
  screen.close();
}
function openTemporaryDialog(screen) {
  screen.setAttribute('aria-label',screen.querySelector('h2').textContent);
  screen.addEventListener('close',()=>screen.remove(),{once:true});
  document.body.appendChild(screen);
  showBuilderScreen(screen);
}
function openHelpDocs() {
  openModal('modal-help-docs');
}

function dialogEsc(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showBuilderDialog(options = {}) {
  const fields = Array.isArray(options.fields) ? options.fields : [];
  let overlay = document.getElementById('modal-builder-dialog');
  if (!overlay) {
    overlay = document.createElement('dialog');
    overlay.id = 'modal-builder-dialog';
    overlay.className = 'modal-overlay';
    overlay.setAttribute('aria-labelledby','builder-dialog-title');
    document.body.appendChild(overlay);
  }

  return new Promise(resolve => {
    const close = value => {
      overlay.oncancel = null;
      overlay.close();
      overlay.innerHTML = '';
      resolve(value);
    };
    overlay.oncancel = event => { event.preventDefault(); close(null); };

    const fieldsHtml = fields.map(field => `
      <div class="builder-dialog-field">
        <label class="label" for="builder-dialog-${dialogEsc(field.id)}">${dialogEsc(field.label || field.id)}</label>
        <input class="input" id="builder-dialog-${dialogEsc(field.id)}" type="${dialogEsc(field.type || 'text')}" value="${dialogEsc(field.value || '')}" placeholder="${dialogEsc(field.placeholder || '')}">
      </div>
    `).join('');

    overlay.innerHTML = `<div class="modal">
      <h2 class="modal-title" id="builder-dialog-title">${dialogEsc(options.title || 'Confirm')}</h2>
      ${options.message ? `<div class="builder-dialog-message">${dialogEsc(options.message)}</div>` : ''}
      ${fieldsHtml}
      <div class="modal-actions">
        <button class="btn btn-secondary" type="button" data-dialog-action="cancel">${dialogEsc(options.cancelText || 'Cancel')}</button>
        <button class="btn ${options.destructive ? 'btn-danger' : 'btn-primary'}" type="button" data-dialog-action="confirm">${dialogEsc(options.confirmText || 'OK')}</button>
      </div>
    </div>`;

    const confirm = () => {
      if (!fields.length) {
        close(true);
        return;
      }
      const values = {};
      fields.forEach(field => {
        values[field.id] = document.getElementById(`builder-dialog-${field.id}`)?.value || '';
      });
      close(values);
    };

    overlay.querySelector('[data-dialog-action="cancel"]').onclick = () => close(null);
    overlay.querySelector('[data-dialog-action="confirm"]').onclick = confirm;
    overlay.querySelectorAll('input').forEach(input => {
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') confirm();
      });
    });
    openModal(overlay.id);
    overlay.querySelector('input, [data-dialog-action="cancel"]')?.focus();
  });
}

document.getElementById('modal-import-url').addEventListener('cancel',event=>{
  event.preventDefault();
  cancelImportUrl();
});

// Enter key in modals
document.getElementById('rename-input').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  confirmRename();
});
document.getElementById('new-page-name').addEventListener('keydown', e => { if (e.key==='Enter') confirmAddPage(); });

// ============================================================
// TOAST
// ============================================================
function toast(msg, type = 'info') {
  const icons = { success: '✓', error: '✗', info: 'ℹ' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${icons[type]||'•'}</span><span>${msg}</span>`;
  const screen = document.activeElement?.closest('dialog[open]');
  if (screen) {
    el.classList.add('dialog-toast');
    el.setAttribute('role','status');
    screen.appendChild(el);
  } else document.getElementById('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

// ============================================================
// UTILS
// ============================================================
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function isEditableShortcutTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toLowerCase();
  return target.isContentEditable || ['input', 'textarea', 'select'].includes(tag);
}

window.handleBuilderShortcut = function(eventLike = {}) {
  if (STATE.currentMode === 'code') return false;
  if (!STATE.currentProjectId || !document.body.classList.contains('editor-mode')) return false;
  if (document.querySelector('dialog[open],#modal-new-project:not(.hidden)')) return false;
  const key = String(eventLike.key || '');
  const shortcut = Boolean(eventLike.metaKey || eventLike.ctrlKey);

  if (builderSelection.fileGroup || builderSelection.layerGroup) {
    if (key==='Escape') { builderSelection.clear(); return true; }
    if (key==='Delete' || key==='Backspace') {
      if (!eventLike.repeat) builderSelection.deleteGroup();
      return true;
    }
    return false;
  }
  if (currentLayer() && shortcut && !eventLike.altKey && !eventLike.shiftKey && (key==='ArrowUp' || key==='ArrowDown')) {
    layerAction(key==='ArrowUp'?'up':'down');
    return true;
  }
  if (currentLayer() && (key === 'Delete' || key === 'Backspace')) {
    layerAction('delete');
    return true;
  }
  if (key === 'Delete' || key === 'Backspace') {
    if (!STATE.selectedBlockId) return false;
    removeBlock(STATE.selectedBlockId);
    return true;
  }

  if (!shortcut || eventLike.altKey || eventLike.shiftKey) return false;

  if (key === 'ArrowUp' && STATE.selectedBlockId) {
    moveBlock(STATE.selectedBlockId, -1);
    return true;
  }
  if (key === 'ArrowDown' && STATE.selectedBlockId) {
    moveBlock(STATE.selectedBlockId, 1);
    return true;
  }
  if ((key === 'ArrowLeft' || key === 'ArrowRight') && STATE.selectedColumn) {
    moveColumn(STATE.selectedColumn.parentId, STATE.selectedColumn.index, key === 'ArrowLeft' ? -1 : 1);
    return true;
  }
  if ((key === 'ArrowLeft' || key === 'ArrowRight') && STATE.selectedBlockId) {
    const context = findBlockContext(STATE.selectedBlockId);
    if (context?.parentBlock && ['columns2', 'columns3'].includes(context.parentBlock.type)) {
      moveColumn(context.parentBlock.id, Number(context.groupIndex), key === 'ArrowLeft' ? -1 : 1);
      return true;
    }
  }
  return false;
};

// ============================================================
// INIT
// ============================================================
document.addEventListener('DOMContentLoaded', async function init() {
  console.log('DOM loaded, initializing app');
  applyBuilderLightAppearance();
  labelPanelOrders({left:"Elements",right:"Properties"});
  applyBuilderPanelState();
  initBuilderPanelResizers();
  initProFeatures();
  initWebsiteSetup();
  await ProjectStorage.init();
  refreshDesignRecipes();
  loadProjects();
  if (location.hash.startsWith('#fw1=')) {
    renderDashboard();
    void receiveWebsiteLink();
  } else {
    importContactFormFromUrlParam();
    if (!restoreProjectFromUrl()) renderDashboard();
  }
  window.addEventListener('hashchange',()=>{
    if (location.hash.startsWith('#fw1=')) void receiveWebsiteLink();
  });
  // Fetch in the background so a slow connection never blocks existing projects.
  void initProExtras();

  // Keyboard shortcuts
  initActionShortcuts();
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='s' && openScreens().at(-1)===codeDialog) {
      e.preventDefault();
      if (!e.repeat) applySectionCode();
      return;
    }
    if (document.querySelector('dialog[open]') || !STATE.currentProjectId) return;
    if (e.target.closest('#code-editor') && !(e.key.toLowerCase()==='s' && (e.ctrlKey || e.metaKey))) return;
    if (!isEditableShortcutTarget(e.target) && window.handleBuilderShortcut(e)) {
      e.preventDefault();
      return;
    }
    const key = String(e.key || '').toLowerCase();
    if ((e.ctrlKey||e.metaKey) && key === 's') {
      e.preventDefault();
      if (!e.repeat) saveProject();
    }
    if (isEditableShortcutTarget(e.target)) return;
    if ((e.ctrlKey||e.metaKey) && !e.shiftKey && key === 'z') {
      e.preventDefault();
      if (STATE.currentProjectId) undo();
    }
    if ((e.ctrlKey||e.metaKey) && ((e.shiftKey && key === 'z') || key === 'y')) {
      e.preventDefault();
      if (STATE.currentProjectId) redo();
    }
  });

  document.addEventListener('click', e => {
    if (!STATE.currentProjectId || !document.body.classList.contains('editor-mode')) return;
    const link = e.target.closest('a[href]');
    if (!link || link.hasAttribute('download')) return;
    const href = link.getAttribute('href') || '';
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    e.preventDefault();
    window.open(link.href, '_blank', 'noopener');
  });

  window.addEventListener('beforeunload', e => {
    if (!['dirty','saving','error'].includes(_saveState) && !codeDialog.matches('[open][data-edited]')) return;
    e.preventDefault();
    e.returnValue = '';
  });

  // Update back button when window resizes (mobile/desktop toggle)
  window.addEventListener('resize', debounce(updateBackButton, 150));

  // Canvas resize is managed from iframe load/content observers.
});

// Keep the hint and the key binding on the same control. Letter keys are
// optional. Escape and Save still use the editor's native close/save paths.
const letterKeys=document.getElementById('letter-shortcuts');
const macKeys=/Mac|iPad|iPhone/.test(navigator.platform);
function labelShortcuts(root) {
  function hint(button,key) {
    if (!key) {
      delete button.dataset.hint;
      button.removeAttribute('aria-keyshortcuts');
      return;
    }
    button.dataset.hint=key.replace('Mod+',macKeys?'⌘':'Ctrl+').replace('Escape','Esc');
    button.setAttribute('aria-keyshortcuts',key.replace('Mod+',macKeys?'Meta+':'Control+'));
  }
  if (root===document) {
    hint(editorHeader.querySelector('button[onclick="saveProject()"]'),'Mod+S');
    const modifier = macKeys ? '⌘' : 'Ctrl+';
    document.getElementById('btn-undo').title = 'Undo ('+modifier+'Z)';
    document.getElementById('btn-redo').title = 'Redo ('+modifier+'Shift+Z)';
  }
  for (const button of root.querySelectorAll('button[data-letter]')) {
    hint(button,letterKeys.checked ? button.dataset.letter : '');
  }
  for (const button of root.querySelectorAll('.modal-actions button,.setup-footer-actions button,#full-site-preview .file-bar button')) {
    if (/^(Cancel|Close|Later|Keep editing)$/i.test(button.textContent.trim()) || button.matches('[data-dialog-action=cancel]')) hint(button,'Escape');
    if (button.matches('#section-code [data-apply]')) hint(button,'Mod+S');
    if (button.id==='lab-run') hint(button,'Mod+Enter');
    if (button.matches('.btn-primary') && button.closest(
      '#modal-new-project,#modal-rename,#modal-add-page,#modal-block-edit,#modal-unsaved-exit,'+
      '#modal-design-health,#modal-img-lib,#modal-github-import,#modal-import-url,#modal-backup-reminder,#modal-builder-dialog'
    )) hint(button,'Mod+Enter');
  }
}
function initActionShortcuts() {
  letterKeys.checked=LS.get('letterKeys')!==false;
  letterKeys.onchange=()=>{
    labelShortcuts(document);
    try { LS.set('letterKeys',letterKeys.checked); } catch { toast('Shortcut preference changed for this session.'); }
  };
  labelShortcuts(document);
  // Setup owns a separate focus trap. Handle the explicit submit command
  // before it stops propagation. Never bind a shortcut to delete or deploy.
  document.addEventListener('keydown',e=>{
    if (e.defaultPrevented || e.isComposing || e.repeat || e.altKey || e.shiftKey || e.target.closest?.('#builder-context')) return;
    const submit=(e.metaKey || e.ctrlKey) && e.key==='Enter';
    if (!submit && (e.ctrlKey || e.metaKey || !letterKeys.checked || !/^[a-z]$/i.test(e.key) ||
        isEditableShortcutTarget(e.target) || e.target.closest('[role=textbox],[role=tree],#code-editor,[role=combobox],summary'))) return;
    const setup=document.querySelector('#modal-new-project:not(.hidden)');
    const dialog=document.querySelector('dialog:modal') || openScreens().at(-1);
    const headerPreview=dialog===codeDialog && e.key.toLowerCase()==='p';
    const root=headerPreview ? editorHeader : dialog || setup || document.querySelector('#view-dashboard.active,#view-editor.active');
    if (!root || (!dialog && (desktopTools.open || !mobileTools.classList.contains('hidden')))) return;
    const selector=submit ? 'button[aria-keyshortcuts$="+Enter"]' : 'button[data-letter="'+e.key.toUpperCase()+'"]';
    const button=[...root.querySelectorAll(selector)].find(el=>!el.disabled && el.getClientRects().length && getComputedStyle(el).visibility==='visible');
    if (!button) return;
    e.preventDefault();
    e.stopPropagation();
    button.click();
  },true);
}
