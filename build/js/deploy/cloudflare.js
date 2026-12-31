// Site builder cloudflare. Loaded by build/index.html in dependency order.
async function deployToCloudflare() {
  const cf = LS.get('cloudflare') || {};
  const projectName = document.getElementById('deploy-cf-project').value.trim();
  const steps = document.getElementById('deploy-steps');
  steps.innerHTML = '';

  const addStep = (title) => {
    const el = document.createElement('div');
    el.className = 'deploy-step';
    el.innerHTML = `<div class="deploy-step-title">${title}</div><div class="deploy-step-status"><span class="spinner"></span> In progress...</div>`;
    steps.appendChild(el);
    return el;
  };
  const setStepDone = (el, msg, ok = true) => {
    el.querySelector('.deploy-step-status').innerHTML = `<span style="color:${ok?'var(--green)':'var(--red)'};">${ok?'✓':'✗'}</span> ${msg}`;
  };

  // Step 1: Ensure project exists
  const s1 = addStep('Checking / creating Cloudflare Pages project');
  try {
    const checkRes = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.accountId}/pages/projects/${projectName}`, {
      headers: { 'Authorization': 'Bearer '+cf.token }
    });
    const checkData = await checkRes.json();
    if (!checkData.success) {
      // Create project
      const createRes = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.accountId}/pages/projects`, {
        method: 'POST',
        headers: { 'Authorization': 'Bearer '+cf.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: projectName, production_branch: 'main' })
      });
      const createData = await createRes.json();
      if (!createData.success) throw new Error(createData.errors?.[0]?.message || 'Create failed');
    }
    setStepDone(s1, `Project: ${projectName}`);
  } catch(e) { setStepDone(s1, e.message, false); return showDeployDone(false); }

  // Step 2: Build files
  const s2 = addStep('Building site files');
  let files = {};
  try {
    for (const file of publicSiteFiles(_projectData).values()) {
      const content = file.binary ? new Blob([Uint8Array.from(atob(file.content), c => c.charCodeAt(0))], {type:file.type}) : file.content;
      files['/'+file.path] = {content, type:file.type, binary:!!file.binary};
    }
    setStepDone(s2, `${Object.keys(files).length} files`);
  } catch(e) { setStepDone(s2, e.message, false); return showDeployDone(false); }

  // Step 3: Create deployment using Direct Upload
  const s3 = addStep('Uploading to Cloudflare Pages');
  try {
    // Use the Direct Upload v2 API
    // First, create a deployment
    const deployRes = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.accountId}/pages/projects/${projectName}/deployments`, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer '+cf.token }
    });
    const deployData = await deployRes.json();
    if (!deployData.success && deployData.errors?.[0]?.code !== 8000014) {
      // Try direct upload via form
      const formData = new FormData();
      const manifest = {};

      for (const [path, fileObj] of Object.entries(files)) {
        const fileBlob = fileObj.binary ? fileObj.content : new Blob([fileObj.content], { type: fileObj.type });
        const hashInput = fileObj.binary ? path : fileObj.content;
        const hash = await sha1(typeof hashInput === 'string' ? hashInput : path);
        manifest[path] = hash;
        formData.append(hash, fileBlob, hash);
      }
      formData.append('manifest', JSON.stringify(manifest));

      const uploadRes = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.accountId}/pages/projects/${projectName}/deployments`, {
        method: 'POST',
        headers: { 'Authorization': 'Bearer '+cf.token },
        body: formData
      });
      const uploadData = await uploadRes.json();
      if (!uploadData.success) throw new Error(uploadData.errors?.[0]?.message || 'Upload failed');
    }
    setStepDone(s3, 'Upload complete');
  } catch(e) { setStepDone(s3, e.message, false); return showDeployDone(false); }

  const url = `https://${projectName}.pages.dev`;
  showDeployDone(true, `✓ Deployed to Cloudflare Pages!`, url);
}

async function sha1(str) {
  const enc = new TextEncoder().encode(str);
  const buf = await crypto.subtle.digest('SHA-1', enc);
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
}

function showDeployDone(success, message = '', url = '') {
  const steps = document.getElementById('deploy-steps');
  const result = document.createElement('div');
  result.style.cssText = 'margin-top:16px;padding:16px;background:var(--bg3);border-radius:8px;';
  const repository = STATE.deployTarget === 'github';
  const action = repository ? 'Upload' : 'Deployment';
  result.setAttribute('role', success ? 'status' : 'alert');
  result.innerHTML = success
    ? `<div style="color:var(--green);font-weight:600;margin-bottom:8px;">✓ ${action} successful!</div>
       <div style="font-size:13px;color:var(--text2);white-space:pre-wrap;">${message}</div>
       ${url ? `<a href="${url}" target="_blank" rel="noopener" style="display:inline-block;margin-top:12px;color:var(--accent);">${repository ? 'View repository' : 'Visit site'}</a>` : ''}`
    : `<div style="color:var(--red);font-weight:600;">✗ ${action} failed. Check errors above.</div>`;
  steps.appendChild(result);

  document.getElementById('btn-deploy-close').textContent = 'Close';
  document.getElementById('btn-deploy-go').classList.add('hidden');
  document.getElementById('deploy-actions').classList.remove('hidden');
}

// ============================================================
// MODAL HELPERS
// ============================================================
