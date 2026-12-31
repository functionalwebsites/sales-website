// Take a fresh snapshot only on request. Reading a backup must not migrate
// legacy projects or change the editor's storage in another tab.
async function readWebsiteBackup() {
  let db;
  try {
    db = await ProjectStorage.openDatabase();
  } catch {
    // Mirror the editor's local storage fallback when IndexedDB is unavailable.
    const projects = LS.get('projects');
    if (projects?.length) return { projects, snapshot: new Map() };
    throw new Error('Could not access saved websites. Open the builder in the browser you used to save them and try again.');
  }
  try {
    const snapshot = new Map(await ProjectStorage.readProjects(db));
    const projects = snapshot.get('projects') || [];
    for (const project of LS.get('projects') || []) {
      if (!projects.some(p => p.id === project.id)) projects.push(project);
    }
    return { projects, snapshot };
  } finally {
    db.close();
  }
}

const freeButton = document.getElementById('download-free');
const proButton = document.getElementById('download-pro');
const input = document.getElementById('download-token');
const entry = document.getElementById('token-entry');
const include = document.getElementById('include-projects');
const statusMessage = document.getElementById('download-status');
freeButton.addEventListener('click', () => downloadPortable(false));
proButton.addEventListener('click', () => downloadPortable(true));

async function downloadPortable(pro) {
  const withSites = include.checked;
  let token;
  if (pro) {
    try { token = entry.hidden ? getProToken() : input.value.trim(); }
    catch { token = ''; }
  }
  if (pro && !token) {
    entry.hidden = false;
    statusMessage.textContent = 'Enter your purchase token, then choose Download Pro again.';
    input.focus();
    return;
  }
  freeButton.disabled = proButton.disabled = include.disabled = true;
  statusMessage.textContent = 'Preparing your download…';
  try {
    const response = pro ? await fetch('/api/pro-download', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }), cache: 'no-store'
    }) : await fetch('/funweb-free-local.zip');
    if (!response.ok) {
      if (pro && response.status === 401) { entry.hidden = false; input.focus(); }
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Connect to the internet and try again.');
    }
    const edition = pro ? 'pro' : 'free';
    let archive = await response.blob();
    const zip = await JSZip.loadAsync(archive);
    if (!zip.file('funweb-' + edition + '/index.html')) throw new Error('The builder download was incomplete. Please try again.');
    let count = 0;
    const drafts=[];
    if (withSites) {
      const {projects, snapshot} = await readWebsiteBackup();
      STATE.projects = projects;
      for (const project of projects) {
        statusMessage.textContent = 'Backing up ' + (count + 1) + ' of ' + projects.length + '…';
        const data = snapshot.get('proj_' + project.id) || LS.get('proj_' + project.id);
        if (!data?.pages?.length) throw new Error('Could not read “' + project.name + '”. Check this project before backing up.');
        const saved = createProjectArchive(project.id, normalizeProjectData(data));
        if (placeholderIssues(data).length) drafts.push(project.name);
        const bytes = await saved.zip.generateAsync({type:'uint8array'});
        zip.file('websites/' + (++count) + '-' + saved.name.slice(0,80) + '.zip', bytes);
      }
      if (pro) {
        const {pageTemplates, blocks} = getLibraryData();
        zip.file('library.json', JSON.stringify({
          format: 'functional-websites-library', version: LIBRARY_PACK_VERSION,
          title: 'Saved library', exportedAt: new Date().toISOString(), pageTemplates, blocks
        }));
      }
      archive = await zip.generateAsync({type:'blob', compression:'DEFLATE'});
    }
    const url = URL.createObjectURL(archive);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'funweb-' + edition + (withSites ? '-backup-' + exportTimestampForFilename() : '-local') + '.zip';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    if (pro) input.value = '';
    const saved = count ? count + (count === 1 ? ' website included.' : ' websites included.') : 'No saved websites found in this browser.';
    statusMessage.textContent = 'Unzip the download and open index.html. ' + (withSites
      ? saved + (pro ? ' Import library.json in Custom Library.' : '')
      : 'Save a separate ZIP backup of each website.');
    if (drafts.length) statusMessage.textContent += ' Review possible placeholder text in '+drafts.map(name=>'“'+name+'”').join(', ')+' before publishing. Open Tools → Design health in each website.';
  } catch (error) {
    statusMessage.textContent = 'Download failed. ' + error.message;
  } finally {
    freeButton.disabled = proButton.disabled = include.disabled = false;
  }
}
