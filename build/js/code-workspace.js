// Code view edits project files only. All previews have opaque origins, including offline.
const workspace = document.getElementById('mode-visual');

const fileTree = document.getElementById('file-tree');
const fileDialog = document.getElementById('file-dialog');
const liveFrame = document.querySelector('#site-preview iframe');
const previewStatus = document.getElementById('preview-status');
const visualSource = document.getElementById('source-visual');
const fullPreview = document.getElementById('full-site-preview');
let siteFiles, currentFile, previewTimer, textEditing = false;
let editRanges = [];
let previewId = 0;
let previewScroll = 0;
const filePositions = new Map();

let visualPages = new Set();
let inspectedLayer, lastFile, propertyPath;
function rememberInspector() {
  const entry=currentLayer();
  if (!entry) return null;
  return {page:layerPage().id,id:entry.id,tag:entry.node.tag,htmlId:entry.node.attrs.id,
    order:layerNodes.filter(n=>n.node.tag===entry.node.tag).indexOf(entry),
    rule:document.querySelector('#props-panel .css-inspector select')?.value};
}
function matchingLayer(snapshot) {
  if (!snapshot || layerPage().id!==snapshot.page) return;
  const candidates=layerNodes.filter(n=>n.node.tag===snapshot.tag);
  return (snapshot.htmlId && candidates.find(n=>n.node.attrs.id===snapshot.htmlId)) ||
    candidates.find(n=>n.id===snapshot.id) || candidates[snapshot.order];
}
function restoreInspector(snapshot,file) {
  const entry=matchingLayer(snapshot);
  if (!entry) return;
  selectLayer(entry);
  const source=document.querySelector('#props-panel .css-inspector select');
  if (!source) return;
  const previous=[...source.options].find(o=>o.value===snapshot.rule);
  const inFile=option=>file?.path.endsWith('.css') && option?.value.startsWith(file.path+'#');
  const matching=[...source.options].filter(inFile);
  const chosen=inFile(previous) ? previous : matching.find(o=>!o.text.startsWith('* · ')) || matching[0] || previous;
  if (_projectData.projectType==='plain' && chosen?.value==='' && source.value && file?.pageIndex!=null) return;
  if (chosen) {
    source.value=chosen.value;
    source.dispatchEvent(new Event('change'));
  }
}
// Header buttons choose both panels. The controls inside each panel change
// just that panel, so a file can stay open while browsing the page structure.
function defaultBrowserPanel(mode) {
  if (mode==='code') return 'files';
  if (_projectData.projectType==='plain') return 'elements';
  return layerPage().codeHTML?.trim() ? 'layers' : 'elements';
}
function switchEditorMode(mode) {
  return setWorkspacePanels(null, mode, {preset:true});
}
function syncPanelControls(browser,mode) {
  const coding = mode==='code';
  workspace.dataset.browser = browser;
  workspace.dataset.editor = mode;
  document.getElementById('props-panel').hidden = coding;
  document.getElementById('mode-code').classList.toggle('hidden',!coding);
  document.getElementById('site-preview').hidden = !coding && !workspace.classList.contains('file-preview');
  visualSource.hidden = coding || layerPage().codeHTML == null;
  const choice=liveSource.enabled ? 'both' : mode;
  const labels = {right:choice==='both' ? 'Both' : coding ? 'Code' : 'Properties'};
  workspace.querySelectorAll('.panel-switch button').forEach(button=>{
    const active = button.dataset.browser===browser || button.dataset.editor===choice;
    button.setAttribute('aria-pressed',String(active));
    if (button.dataset.browser) {
      document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
      if (active) labels.left = button.textContent;
    }
  });
  document.querySelectorAll('.editor-mode-tab').forEach(button=>{
    const active = button.dataset.mode===mode && browser===defaultBrowserPanel(mode);
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  });
  labelPanelOrders(labels);
  for (const [panel,label] of Object.entries(labels)) {
    const restore = workspace.querySelector('.panel-restore-btn[data-panel="'+panel+'"]');
    restore.textContent = label;
    restore.setAttribute('aria-label','Show '+label);
  }
  document.querySelector('[data-mob=add]').textContent = labels.left;
  document.querySelector('[data-mob=props]').textContent = labels.right;
}
function refreshBrowserPanel() {
  if (workspace.dataset.browser==='files') {
    if (STATE.currentMode!=='code') siteFiles = publicSiteFiles(_projectData);
    renderFileTree();
  } else {
    renderLayoutList();
  }
}
function setWorkspacePanels(browser,mode,options={}) {
  const both=mode==='both';
  if (both) mode='visual';
  // Opening Layers to inspect a selection made in Preview keeps the group.
  const keepGroup=browser==='layers' ? builderSelection.layerGroup : browser==='files' && builderSelection.fileGroup;
  if (!keepGroup || mode!==STATE.currentMode || options.path || options.preset) builderSelection.clear();
  const coding = mode==='code';
  const wasCoding = STATE.currentMode==='code' && !!currentFile;
  const {preset,path,confirmed} = options;
  if (!coding && wasCoding) {
    _projectData.pages.forEach((page,i)=>reconcilePage(i));
    const changed = _projectData.pages.find(p=>visualPages.has(p.id) && p.codeHTML!=null);
    if (!confirmed && changed) {
      confirmMarkupChange(changed.name || 'This page',()=>setWorkspacePanels(browser,both?'both':mode,{...options,confirmed:true}),true);
      return false;
    }
  }
  if (coding && !wasCoding) {
    inspectedLayer = rememberInspector();
    visualPages = new Set(_projectData.pages.filter(p=>p.codeHTML==null && p.blocks.some(b=>rawElementHTML(b)===null)).map(p=>p.id));
    previewScroll = layerPage().codeHTML==null ? workspace.querySelector('.canvas-wrap').scrollTop :
      Number(visualSource.querySelector('iframe').dataset.scroll || 0);
    liveFrame.dataset.path = selectedPagePath();
  }
  // Reconciliation can restore a visual page. Only the header shortcuts
  // choose a left view automatically, never the middle panel switch.
  if (preset) browser = defaultBrowserPanel(mode);
  const hadBoth=liveSource.enabled;
  if (coding || preset || both || options.editorTab) liveSource.enable(both);
  STATE.currentMode = mode;
  if (coding) { svgDrawing.stop(); animationEditor.stop(); gridEditor.clear(); }
  syncPanelControls(browser,mode);
  if (preset && workspace.dataset.ready && !isMobile() &&
      (workspace.classList.contains('panel-left-collapsed') || workspace.classList.contains('panel-right-collapsed'))) {
    setBuilderPanelState({leftCollapsed:false,rightCollapsed:false});
  } else if (path && workspace.classList.contains('panel-right-collapsed')) {
    toggleBuilderPanel('right',false);
  }
  const initialize = !workspace.dataset.ready;
  workspace.dataset.ready = 'true';
  if (coding && (!wasCoding || path)) {
    const resume = !hadBoth && !preset && lastFile?.page===layerPage().id ? lastFile.path : undefined;
    openSiteFile(path || propertyPath || resume);
  } else if (!coding && (wasCoding || initialize)) {
    const previousFile=currentFile;
    const snapshot=inspectedLayer;
    if (wasCoding) {
      if (both && sourceEditor.state && !options.drawSVG) {
        const at=(codeSlice?.from || 0)+sourceEditor.state.selection.main.from;
        liveSource.resume(currentFile.path,at);
      }
      clearBuilderSelection();
      lastFile = {page:layerPage().id,path:currentFile.path};
      rememberFilePosition();
      sourceEditor.destroy();
      clearTimeout(previewTimer);
      liveFrame.removeAttribute('srcdoc');
      currentFile = null;
      textEditing = false;
      editRanges = [];
      if (layerPage().codeHTML != null) {
        visualSource.querySelector('iframe').dataset.path = selectedPagePath();
        visualSource.querySelector('iframe').dataset.scroll = String(previewScroll);
      }
    }
    if (previousFile && !preset && !options.settings && (browser==='files' || (both && previousFile.pageIndex==null)) &&
        !(both && snapshot && previousFile.pageIndex!=null)) {
      return openFileProperties(options.fileProperties || previousFile.path);
    }
    renderCanvas(wasCoding ? previewScroll : undefined);
    renderLayoutList();
    renderProps();
    if (options.settings) return openSiteSettings(options.settings);
    if (previousFile) restoreInspector(options.inspector || snapshot,previousFile);
    if (wasCoding) switchMobileTab(preset ? 'canvas' : 'props');
    if (options.drawSVG) svgDrawing.start();
  } else {
    if (hadBoth!==liveSource.enabled && currentLayer()) liveSource.rebuild(true);
    if (preset && !coding && propertyPath) {
      propertyPath=null;
      renderProps();
    }
    refreshBrowserPanel();
    if (preset) switchMobileTab(coding ? 'props' : 'canvas');
  }
}
workspace.querySelectorAll('.panel-switch button').forEach(button=>{
  button.onclick = event=>{
    const editorTab=button.dataset.editor;
    const split=editorTab && event.shiftKey && !isComponentEditor();
    setWorkspacePanels(button.dataset.browser || workspace.dataset.browser,
      split ? 'both' : editorTab || STATE.currentMode,{editorTab});
  };
});
function cacheFilePosition(key,position) {
  filePositions.set(key,position);
  if (filePositions.size>20) filePositions.delete(filePositions.keys().next().value);
}
function rememberFilePosition() {
  if (!currentFile || currentFile.binary) return;
  cacheFilePosition(currentFile.path,pagePosition());
  resetCodeScope();
}
function closeWorkspace() {
  animationEditor.stop();
  liveSource.enable(false);
  builderMenu.dismiss();
  clearPropertyEditors();
  delete workspace.dataset.ready;
  lastFile = null;
  propertyPath = null;
  canvasWidth.fit();
  workspace.classList.remove('file-preview');
  STATE.currentMode = 'visual';
  inspectedLayer=null;
  clearTimeout(previewTimer);
  filePositions.clear();
  resetCodeScope();
  sourceEditor.destroy();
  previewScroll = 0;
  liveFrame.removeAttribute('srcdoc');
  visualSource.querySelector('iframe').onload = null;
  visualSource.querySelector('iframe').removeAttribute('srcdoc');
  siteFiles = currentFile = null;
  textEditing = false;
  editRanges = [];
}
function showSourcePage(page) {
  const custom = typeof page?.codeHTML === 'string';
  document.getElementById('mode-visual').classList.toggle('custom-page',custom);
  visualSource.hidden = !custom;
  if (custom) {
    buildLayers();
    document.getElementById('source-empty').hidden = layerNodes.some(n=>n.node.tag!=='main' || layerText(n.node));
    // An empty frame has no selectable content. Keep it out of hit testing
    // and the tab order while the first-element chooser opens above it.
    const frame=visualSource.querySelector('iframe');
    frame.inert=!layerNodes.length;
    const files = publicSiteFiles(_projectData);
    displaySite(frame, files, pageFile(page,STATE.currentPageIndex));
  } else visualSource.querySelector('iframe').removeAttribute('srcdoc');
  return custom;
}
function showFilePane(name) {
  switchMobileTab(name==='preview' ? 'canvas' : 'props');
}
function selectedPagePath() {
  return pageFile(_projectData.pages[STATE.currentPageIndex],STATE.currentPageIndex);
}
function setPreviewPage(index) {
  STATE.currentPageIndex = index;
  setProjectIdInUrl(STATE.currentProjectId,index);
}
function renderFileTree(focusFolder='') {
  const activePath = currentFile?.path || propertyPath || selectedPagePath();
  const collapsed = new Set([...fileTree.querySelectorAll('details:not([open])')].map(el => el.dataset.path));
  const tree = new Map();
  const folders = new Set(projectFolders(_projectData));
  function directory(parts) {
    let branch=tree;
    for (const part of parts) {
      if (!branch.has(part)) branch.set(part,new Map());
      branch=branch.get(part);
      if (!(branch instanceof Map)) return null;
    }
    return branch;
  }
  for (const file of siteFiles.values()) {
    const parts=file.path.split('/');
    const name=parts.pop();
    directory(parts)?.set(name,file);
  }
  for (const path of folders) directory(path.split('/'));
  let focus;
  function render(node, branch, prefix) {
    for (const [name,item] of branch) {
      if (item instanceof Map) {
        const details = document.createElement('details');
        details.dataset.path = prefix + name + '/';
        details.open = !collapsed.has(details.dataset.path) || activePath.startsWith(details.dataset.path);
        const summary = document.createElement('summary');
        summary.textContent = name + '/';
        const children = document.createElement('div');
        const path = prefix + name;
        if (focusFolder===path) focus=summary;
        if (focusFolder===path || focusFolder.startsWith(path+'/')) details.open=true;
        const actions=inspectorControl(children,'div',null,'folder-actions');
        const action=(text,label,fn)=>fileButton(actions,text,fn).setAttribute('aria-label',label+' '+path);
        action('+ File','New file in',()=>fileAction('new',path));
        action('+ Folder','New folder in',()=>fileAction('folder',path));
        if (!item.size && folders.has(path)) {
          action('Remove','Remove empty folder',()=>fileAction('removeFolder',path));
        }
        render(children,item,details.dataset.path);
        details.append(summary,children);
        node.append(details);
      } else {
        const button = document.createElement('button');
        button.textContent = name;
        button.title = item.path;
        button.dataset.file = item.path;
        button.dataset.subject = item.path.split('.').pop().toLowerCase();
        if (item.path === activePath) button.setAttribute('aria-current','true');
        button.onclick = e => {
          if (builderSelection.pickFile(item.path,e)) return;
          if (STATE.currentMode==='code') {
            setWorkspacePanels('files','code',{path:item.path});
            if (isMobile()) sourceEditor.focus();
          } else openFileProperties(item.path);
          if (!isMobile()) fileTree.querySelector('[aria-current]')?.focus({preventScroll:true});
        };
        node.append(button);
      }
    }
  }
  const fragment = document.createDocumentFragment();
  render(fragment,tree,'');
  fileTree.replaceChildren(fragment);
  if (builderSelection.fileGroup) builderSelection.paint();
  if (focus) focus.focus();
  else fileTree.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
}
function openSiteFile(path) {
  if (STATE.currentMode !== 'code') return;
  propertyPath = null;
  workspace.classList.remove('file-preview');
  rememberFilePosition();
  clearTimeout(previewTimer);
  textEditing = false;
  _undoPending = false;
  siteFiles = publicSiteFiles(_projectData);
  currentFile = siteFiles.get(path) || siteFiles.get(selectedPagePath());
  if (currentFile.pageIndex != null && currentFile.pageIndex!==STATE.currentPageIndex) clearBuilderSelection();
  setPreviewPage(currentFile.pageIndex ?? STATE.currentPageIndex);
  refreshBrowserPanel();
  const file = currentFile;
  document.getElementById('file-path').textContent = file.path;
  document.getElementById('source-input').hidden = !!file.binary;
  const asset = document.getElementById('file-asset');
  asset.hidden = !file.binary;
  if (file.binary) asset.querySelector('img').src = fileDataURL(file);
  showFilePane('editor');
  const emptyBody = _projectData.projectType==='plain' && file.pageIndex!=null &&
    file.content.match(/<body>\s*<\/body>/i);
  const pos = filePositions.get(file.path) || {caret:emptyBody ? emptyBody.index+6 : 0,x:0,y:0};
  sourceEditor.create(file,pos);
  initializeCodeScope();
  updateSourceInfo();
  refreshSitePreview();
}
function updateSourceInfo() {
  const file = currentFile;
  const ext = codeSlice?.language || file.path.split('.').pop().toLowerCase();
  const lessons = {
    html: _projectData.projectType==='plain'
      ? 'Edit the HTML here or select an element in Preview and switch to Properties.'
      : file.customized
      ? 'Layers can edit this HTML. Structural changes use element controls. Restore visual discards custom HTML.'
      : 'Text and attribute edits can keep preset controls. Structural edits switch to HTML Layers and keep your original layout.',
    css:'CSS changes appearance. A selector like h1 picks the headings to style. The last matching rule of equal priority wins.',
    js:'JavaScript adds behavior. Choose Run JS to test your changes. Only run scripts you trust.',
    json:'JSON stores data in keys and values. Put double quotes around each key.',
    xml:'XML uses paired tags to describe data. A sitemap lists the pages of a site.',
    txt:'A plain text file. Search engines read robots.txt for crawling instructions.'
  };
  const linked = file.pageIndex!=null || !['css','js'].includes(ext) || fileLinked(file);
  document.getElementById('file-path').dataset.subject = ext;
  document.getElementById('code-language').textContent = ext === 'js' ? 'JavaScript' : ext.toUpperCase();
  const lesson = document.getElementById('code-lesson');
  lesson.classList.toggle('file-guidance', Boolean(codeSlice || file.binary));
  lesson.textContent = codeSlice?.language
    ? 'Editing this page’s '+(ext==='css' ? '<style>' : '<script>')+' block. Choose HTML to see the whole file.'
    : codeSlice
    ? 'Editing only this page. Choose HTML to see the whole file. Structural edits can change visual controls.'
    : !linked
    ? 'Use “Link to page” to load this file on ' + selectedPagePath() + '. This edits the page HTML.'
    : file.binary ? 'The image is stored in your project. Choose a file of the same type to replace it.' : lessons[ext] || 'This file is included in the website ZIP.';
  const linkButton = document.getElementById('link-page-file');
  linkButton.hidden = linked;
  linkButton.onclick = linked ? null : () => linkSelectedFile(ext,file);
  const restore = document.getElementById('reset-file');
  restore.hidden = !canRestoreFile(file);
  restore.textContent = file.pageIndex != null ? 'Restore visual' : 'Restore file';
  document.getElementById('delete-file').disabled = file.pageIndex != null && _projectData.pages.length === 1;
  updateCaret();
}
function updateCaret() {
  if (!currentFile) return;
  learning.refresh();
  const state = sourceEditor.state;
  const caret = state?.selection.main.head;
  const line = state?.doc.lineAt(caret);
  document.getElementById('code-position').textContent = line ? 'Ln '+line.number+', Col '+(caret-line.from+1) : '';
}
function editSource(refresh = true) {
  if (!currentFile || currentFile.binary || STATE.currentMode !== 'code') return;
  pushUndoDebounced();
  writeSiteFile(currentFile,editedSource());
  sourceSelectionChanged();
  updateSourceInfo();
  if (currentFile.pageIndex!=null && workspace.dataset.browser!=='files') renderLayoutList();
  if (refresh) {
    textEditing = false;
    editRanges = [];
    clearTimeout(previewTimer);
    previewTimer = setTimeout(refreshSitePreview,220);
  }
}

