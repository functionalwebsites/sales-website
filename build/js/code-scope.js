// The file and preview always contain the full document. Only CodeMirror
// switches to a fragment, with immutable boundaries until the next selection.
const scopeBar = document.getElementById('code-scope');
const originalButton = document.getElementById('code-original');
const sourcePicker = document.getElementById('code-source');
const sourceLists = new WeakMap();
const lastSources = new WeakMap();
let codeSlice = null;
let codePick = null;
function resetCodeScope() {
  codeSlice = codePick = null;
}
function pageSource() {
  return currentFile.content.replace(/\r\n?/g,'\n');
}
function editedSource() {
  if (!codeSlice) return sourceEditor.value;
  const {before,after} = codeSlice;
  return before + sourceEditor.value + after;
}
function pagePosition() {
  if (!codeSlice) return {...sourceEditor.position,state:sourceEditor.state};
  if (codeSlice.sourceId) cacheFilePosition(currentFile.path+codeSlice.sourceId,sourceEditor.position);
  const {position,from,to} = codeSlice;
  const {state} = position;
  // Treat a visit to a fragment as one undoable change in page history.
  if (state.sliceDoc(from,to)===sourceEditor.value) return position;
  return {...position,state:state.update({changes:{from,to,insert:sourceEditor.value}}).state};
}
function initializeCodeScope() {
  resetCodeScope();
  if (currentFile.pageIndex!=null && (activeLayer || STATE.selectedBlockId)) {
    buildLayers();
    const entry = currentLayer() || layerNodes.find(n=>n.block?.id===STATE.selectedBlockId);
    if (entry) codePick = layerCodeNode(entry,htmlTree(pageSource(),true).nodes);
  }
  renderCodeScope();
}

// Read the draft without running scripts or requesting URLs. Keep the same
// LF offsets as CodeMirror and prefer linked project files over inline blocks.
function pageCodeSources() {
  const page = siteFiles.get(selectedPagePath());
  const cached = sourceLists.get(page);
  if (cached?.content===page.content) return cached.sources;
  const sources = {css:[],js:[],hasStyle:false};
  const inline = {css:[],js:[]};
  const seen = new Set();
  const html = page.content.replace(/\r\n?/g,'\n');
  function visit(node) {
    const tag = node.tagName;
    if (tag==='template' || tag==='noscript') return;
    if (node.attrs?.some(a=>a.name==='style' && a.value.trim())) sources.hasStyle=true;
    if (tag==='link' || tag==='style' || tag==='script') {
      const attrs = Object.fromEntries(node.attrs.map(a=>[a.name,a.value]));
      const type = attrs.type?.trim().toLowerCase();
      const language = tag==='script' ? 'js' : 'css';
      if (tag==='link' && !attrs.rel?.toLowerCase().split(/\s+/).includes('stylesheet')) return;
      if (type && (language==='css' ? type!=='text/css' :
          !/^(module|(?:text|application)\/(?:java|ecma)script)$/.test(type))) return;
      if (tag==='link' || (tag==='script' && attrs.src!=null)) {
        const path = localFilePath((tag==='link' ? attrs.href : attrs.src)?.trim(),page.path);
        const file = siteFiles.get(path);
        if (file && !file.binary && path.toLowerCase().endsWith('.'+language) && !seen.has(path)) {
          seen.add(path);
          sources[language].push({path,id:path,label:path});
        }
      } else {
        const loc = node.sourceCodeLocation;
        if (!loc?.endTag) return;
        if (tag==='style' && html.slice(loc.startTag.endOffset,loc.endTag.startOffset).trim()) sources.hasStyle=true;
        const n = inline[language].length+1;
        inline[language].push({language,id:'#'+tag+n,label:'Inline '+language.toUpperCase()+' '+n,
          from:loc.startTag.endOffset,to:loc.endTag.startOffset});
      }
      return;
    }
    for (const child of node.childNodes || []) visit(child);
  }
  visit(EditorKit.parse(html,{sourceCodeLocationInfo:true}));
  sources.css.push(...inline.css);
  sources.js.push(...inline.js);
  sourceLists.set(page,{content:page.content,sources});
  return sources;
}
function renderSourceButtons() {
  const sources = pageCodeSources();
  const page = layerPage();
  const last = lastSources.get(page) || {};
  lastSources.set(page,last);
  document.getElementById('scope-page').title = selectedPagePath();
  document.getElementById('move-css').hidden = !sources.hasStyle || page.codeHTML==null ||
    isComponentEditor() || codeSlice?.language==='js' ||
    (currentFile.pageIndex==null && !sources.css.some(s=>s.path===currentFile.path));
  sourcePicker.hidden = true;
  for (const language of ['css','js']) {
    const button = document.getElementById('scope-'+language);
    const list = sources[language];
    const active = list.find(s=>s.id===(codeSlice?.sourceId || currentFile.path));
    button.hidden = !list.length;
    button.setAttribute('aria-pressed',String(!!active));
    if (!list.length) continue;
    if (active) last[language] = active.id;
    const target = list.find(s=>s.id===last[language]) || list[0];
    button.title = target.label;
    button.onclick = ()=>showLanguageSource(target);
    if (active && list.length>1) {
      sourcePicker.hidden = false;
      sourcePicker.setAttribute('aria-label',language==='css' ? 'CSS source' : 'JavaScript source');
      sourcePicker.replaceChildren(...list.map(s=>new Option(s.label,s.id)));
      sourcePicker.value = active.id;
      sourcePicker.onchange = ()=>showLanguageSource(list[sourcePicker.selectedIndex]);
    }
  }
}
function showLanguageSource(source) {
  if (source.path) {
    if (currentFile.path!==source.path) openSiteFile(source.path);
    return sourceEditor.focus();
  }
  if (codeSlice?.sourceId===source.id) return sourceEditor.focus();
  if (currentFile.pageIndex==null) openSiteFile(selectedPagePath());
  openCodeFragment('inline',source);
}

