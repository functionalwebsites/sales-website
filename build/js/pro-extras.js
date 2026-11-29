// Add each included item once. Never replace an existing or customized library item.
// Remember deliberate deletions; Restore Pro extras adds missing items back on request.
function installProExtras(pack, restore = false) {
  if (!Array.isArray(pack?.pageTemplates) || !Array.isArray(pack?.blocks)) throw new Error('Invalid extras library');
  const library = getLibraryData();
  const stored = LS.get('pro_extras_installed');
  const installed = new Set(Array.isArray(stored) ? stored : []);
  const incoming = normalizeLibraryData(pack);
  for (const kind of ['pageTemplates', 'blocks']) {
    for (const item of incoming[kind]) {
      const key = `${kind}:${item.id}`;
      if ((restore || !installed.has(key)) && !library[kind].some(existing => existing.id === item.id)) {
        library[kind].push(item);
      }
      installed.add(key);
    }
  }
  saveLibraryData(library);
  LS.set('pro_extras_installed', [...installed]);
}

async function fetchProExtras() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch('/api/pro-extras', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: getProToken() }), signal: controller.signal
    });
    if (!response.ok) throw new Error('Unable to load included extras');
    return await response.json();
  } finally { clearTimeout(timeout); }
}

let proExtrasLoading = false;
async function initProExtras(restore = false) {
  if (proExtrasLoading) return;
  const buttons = document.querySelectorAll('[data-pro-extras-restore]');
  const status = message => document.querySelectorAll('[data-pro-extras-status]').forEach(el => { el.textContent = message; });
  if (!isProUnlocked()) {
    status('Pro includes extra website templates and blocks, added automatically when you unlock.');
    buttons.forEach(button => { button.hidden = true; });
    return;
  }
  proExtrasLoading = true;
  buttons.forEach(button => { button.hidden = false; button.disabled = true; });
  status('Loading included Pro templates and blocks…');
  try {
    installProExtras(await fetchProExtras(), restore);
    renderNewProjectTemplateOptions();
    renderLibraryModal();
    if (STATE.currentProjectId) renderTemplatesSection();
    status('Pro extras are ready in the template picker and Custom Library.');
  } catch {
    status('Could not load Pro extras. Your saved library is still available. Reconnect and choose Restore Pro extras to retry.');
  } finally {
    proExtrasLoading = false;
    buttons.forEach(button => { button.disabled = false; });
  }
}