function fileLinked(file) {
  const sources = pageCodeSources();
  return sources.css.some(s=>s.path===file.path) || sources.js.some(s=>s.path===file.path);
}
function linkSelectedFile(ext,file=currentFile) {
  const page = siteFiles.get(selectedPagePath());
  const url = escAttr(relativeFilePath(page.path,file.path));
  const tag = ext === 'css' ? '<link rel="stylesheet" href="' + url + '">' : '<script src="' + url + '"><\/script>';
  const end = ext === 'css' ? /<\/head>/i : /<\/body>/i;
  pushUndo();
  if (layerPage().codeHTML==null) {
    // Extra resources on a generated page must not freeze the visual layout.
    (layerPage().linkedFiles ??= []).push(file.path);
    siteFiles=publicSiteFiles(_projectData);
    siteFiles.set(file.path,file);
  } else writeSiteFile(page, end.test(page.content) ? page.content.replace(end,(_projectData.projectType==='plain' ? '  ' : '') + tag + '\n$&') : page.content + '\n' + tag);
  if (STATE.currentMode==='visual') return openFileProperties(file.path);
  renderCodeScope();
  updateSourceInfo();
  refreshSitePreview();
}

function filePathTaken(files,path) {
  const b = path.toLowerCase();
  return [...files.keys()].some(name=>{
    const a = name.toLowerCase();
    return a===b || a.startsWith(b+'/') || b.startsWith(a+'/');
  });
}
function fileAction(action,folder='',targetPath,selection,nextFocus) {
  if (action==='delete' && !selection && !targetPath && builderSelection.fileGroup) return builderSelection.deleteGroup();
  const files = publicSiteFiles(_projectData);
  const activePath = currentFile?.path || propertyPath || selectedPagePath();
  const file = files.get(targetPath || activePath);
  if (!file || (action==='reset' && !canRestoreFile(file))) return;
  const removing=action==='delete' ? [...(selection || [file.path])].map(path=>files.get(path)) : [];
  if (removing.some(f=>!f)) return;
  if (removing.filter(f=>f.pageIndex!=null).length>=_projectData.pages.length) {
    toast('Keep at least one HTML page. Deselect a page and try again.','info');
    return;
  }
  const form = fileDialog.querySelector('form');
  const input = form.elements.path;
  const naming = ['new','rename','folder'].includes(action);
  const folderAction = action==='folder' || action==='removeFolder';
  document.getElementById('path-label').textContent = folderAction ? 'Folder path' : 'File path';
  const titles = {folder:'New folder', removeFolder:'Remove empty folder', new:'New file', rename:'Rename file', delete:'Delete file', reset:'Restore file'};
  const messages = {
    folder:'Enter a folder name or a nested path such as assets/photos. Empty folders are included in your ZIP.',
    removeFolder:'Remove '+folder+'/? You can undo this change.',
    new:'Create an HTML page or a CSS, JS, JSON, XML, Markdown or text file.',
    rename:file.path === 'index.html' ? 'Most hosts need index.html to open your homepage. Renaming it can break your public site.' : 'Local HTML and CSS links will be updated. Check any paths written inside scripts.',
    delete:'Remove ' + file.path + ' from the site? Check links that still point to this file. You can undo this change.',
    reset:file.pageIndex != null ? 'Replace the custom HTML in '+file.path+' with its saved visual layout?' : 'Remove your edits to ' + file.path + '?'
  };
  if (removing.length>1) {
    titles.delete='Delete '+removing.length+' files';
    messages.delete='Remove '+removing.map(f=>f.path).join(', ')+'? Check links to these files. One undo restores them all.';
  }
  fileDialog.querySelector('h2').textContent = titles[action];
  document.getElementById('file-message').textContent = messages[action];
  input.parentElement.hidden = input.disabled = !naming;
  input.value = action === 'rename' ? file.path : folder ? folder+'/' : '';
  input.placeholder = folderAction ? 'assets/photos' : 'assets/menu.css';
  const error = form.querySelector('[role=alert]');
  error.textContent = '';
  form.querySelector('[type=submit]').textContent = action === 'new' ? 'Create file' : action==='folder' ? 'Create folder' : titles[action];
  form.querySelector('[type=button]').onclick = () => fileDialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    const path = folderAction ? input.value.trim().replace(/\/$/,'') : input.value.trim();
    if (folderAction) {
      const dirs=new Set(projectFolders(_projectData));
      const names=[...files.keys(),...dirs];
      const lower=path.toLowerCase();
      if (!validFolderPath(path)) {
        error.textContent='Use letters, numbers, dashes or underscores. Separate nested folders with a slash.';
        return;
      }
      if (action==='folder' && (filePathTaken(files,path) ||
          names.some(name=>name.toLowerCase()===lower || name.toLowerCase().startsWith(lower+'/')))) {
        error.textContent='That path is already in use.';
        return;
      }
      if (action==='removeFolder' && (!dirs.has(path) || names.some(name=>name.startsWith(path+'/')))) {
        error.textContent='Only empty folders can be removed.';
        return;
      }
      pushUndo();
      if (action==='folder') {
        const parts=path.split('/');
        for (let i=1;i<=parts.length;i++) dirs.add(parts.slice(0,i).join('/'));
      } else dirs.delete(path);
      sourceState().folders=[...dirs];
      fileDialog.close();
      const focus=action==='folder' ? path : path.split('/').slice(0,-1).join('/');
      renderFileTree(focus);
      if (!focus) document.getElementById('new-folder').focus();
      return;
    }
    if (naming) {
      const ext = path.split('.').pop();
      if (!safeSitePath(path) || !/^(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)+$/.test(path)) {
        error.textContent = 'Use letters, numbers, dashes and underscores with a file extension. Backup filenames are reserved.';
        return;
      }
      if (action === 'new' ? !['html','css','js','txt','json','xml','md'].includes(ext) : ext !== file.path.split('.').pop()) {
        error.textContent = action === 'new' ? 'Choose one of the supported file types.' : 'Keep the original file extension.';
        return;
      }
      if (filePathTaken(files,path)) {
        error.textContent = 'That path is already in use.';
        return;
      }
    }
    pushUndo();
    let next = path;
    if (action === 'new') {
      if (path.endsWith('.html')) {
        const slug = path.slice(0,-5);
        _projectData.pages.push(newSitePage(_projectData,slug.split('/').pop(),slug));
      } else sourceState().added[path] = path.endsWith('.json') ? '{}\n' : '';
    } else if (action === 'rename') {
      renameSiteFile(file,path,files);
    } else if (action === 'delete') {
      const deleted=new Set(removing.map(f=>f.path));
      const activePage=layerPage();
      for (const page of _projectData.pages) {
        if (page.linkedFiles) page.linkedFiles=page.linkedFiles.filter(path=>!deleted.has(path));
      }
      for (const entry of removing.sort((a,b)=>(b.pageIndex??-1)-(a.pageIndex??-1))) {
        if (entry.pageIndex!=null) _projectData.pages.splice(entry.pageIndex,1);
        else if (entry.added) delete sourceState().added[entry.path];
        else {
          sourceState().paths[entry.key]=null;
          delete sourceState().edits[entry.key];
        }
      }
      const index=_projectData.pages.indexOf(activePage);
      if (index<0) clearBuilderSelection();
      STATE.currentPageIndex=index<0 ? Math.min(STATE.currentPageIndex,_projectData.pages.length-1) : index;
      next=deleted.has(activePath) ? nextFocus || selectedPagePath() : activePath;
    } else {
      if (file.pageIndex != null) delete _projectData.pages[file.pageIndex].codeHTML;
      else delete sourceState().edits[file.key];
      next = file.path;
    }
    if (action!=='delete' && targetPath && targetPath!==activePath) next = activePath;
    fileDialog.close();
    if (STATE.currentMode==='code') {
      openSiteFile(next);
      sourceEditor.focus();
    } else openFileProperties(next || selectedPagePath());
    if (action==='rename') filePositions.delete(file.path);
    for (const removed of removing) filePositions.delete(removed.path);
    if (selection && nextFocus && !isMobile()) builderSelection.focusFile(nextFocus);
  };
  showBuilderScreen(fileDialog);
  if (naming) {
    input.focus();
    if (folder) input.setSelectionRange(input.value.length,input.value.length);
    else input.select();
  }
}
document.getElementById('new-folder').onclick = ()=>fileAction('folder');
for (const action of ['new','rename','delete','reset']) {
  document.getElementById(action+'-file').onclick = () => fileAction(action);
}
document.querySelector('#file-asset input').onchange = async event => {
  const file = currentFile;
  const asset = event.target.files[0];
  event.target.value = '';
  if (!asset) return;
  if (asset.type !== file.type) { toast('Choose an image of type ' + file.type,'error'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    if (file !== currentFile) return;
    pushUndo();
    writeSiteFile(file,reader.result.split(',')[1]);
    openSiteFile(file.path);
  };
  reader.readAsDataURL(asset);
};

function fileDataURL(file) {
  return 'data:' + file.type + (file.binary ? ';base64,' + file.content : ';charset=utf-8,' + encodeURIComponent(file.content));
}
// During a preview swap the browser can deliver the first click to the iframe
// element itself. Ask the matching document to pick the layer at that point.
// Normal clicks inside the document never bubble through this handler.
visualSource.querySelector('iframe').addEventListener('click',event=>{
  const frame=event.currentTarget;
  if (!event.detail || frame.inert || !frame.getClientRects().length) return;
  const rect=frame.getBoundingClientRect();
  frame.contentWindow.postMessage({
    pickPreview:Number(frame.dataset.preview), shiftKey:event.shiftKey,metaKey:event.metaKey,ctrlKey:event.ctrlKey,
    x:event.clientX-rect.left, y:event.clientY-rect.top
  },'*');
});
// This function is serialized into the sandbox. It has no access to the builder DOM.
function previewBridge(id, top, visual, bindContext, install, applyPatch, draw, animate, grid) {
  const send = data => parent.postMessage({preview:id,...data},'*');
  if (top) window.addEventListener('load', () => window.scrollTo({top,behavior:'instant'}));
  window.addEventListener('scroll', () => send({scroll:window.scrollY}), {passive:true});
  window.addEventListener('error',e => send({error:e.message || 'Script error'}));
  bindContext?.(document,'data-editor-layer',send);
  if (visual) {
    const start=install?.(document,'data-editor-layer',(layer,text)=>send({canvasText:Number(layer),text}),
      (layer,value)=>send({rangeLayer:Number(layer),value}));
    const layout=grid?.(document,'data-editor-layer',gridEdit=>send({gridEdit}));
    const motion=animate?.(document,'data-editor-layer',motionEdit=>send({motionEdit}));
    const configure=draw?.(document,'data-editor-layer',drawing=>send({drawing}));
    if (applyPatch) window.addEventListener('keydown',e=>{
      if (e.defaultPrevented || e.isComposing || e.target.isContentEditable ||
          e.target.closest('input,textarea,select,[role=textbox]') || e.altKey) return;
      const command=e.metaKey || e.ctrlKey;
      if (command ? !/^[zy]$/i.test(e.key) : !['Backspace','Delete','Escape'].includes(e.key)) return;
      e.preventDefault();
      if (!e.repeat) send({canvasKey:command ? (e.shiftKey || e.key.toLowerCase()==='y' ? 'redo' : 'undo') : e.key});
    });
    const pick=(element,event={})=>{
      const target=element?.closest('[data-editor-layer]');
      send({layer:target ? Number(target.dataset.editorLayer) : -1,shiftKey:event.shiftKey,metaKey:event.metaKey,ctrlKey:event.ctrlKey});
    };
    window.addEventListener('message',event=>{
      if (event.source!==parent) return;
      if (event.data?.gridTools) return layout?.(event.data.gridTools);
      if (event.data?.motionTools) return motion?.(event.data.motionTools);
      if (event.data?.svgTools) return configure?.(event.data.svgTools);
      if (event.data?.pickPreview===id) {
        pick(document.elementFromPoint(event.data.x,event.data.y),event.data);
        return;
      }
      if (applyPatch && Number.isInteger(event.data?.patchLayer)) {
        const el=document.querySelector('[data-editor-layer="'+event.data.patchLayer+'"]');
        applyPatch(el,event.data.patch,start);
        return;
      }
      if (!Number.isInteger(event.data?.selectLayer)) return;
      document.querySelectorAll('[data-layer-active]').forEach(el=>el.removeAttribute('data-layer-active'));
      const target = document.querySelector('[data-editor-layer="'+event.data.selectLayer+'"]');
      if (Array.isArray(event.data.selected)) {
        const selected=new Set(event.data.selected);
        for (const el of document.querySelectorAll('[data-editor-layer]')) {
          if (selected.has(Number(el.dataset.editorLayer))) el.setAttribute('data-layer-active','');
        }
      } else target?.setAttribute('data-layer-active','');
      if (event.data.scroll) target?.scrollIntoView({block:'nearest'});
    });
    document.addEventListener('click',event=>{
      event.preventDefault();
      event.stopImmediatePropagation();
      pick(event.target,event);
    },true);
    return;
  }
  document.addEventListener('click',e => {
    const link = e.target.closest('a[href]');
    if (!link || link.getAttribute('href').startsWith('#')) return;
    e.preventDefault();
    if (!e.target.isContentEditable) send({link:link.getAttribute('href')});
  });
  document.addEventListener('input',e => {
    if (e.target.hasAttribute('data-source-index')) send({index:Number(e.target.dataset.sourceIndex),text:e.target.textContent});
  });
}
function markEditableText(doc, nodes) {
  editRanges = [];
  for (const el of doc.querySelectorAll('[data-editor-layer]')) {
    const node = nodes[Number(el.dataset.editorLayer)];
    if (!node || node.children.length || node.texts.length!==1 || !node.loc.endTag ||
        !/^(h[1-6]|p|a|li|span|strong|em|button|label|div|small|blockquote|figcaption|td|th)$/.test(node.tag)) continue;
    const range = node.texts[0].sourceCodeLocation;
    el.dataset.sourceIndex = editRanges.length;
    el.setAttribute('contenteditable','plaintext-only');
    editRanges.push({start:range.startOffset,end:range.endOffset});
  }
  const style = doc.createElement('style');
  style.textContent = '[data-source-index] {cursor:text;outline:1px dashed currentColor;outline-offset:2px} [data-source-index]:focus {outline:2px solid}';
  doc.head.append(style);
}
function displaySite(frame, files, path, run = false, edit = false) {
  const file = files.get(path);
  if (!file) return;
  const doc = document.implementation.createHTMLDocument('');
  const visual = frame === visualSource.querySelector('iframe');
  if (visual || frame===liveFrame) previewTabs.render(files);
  const inspect = frame===liveFrame && STATE.currentMode==='code' && !run && !edit;
  const menuOnly = frame===liveFrame && STATE.currentMode==='visual' && !run && !edit;
  const nodes = visual || inspect || menuOnly || edit ? htmlTree(file.content,true).nodes : null;
  doc.documentElement.innerHTML = nodes ? decorateSource(file.content,nodes) : file.content;
  if (frame===liveFrame) {
    frame.pickSource = inspect || menuOnly ? file.content : null;
    frame.onload = inspect ? ()=>highlightCodeNode(false) : null;
  }
  if (inspect || visual) {
    const css = doc.createElement('style');
    css.textContent = layerOutlineCSS;
    if (visual && _projectData.projectType==='plain') {
      css.textContent += ' :where([data-editor-layer]:is(div,section,header,footer,article,aside,nav):empty) {height:40px;outline:1px dashed currentColor}';
    }
    doc.head.append(css);
  }
  if (visual) {
    for (const el of doc.querySelectorAll('[data-editor-layer]')) {
      el.toggleAttribute('data-edit-text',canvasTextNode(nodes[Number(el.dataset.editorLayer)]));
    }
    frame.pendingLayerPatches=new Map();
    frame.onload = ()=>{showLayerSelection();flushLayerPatches(frame);};
  }
  doc.querySelectorAll('base,meta[http-equiv]').forEach(node => node.remove());
  const linkedStyles = [...doc.querySelectorAll('link[rel~="stylesheet"][href]')]
    .map(link=>files.get(localFilePath(link.getAttribute('href'),path))?.content || '');
  (frame.closest('#full-site-preview') ? fullWidth : canvasWidth).scan(doc,linkedStyles);
  const missing = new Set();
  function embed(url,from) {
    const ref = localFilePath(url,from);
    if (!ref) return url;
    const target = files.get(ref);
    if (!target) { missing.add(ref); return url; }
    if (target.type === 'text/css') {
      const css = mapFileLinks(target.content,ref,asset => {
        const img = files.get(localFilePath(asset,ref));
        return img?.binary ? fileDataURL(img) : asset;
      });
      return fileDataURL({...target,content:css});
    }
    return fileDataURL(target);
  }
  doc.querySelectorAll('link[href],img[src],script[src],source[src],video[poster]').forEach(el => {
    const attr = el.hasAttribute('href') ? 'href' : el.hasAttribute('poster') ? 'poster' : 'src';
    el.setAttribute(attr,embed(el.getAttribute(attr),path));
  });
  for (const node of doc.querySelectorAll('[style]')) node.setAttribute('style',mapFileLinks(node.getAttribute('style'),'inline.css',url=>embed(url,path)));
  for (const node of doc.querySelectorAll('style')) node.textContent = mapFileLinks(node.textContent,'inline.css',url=>embed(url,path));
  if (edit) markEditableText(doc,nodes);
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)),byte => byte.toString(16).padStart(2,'0')).join('');
  const tag = doc.createElement('meta');
  tag.httpEquiv = 'Content-Security-Policy';
  tag.content = "default-src 'none'; base-uri 'none'; form-action 'none'; img-src data:; style-src 'unsafe-inline' data:; font-src data:; script-src " +
    (run ? "'unsafe-inline' data:" : "'nonce-" + nonce + "'");
  const bridge = doc.createElement('script');
  bridge.setAttribute('nonce',nonce);
  if (frame === liveFrame && frame.dataset.path !== path) previewScroll = 0;
  frame.dataset.preview = String(++previewId);
  if (frame.dataset.path !== path) frame.dataset.scroll = '0';
  frame.dataset.path = path;
  bridge.textContent = '(' + previewBridge.toString() + ')(' + previewId + ',' + (frame === liveFrame ? previewScroll : Number(frame.dataset.scroll || 0)) + ',' + (visual || inspect) + (visual || inspect || menuOnly ? ','+bindPreviewContext.toString() : '') + (visual ? ','+installTextEditing.toString()+','+applyCanvasPatch.toString()+','+installSVGDrawing.toString()+','+installMotionCanvas.toString()+','+installGridCanvas.toString() : '') + ');';
  if (!run) doc.querySelectorAll('script').forEach(el=>el.remove());
  doc.head.prepend(tag,bridge);
  frame.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
  if (frame === liveFrame) {
    frame.dataset.running=String(run);
    const runButton = document.getElementById('preview-run');
    runButton.textContent = run && STATE.currentMode==='code' ? 'Stop JS' : 'Run JS';
    runButton.title = run ? 'Reload the preview to select elements' : 'Run scripts in an isolated preview';
    previewStatus.textContent = edit ? (editRanges.length ? 'Edit outlined text to change the HTML.' : 'Add a paragraph or heading to edit text here.')
      : missing.size ? 'Missing file · ' + [...missing].join(', ')
      : run ? 'Running JavaScript in this preview.' : workspace.classList.contains('file-preview') ? 'Live HTML and CSS. Scripts are paused.' : 'Select an element here or in Layers to find its code. Run JS to test interactions.';
  }
}
function refreshSitePreview(run = false) {
  clearTimeout(previewTimer);
  previewTimer=null;
  if (!siteFiles) return;
  document.getElementById('preview-text').setAttribute('aria-pressed',String(textEditing));
  displaySite(liveFrame,siteFiles,selectedPagePath(),run,textEditing);
}
// Rebuild only the preview from the current draft. Never navigate the
// builder or enable a script which hasn't been explicitly run.
document.getElementById('preview-reload').onclick=()=>{
  if (STATE.currentMode==='code' || workspace.classList.contains('file-preview')) {
    return refreshSitePreview(!previewTimer && liveFrame.dataset.running==='true');
  }
  const scroll=workspace.querySelector('.canvas-wrap').scrollTop;
  // A selected keyframe forces the animation to pause. Leave that timeline
  // so the whole page can run according to its actual stylesheet.
  if (animationEditor.active) {
    animationEditor.stop(true);
    renderProps();
  }
  renderCanvas(scroll);
};
document.getElementById('preview-run').onclick = () => {
  const run = liveFrame.pickSource!=null || textEditing;
  textEditing = false;
  refreshSitePreview(run);
};
document.getElementById('preview-text').onclick = () => {
  if (currentFile.path !== selectedPagePath()) openSiteFile(selectedPagePath());
  if (codeSlice) showPageCode();
  textEditing = !textEditing;
  refreshSitePreview();
  showFilePane('preview');
};
function navigatePreview(path) {
  const index = _projectData.pages.findIndex((page,i)=>pageFile(page,i)===path);
  if (index<0) { previewStatus.textContent = 'Only pages in this project open here.'; return; }
  if (STATE.currentMode==='visual') {
    clearBuilderSelection();
    lastFile=null;
    _undoPending=false;
    if (propertyPath===selectedPagePath()) propertyPath=path;
    setPreviewPage(index);
    renderCanvas(0);
    renderLayoutList();
    renderProps();
  } else if (currentFile?.pageIndex != null) {
    openSiteFile(path);
    showFilePane('preview');
  } else {
    clearBuilderSelection();
    setPreviewPage(index);
    refreshBrowserPanel();
    renderCodeScope();
    updateSourceInfo();
    refreshSitePreview();
  }
}
window.addEventListener('message',event => {
  const frame = [liveFrame,fullPreview.querySelector('iframe'),visualSource.querySelector('iframe')].find(el => el.contentWindow === event.source);
  const data = event.data;
  if (!frame || !data || String(data.preview) !== frame.dataset.preview || !STATE.currentProjectId) return;
  if (data.dismissMenu || Object.hasOwn(data,'contextTarget')) {
    const visual=frame===visualSource.querySelector('iframe') && STATE.currentMode==='visual' && layerPage().codeHTML!=null;
    const inspect=frame===liveFrame && frame.pickSource!=null && frame.dataset.path===selectedPagePath() &&
      siteFiles?.get(frame.dataset.path)?.content===frame.pickSource;
    if (visual || inspect) previewContext(frame,data);
    return;
  }
  if (frame === visualSource.querySelector('iframe')) {
    if (Number.isInteger(data.rangeLayer) && STATE.currentMode==='visual') return changeCanvasRange('page:'+data.rangeLayer,data.value);
    if (data.gridEdit) return gridEditor.receive(data.gridEdit);
    if (data.motionEdit) return animationEditor.receive(data.motionEdit);
    if (data.drawing) return svgDrawing.receive(data.drawing);
    if (data.canvasKey && STATE.currentMode==='visual' && document.activeElement===frame &&
        !document.querySelector('dialog[open]') && !builderSelection.fileGroup) {
      if (data.canvasKey==='undo') undo();
      else if (data.canvasKey==='redo') redo();
      else if (['Escape','Delete','Backspace'].includes(data.canvasKey)) window.handleBuilderShortcut({key:data.canvasKey});
      return;
    }
    if (Number.isFinite(data.scroll)) frame.dataset.scroll = String(data.scroll);
    if (Number.isInteger(data.canvasText) && typeof data.text==='string' && STATE.currentMode==='visual' && layerPage().codeHTML!=null) {
      changeLayerText(layerNodes.find(n=>n.id==='page:'+data.canvasText),data.text,true);
    }
    if (Number.isInteger(data.layer) && STATE.currentMode==='visual' && layerPage().codeHTML != null) {
      if (data.layer<0) deselectBlock();
      else selectCanvasLayer(layerNodes.find(n=>n.id==='page:'+data.layer),data);
    }
    return;
  }
  if (typeof data.link === 'string') {
    const path = localFilePath(data.link,frame.dataset.path);
    if (frame === liveFrame && siteFiles) navigatePreview(path);
    else if (frame !== liveFrame) {
      const files = publicSiteFiles(_projectData);
      const page = files.get(path);
      if (page?.pageIndex == null) return;
      if (frame.closest('dialog')) displaySite(frame,files,path,true);
      else switchPage(page.pageIndex);
    }
  }
  if (frame !== liveFrame) return;
  if (Number.isInteger(data.layer) && frame.pickSource!=null && STATE.currentMode==='code' &&
      siteFiles?.get(frame.dataset.path)?.content===frame.pickSource) {
    if (data.ctrlKey || data.metaKey || data.shiftKey) {
      if (currentFile.path!==selectedPagePath()) openSiteFile(selectedPagePath());
      const nodes=htmlTree(pageSource(),true).nodes;
      if (nodes[data.layer]) builderSelection.pickLayer(previewCodeLayer(nodes,nodes[data.layer]),data);
    } else pickPreviewCode(data.layer);
    return;
  }
  if (Number.isFinite(data.scroll)) previewScroll = Math.max(0,data.scroll);
  if (typeof data.error === 'string') previewStatus.textContent = data.error;
  if (!currentFile || !textEditing || typeof data.text !== 'string' || !Number.isInteger(data.index)) return;
  const range = editRanges[data.index];
  if (!range || currentFile.path !== frame.dataset.path) return;
  const text = data.text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const delta = text.length - (range.end - range.start);
  sourceEditor.replace(range.start,range.end,text,true);
  range.end += delta;
  for (const other of editRanges.slice(data.index+1)) { other.start += delta; other.end += delta; }
});
function previewProject() {
  showBuilderScreen(fullPreview);
  const data = codeDialog.open && codeSession?.standalone ? componentDraftData() : _projectData;
  displaySite(fullPreview.querySelector('iframe'),publicSiteFiles(data),selectedPagePath(),true);
}
fullPreview.onclose = () => {
  if (!fullPreview.open) fullPreview.querySelector('iframe').removeAttribute('srcdoc');
};