// Authored pages use paired comments around linked copies. Look only at
// siblings in the parsed tree so text in scripts can't become a boundary.
function linkedCodeRange(node) {
  const siblings = node.raw.parentNode.childNodes;
  const i = siblings.indexOf(node.raw);
  const marker = siblings.slice(0,i).reverse().find(n=>n.nodeName==='#comment' && /^\/?fw-component:/.test(n.data));
  if (!marker?.data.startsWith('fw-component:')) return;
  const end = siblings.slice(i+1).find(n=>n.nodeName==='#comment' && n.data==='/'+marker.data);
  if (!end) return;
  const id = marker.data.slice('fw-component:'.length);
  return {key:id.startsWith('component-') ? id : id.replace(/-\d+$/,''),
    from:marker.sourceCodeLocation.endOffset,to:end.sourceCodeLocation.startOffset};
}
// Some presets (e.g. Contact) generate consecutive sibling blocks. Include
// only adjacent parts of the same recipe, stopping at custom content or a repeat.
function recipeCodeRange(node,block) {
  const range = {from:node.loc.startOffset,to:node.loc.endOffset,key:block.componentId || block.recipeKey};
  if (!block.recipeKey || block.componentId) return range;
  const siblings = node.raw.parentNode.childNodes;
  for (const step of [-1,1]) {
    let part = block.recipePart;
    for (let i=siblings.indexOf(node.raw)+step; siblings[i]; i+=step) {
      const raw = siblings[i];
      if (raw.nodeName==='#text' && !raw.value.trim()) continue;
      const id = raw.attrs?.find(a=>a.name==='data-fw-block')?.value;
      const next = id && findBlockById(id);
      if (next?.recipeKey!==range.key || next.recipePart!==part+step) break;
      part += step;
      if (step<0) range.from = raw.sourceCodeLocation.startOffset;
      else range.to = raw.sourceCodeLocation.endOffset;
    }
  }
  return range;
}
function codeTargets() {
  if (!codePick) return {};
  const range = n=>({from:n.loc.startOffset,to:n.loc.endOffset});
  const element = range(codePick);
  let section,design;
  for (let n=codePick;n;n=n.parent) {
    if (!section && n!==codePick && /^(section|article|aside|header|footer|nav|form)$/.test(n.tag)) section=range(n);
    const block = n.attrs['data-fw-block'] && findBlockById(n.attrs['data-fw-block']);
    if (block?.recipeKey || block?.componentId) design ??= recipeCodeRange(n,block);
    design ??= linkedCodeRange(n);
  }
  if (!section && !design && codePick.parent?.tag==='div') {
    section = {...range(codePick.parent),container:true};
  }
  if (section && section.from===design?.from && section.to===design.to) section=null;
  return {element,section,design};
}
function renderCodeScope() {
  renderSourceButtons();
  const targets = codeTargets();
  const key = targets.design?.key;
  const component = key?.startsWith('component-');
  const layout = key?.startsWith('layout-');
  const mode = codeSlice?.mode || 'page';
  for (const button of scopeBar.querySelectorAll('[data-scope]')) {
    const name = button.dataset.scope;
    button.hidden = name!=='page' && !targets[name] && name!==mode;
    button.setAttribute('aria-pressed',String(mode===name && currentFile.pageIndex!=null));
    if (name==='section' && targets.section) button.textContent = targets.section.container ? 'Container <div>' : 'Section';
    if (name==='element') button.textContent = codePick ? 'Element <'+codePick.tag+'>' : 'Element';
    if (name==='design' && key) button.textContent = (component ? 'Component' : layout ? 'Layout' : 'Preset')+' copy';
  }
  const active = scopeBar.querySelector('[aria-pressed=true]');
  scopeBar.parentElement.querySelector('.cm-content')?.setAttribute('aria-labelledby',
    active ? 'file-path '+active.id : 'file-path');
  originalButton.hidden = !key || !(component ? savedComponentIds().includes(key) :
    layout ? Object.hasOwn(layoutLabels,key.slice(7)) : Object.hasOwn(sectionPresets,key));
  originalButton.onclick = ()=>openSectionCode(key);
  const draw=document.getElementById('code-draw');
  draw.hidden=codePick?.raw.namespaceURI!=='http://www.w3.org/2000/svg';
  draw.onclick=()=>{
    // Keep the selected tag, even when the user opened just its code slice.
    const nodes=htmlTree(pageSource(),true).nodes;
    const entry=previewCodeLayer(nodes,nodes[codePick.index]);
    if (!entry) return;
    activateLayer(entry);
    inspectedLayer=rememberInspector();
    setWorkspacePanels(workspace.dataset.browser,'both',{drawSVG:true});
  };
}
function highlightCodeNode(scroll) {
  if (liveFrame.pickSource==null || liveFrame.dataset.path!==currentFile?.path) return;
  let selected;
  if (builderSelection.layerGroup) {
    const html=pageSource(),nodes=htmlTree(html,true).nodes;
    const ids=new Set(builderSelection.layerIds());
    selected=layerNodes.filter(e=>ids.has(e.id)).map(e=>layerCodeNode(e,nodes,html)?.index);
  }
  liveFrame.contentWindow.postMessage({selectLayer:codePick?.index ?? -1,selected,scroll},'*');
}
function sourceSelectionChanged() {
  if (currentFile.pageIndex==null) return;
  if (!codePick && !codeSlice) return renderSourceButtons();
  // Never reuse offsets after free-form page edits. While typing a fragment,
  // keep both sides fixed even if its tag is temporarily incomplete.
  codePick = null;
  if (codeSlice && !codeSlice.language && /\S/.test(sourceEditor.value)) {
    const start = codeSlice.from + sourceEditor.value.search(/\S/);
    codePick = htmlTree(pageSource(),true).nodes.find(n=>n.loc.startOffset===start &&
      n.loc.endOffset<=codeSlice.from+sourceEditor.value.length);
  }
  if (layerPage().codeHTML!=null) {
    activeLayer = codePick ? 'page:'+codePick.index : null;
    STATE.selectedBlockId = null;
  }
  renderCodeScope();
}
function leaveCodeSlice() {
  if (!codeSlice) return;
  const position = pagePosition();
  codeSlice = null;
  sourceEditor.create(currentFile,position);
}
function showPageCode() {
  if (currentFile.pageIndex==null) openSiteFile(selectedPagePath());
  leaveCodeSlice();
  renderCodeScope();
  updateSourceInfo();
  if (codePick) sourceEditor.select(codePick.loc.startOffset,codePick.loc.startTag.endOffset);
  else sourceEditor.focus();
}
function showCodeSlice(mode) {
  const target = codeTargets()[mode];
  if (!target || codeSlice?.mode===mode) return sourceEditor.focus();
  openCodeFragment(mode,target);
}
function openCodeFragment(mode,target) {
  const {from,to,language,id:sourceId} = target;
  const source = pageSource();
  if (textEditing) {
    textEditing=false;
    refreshSitePreview();
  }
  codeSlice = {mode,from,to,language,sourceId,
    position:pagePosition(),before:source.slice(0,from),after:source.slice(to)};
  const position = sourceId && filePositions.get(currentFile.path+sourceId);
  sourceEditor.create({...currentFile,content:source.slice(from,to)},position || {caret:0,x:0,y:0},language);
  renderCodeScope();
  updateSourceInfo();
  sourceEditor.focus();
}
scopeBar.querySelectorAll('[data-scope]').forEach(button=>{
  button.onclick = ()=>button.dataset.scope==='page' ? showPageCode() : showCodeSlice(button.dataset.scope);
});
function selectCodeNode(node,wholeElement=false) {
  const previousMode = !codeSlice?.language && codeSlice?.mode;
  leaveCodeSlice();
  codePick = node;
  highlightCodeNode(true);
  if (previousMode && !wholeElement) {
    const mode = codeTargets()[previousMode] ? previousMode : 'element';
    return showCodeSlice(mode);
  }
  renderCodeScope();
  updateSourceInfo();
  sourceEditor.select(node.loc.startOffset,wholeElement ? node.loc.endOffset : node.loc.startTag.endOffset);
}
function previewCodeLayer(nodes,node) {
  buildLayers();
  const matches = nodes.filter(n=>n.parent && n.tag===node.tag);
  const entries = layerNodes.filter(n=>n.node.tag===node.tag);
  return layerPage().codeHTML!=null ? layerNodes[node.index] :
    matches.length===entries.length ? entries[matches.indexOf(node)] : null;
}
function pickPreviewCode(index) {
  if (currentFile.path!==selectedPagePath()) openSiteFile(selectedPagePath());
  const nodes = htmlTree(pageSource(),true).nodes;
  const node = nodes[index];
  if (!node) return;
  if (!isMobile() && workspace.classList.contains('panel-right-collapsed')) toggleBuilderPanel('right',false);
  showFilePane('editor');
  const entry = previewCodeLayer(nodes,node);
  clearBuilderSelection();
  if (entry) {
    activeLayer = entry.id;
    STATE.selectedBlockId = entry.block?.id || null;
    for (let up=entry.parent;up;up=up.parent) foldedLayers.delete(up.id);
  }
  inspectedLayer = rememberInspector();
  if (workspace.dataset.browser!=='files') renderHTMLLayers();
  selectCodeNode(node);
}
