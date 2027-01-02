function changeBoundText(block, old, next) {
  const p = block.props;
  const values = [p,...['cards','features','testimonials'].flatMap(k=>Array.isArray(p[k]) ? p[k] : [])];
  for (const obj of values) {
    for (const key of ['text','title','heading','subheading','buttonText','brand','tagline','copyright','intro','desc','name','role','quote','caption','content']) {
      if (typeof obj[key] !== 'string') continue;
      if (obj[key] === old) { obj[key] = next; return true; }
      if (key === 'content' && old && obj[key].includes(old)) {
        obj[key] = obj[key].replace(old,()=>next);
        return true;
      }
    }
  }
  return false;
}
function compatibleEdit(blocks,original,edited,render,page = false,project = _projectData) {
  if (original === edited) return blocks;
  const copy = structuredClone(blocks);
  const byId = new Map();
  walkBuilderBlocks(copy,block=>byId.set(block.id,block));
  const before = htmlTree(original,page).nodes;
  const after = htmlTree(edited,page).nodes;
  if (before.length !== after.length) return null;
  // The section dialog omits internal ownership attributes. Recover them from
  // the matching render so text in a nested column updates its own component.
  let owners = before;
  if (!page && byId.size > 1 && !before.some(n=>n.attrs['data-fw-block'])) {
    const ctx = {...project,_imageMap:{}};
    const marked = renderEnhancedBlock(copy[0],false,ctx) ?? _renderBlockInner(copy[0],false,ctx);
    const tree = htmlTree(marked).nodes;
    if (tree.length===before.length && tree.every((n,i)=>n.tag===before[i].tag)) owners = tree;
  }
  const sameStart = [];
  for (const node of before) {
    const next = after[node.index];
    if (node.tag !== next.tag || node.parent?.index !== next.parent?.index) return null;
    let parent = owners[node.index];
    while (parent && !byId.has(parent.attrs['data-fw-block'])) parent = parent.parent;
    const block = parent ? byId.get(parent.attrs['data-fw-block']) : !page && copy[0];
    const prevTag = original.slice(node.loc.startOffset,node.loc.startTag.endOffset);
    const nextTag = edited.slice(next.loc.startOffset,next.loc.startTag.endOffset);
    if (prevTag !== nextTag) {
      if (!block || rawElementHTML(block) !== null) return null;
      const p = block.props;
      const order = before.slice(parent?.index || 0,node.index).filter(n=>n.tag===node.tag).length;
      for (const key of new Set([...Object.keys(node.attrs),...Object.keys(next.attrs)])) {
        const old = node.attrs[key], value = next.attrs[key] ?? null;
        if (old === value) continue;
        if (!allowedLayerAttribute(key) || (key === 'class' && old?.includes('fw-block') && !value?.includes('fw-block'))) return null;
        if (key === 'id' && node.index === parent?.index && !old && value) p.anchor = value;
        else if (key === 'alt' && block.type==='image') p.alt = escAttr(value || '');
        else if (key === 'href' && ['hero','button','cta'].includes(block.type) && value && !/^\s*javascript:/i.test(value)) {
          p[block.type==='button' ? 'href' : 'buttonHref'] = escAttr(value);
        } else {
          if (/^(href|src|action|formaction)$/.test(key) && /^\s*javascript:/i.test(value)) return null;
          p.htmlAttrs = (p.htmlAttrs || []).filter(a=>a.tag!==node.tag || a.order!==order || a.key!==key);
          p.htmlAttrs.push({tag:node.tag,order,key,value});
        }
      }
      sameStart.push(node.index);
    }
    if (!block || node.texts.length !== next.texts.length) continue;
    for (const [i,text] of node.texts.entries()) {
      const prior = text.sourceCodeLocation, updated = next.texts[i].sourceCodeLocation;
      const old = original.slice(prior.startOffset,prior.endOffset);
      const value = edited.slice(updated.startOffset,updated.endOffset);
      if (old !== value && old.trim()) changeBoundText(block,old,value);
    }
  }
  const result = render(copy);
  if (result === edited) return copy;
  if (!sameStart.length) return null;
  // Attribute order and quote style may change on regeneration, but nothing else.
  const rendered = htmlTree(result,page).nodes;
  const differences = [];
  for (const i of sameStart) {
    const a = rendered[i], b = after[i];
    if (!a || a.tag !== b.tag || Object.keys(a.attrs).length !== Object.keys(b.attrs).length ||
        Object.keys(a.attrs).some(k=>a.attrs[k] !== b.attrs[k])) return null;
    differences.push({from:a.loc.startOffset,to:a.loc.startTag.endOffset,value:edited.slice(b.loc.startOffset,b.loc.startTag.endOffset)});
  }
  return patchSource(result,differences) === edited ? copy : null;
}
function generatedPageSource(index,blocks) {
  const page = {..._projectData.pages[index],blocks};
  delete page.codeHTML;
  const pages = _projectData.pages.slice();
  pages[index] = page;
  const data = {..._projectData,pages};
  const path = pageFile(page,index);
  return generatedFileLinks(data,compileDesignerPageHTML(data,index,buildImageAssetMap(data)),path,path);
}
function reconcilePage(index) {
  const page = _projectData.pages[index];
  if (page?.codeHTML == null || !page.blocks.length) return;
  const render = blocks=>generatedPageSource(index,blocks);
  const original = render(page.blocks);
  let blocks = compatibleEdit(page.blocks,original,page.codeHTML,render,true);
  // A single hand-written subtree may change shape without changing any presets.
  // Require identical surroundings and an exact export before accepting the edit.
  if (!blocks) {
    const candidates = [];
    walkBuilderBlocks(page.blocks,block=>candidates.push(block));
    for (const block of candidates) {
      const nested = block.type==='element' && block.props.blocks?.length;
      const source = nested
        ? renderBlock(block,false,{..._projectData,_imageMap:buildImageAssetMap(_projectData)})
        : rawElementHTML(block);
      if (!source) continue;
      const from = original.indexOf(source);
      if (from < 0 || from !== original.lastIndexOf(source)) continue;
      const prefix = original.slice(0,from), suffix = original.slice(from+source.length);
      if (!page.codeHTML.startsWith(prefix) || !page.codeHTML.endsWith(suffix)) continue;
      const replacement = page.codeHTML.slice(from,page.codeHTML.length-suffix.length);
      const roots = htmlTree(replacement).nodes.filter(node=>!node.parent);
      if (roots.length!==1 || roots[0].loc.startOffset!==0 || roots[0].loc.endOffset!==replacement.length) continue;
      const copy = structuredClone(page.blocks);
      const child = findBlockContext(block.id,copy)?.block;
      if (!child) continue;
      if (nested) {
        // Only move the opening tag back into the container's own HTML.
        // Its children are rendered separately and keep their editing controls.
        const before = htmlTree(source).nodes[0];
        if (before?.tag!==roots[0].tag || !before.loc.endTag || !roots[0].loc.endTag) continue;
        if (source.slice(before.loc.startTag.endOffset)!==replacement.slice(roots[0].loc.startTag.endOffset)) continue;
        child.props.code = replacement.slice(0,roots[0].loc.startTag.endOffset)+block.props.code.slice(before.loc.startTag.endOffset);
      } else if (child.props.blocks?.length) continue;
      else if (block.props.sectionCode?.html) child.props.sectionCode.html = replacement;
      else child.props.code = replacement;
      if (render(copy)===page.codeHTML) { blocks=copy; break; }
    }
  }
  if (blocks) {
    page.blocks = blocks;
    delete page.codeHTML;
  }
}
function mergeSectionEdits(block,html,project = _projectData) {
  const render = ([candidate])=>sectionSource(rawSectionDraft(candidate,project).html,false,candidate).html;
  const merged = compatibleEdit([block],render([block]),html,render,false,project)?.[0];
  if (merged || !/\sstyle\s*=/.test(html)) return merged;
  // Presets saved before the source editor separated styles used inline CSS.
  const legacy = ([candidate])=>rawSectionDraft(candidate,project).html;
  return compatibleEdit([block],legacy([block]),html,legacy,false,project)?.[0];
}

const htmlPalette = [
  ['Text', {h1:'Heading 1',h2:'Heading 2',h3:'Heading 3',h4:'Heading 4',h5:'Heading 5',h6:'Heading 6',p:'Paragraph',a:'Link',button:'Button',span:'Span',strong:'Strong',em:'Emphasis',blockquote:'Quote',pre:'Preformatted',code:'Code',br:'Line break',hr:'Divider'}],
  ['Structure', {div:'Container',section:'Section',article:'Article',header:'Header',nav:'Navigation',aside:'Aside',footer:'Footer'}],
  ['Interactive',{details:'Disclosure'}],
  ['HTML + CSS',{grid:'CSS Grid'}],
  ['Lists and tables', {ul:'Bulleted list',ol:'Numbered list',li:'List item',table:'Table'}],
  ['Media', {img:'Image',svg:'SVG',figure:'Figure',video:'Video',audio:'Audio'}],
  ['Forms', {form:'Form',label:'Label',input:'Input',range:'Range slider',textarea:'Text area',select:'Select',option:'Option',fieldset:'Fieldset',progress:'Progress bar',meter:'Meter'}]
];
for (const [title,items] of Object.entries(elementLibrary)) {
  let group=htmlPalette.find(([name])=>name===title);
  if (!group) htmlPalette.push(group=[title,{}]);
  for (const [key,[name]] of Object.entries(items)) group[1][key]=name;
}
function htmlSnippet(tag,label) {
  if (Object.hasOwn(elementExamples,tag)) {
    const template=elementExamples[tag][1];
    return template.includes('@id') ? template.replaceAll('@id',exampleId(tag)) : template;
  }
  if (['div','section','article','header','aside','footer'].includes(tag)) return '<'+tag+'></'+tag+'>';
  return ({
    grid:'<div style="display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 80px 80px; gap: 16px;">\n  <div>Grid item 1</div>\n  <div>Grid item 2</div>\n  <div>Grid item 3</div>\n  <div>Grid item 4</div>\n</div>',
    a:'<a href="#">Link</a>',button:'<button type="button">Button</button>',
    ul:'<ul><li>List item</li></ul>',ol:'<ol><li>List item</li></ol>',
    table:'<table><thead><tr><th scope="col">Heading</th></tr></thead><tbody><tr><td>Cell</td></tr></tbody></table>',
    img:'<img alt="Describe this image">',figure:'<figure><img alt="Describe this image"><figcaption>Caption</figcaption></figure>',
    video:'<video controls></video>',audio:'<audio controls></audio>',
    svg:'<svg viewBox="0 0 480 300" width="100%" role="img" aria-label="Describe this drawing"></svg>',
    progress:'<progress value="40" max="100" aria-label="Upload progress"></progress>',
    meter:'<meter value="6" min="0" max="10" low="3" high="8" optimum="9" aria-label="Battery level"></meter>',
    details:'<details><summary>Show details</summary><p>Details</p></details>',
    form:'<form><label>Email <input type="email" name="email"></label><button type="submit">Submit</button></form>',
    input:'<input type="text" aria-label="Your name" placeholder="Your name">',
    range:'<input type="range" min="0" max="100" step="1" value="50" aria-label="Volume">',
    textarea:'<textarea aria-label="Message" placeholder="Message"></textarea>',
    select:'<select aria-label="Choose an option"><option>Option</option></select>',
    fieldset:'<fieldset><legend>Group</legend></fieldset>',
    nav:'<nav><a href="index.html">Home</a></nav>',br:'<br>',hr:'<hr>'
  })[tag] || '<'+tag+'>'+label+'</'+tag+'>';
}
function mountPalette() {
  const holder = document.getElementById('element-list');
  for (const [label,items] of htmlPalette) {
    const group = document.createElement('details');
    group.open = true;
    group.dataset.category=label;
    document.getElementById('element-category').append(new Option(label,label));
    const summary = document.createElement('summary');
    summary.textContent = label;
    group.append(summary);
    for (const [tag,name] of Object.entries(items)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.tag = tag;
      button.innerHTML = '<code>&lt;'+paletteTag(tag)+'&gt;</code> '+name;
      button.onclick = () => insertPaletteItem(tag,name);
      group.append(button);
    }
    holder.append(group);
  }
  const category=document.getElementById('element-category');
  const custom=document.createElement('details');
  custom.open=true;
  custom.dataset.category='Custom elements';
  category.add(new Option(custom.dataset.category));
  inspectorControl(custom,'summary',custom.dataset.category);
  const tagName=inspectorControl(custom,'input',null,'input');
  tagName.setAttribute('aria-label','Custom tag name');
  tagName.placeholder='tap-count';
  tagName.autocapitalize='none';
  tagName.spellcheck=false;
  const add=inspectorControl(custom,'button','Add custom tag');
  const note=inspectorControl(custom,'small','Use a hyphen. JavaScript gives the tag behavior.');
  note.setAttribute('role','status');
  const tryIt=inspectorControl(custom,'button','Try in Playground');
  tryIt.onclick=()=>document.getElementById('learn-lab').openLesson('custom');
  function addTag() {
    const name=tagName.value.trim();
    // Use a detached document for name validation. Never register user
    // elements or invoke a custom element constructor in the app.
    if (!/^[a-z][a-z0-9._-]*-[a-z0-9._-]*$/.test(name) ||
        document.implementation.createHTMLDocument('').createElement(name) instanceof HTMLUnknownElement) {
      note.textContent='Use a name like tap-count. Start with a lowercase letter and include a hyphen.';
      tagName.setAttribute('aria-invalid','true');
      tagName.focus();
      return;
    }
    tagName.removeAttribute('aria-invalid');
    note.textContent='Style the tag in Properties. Register behavior in your JavaScript file.';
    insertPaletteItem(name,name==='tap-count' ? 'Score' : 'Custom text',true);
  }
  add.onclick=addTag;
  tagName.onkeydown=event=>{
    if (event.key==='Enter' && !event.isComposing) {event.preventDefault();addTag();}
  };
  holder.append(custom);
  const search=document.getElementById('element-search');
  const notice=document.createElement('small');
  notice.setAttribute('role','status');
  holder.after(notice);
  search.onkeydown=event=>{
    if (event.key!=='ArrowDown' || event.altKey || event.metaKey || event.ctrlKey) return;
    const first=holder.querySelector('details[open]:not([hidden]) :is(button,input):not([hidden])');
    if (first) { event.preventDefault(); first.focus(); }
  };
  category.onchange=()=>{
    search.value='';
    filter();
  };
  search.oninput=()=>{category.value=''; filter();};
  function filter() {
    document.getElementById('left-add-panel').scrollTop=0;
    for (const node of document.querySelectorAll('#left-add-panel > .components-label,#templates-section')) node.hidden=!!category.value;
    filterDesignRows();
    const term = search.value.toLowerCase().trim();
    for (const group of holder.children) {
      if (group===custom) {
        const words='custom html elements tag web components javascript tap-count customelements define '+tagName.value;
        custom.hidden=category.value ? category.value!==custom.dataset.category : !term.split(/\s+/).every(part=>words.includes(part));
        if (term || category.value) custom.open=true;
        continue;
      }
      for (const button of group.querySelectorAll('button')) button.hidden = !learning.matches(button,term);
      group.hidden = category.value ? group.dataset.category!==category.value : !group.querySelector('button:not([hidden])');
      if (term || category.value) group.open = true;
    }
    const found=holder.querySelector('details:not([hidden])');
    notice.textContent=term && !found ? 'No HTML matches. Try a tag or a word like “image”.' : '';
  }
}
mountPalette();

let layerNodes = [];
let activeLayer = null;
const foldedLayers = new Set();
function buildLayers() {
  layerNodes = [];
  const page = layerPage();
  function collect(source,block,parent,documentMode = false) {
    const parsed = htmlTree(source,documentMode).nodes;
    const included = new Map();
    // Plain HTML children have no editor IDs in the exported document. Match
    // their offsets in render order, including identical siblings.
    const childrenAt = new Map();
    let cursor = 0;
    if (block && block.type!=='element') for (const child of getBlockChildGroups(block).flat()) {
      if (child.type==='element') {
        const markup = child.props.blocks?.length ? renderBlock(child,false,_projectData) : child.props.code;
        const at = source.indexOf(markup,cursor);
        if (at<0 || !markup) continue;
        childrenAt.set(at,child.id);
        cursor = at+markup.length;
      } else {
        const at = source.indexOf('data-fw-block="'+child.id+'"',cursor);
        if (at>=0) cursor=at;
      }
    }
    for (const node of parsed) {
      if (node.parent && !included.has(node.parent)) continue;
      const up = included.get(node.parent) || parent;
      const nestedId = childrenAt.get(node.loc.startOffset) || node.attrs['data-fw-block'];
      if (block && rawElementHTML(block) === null && nestedId && nestedId !== block.id) {
        const nested = findBlockById(nestedId);
        if (nested && findBlockContext(nestedId,getBlockChildGroups(block).flat())) {
          collect(blockSource(nested),nested,up);
          continue;
        }
      }
      const entry = {id:(block?.id || 'page')+':'+node.index,source,block,node,parent:up,children:[]};
      included.set(node,entry);
      up?.children.push(entry);
      layerNodes.push(entry);
      if (block?.type==='element' && node.index===0) {
        for (const child of block.props.blocks || []) collect(blockSource(child),child,entry);
      }
    }
  }
  if (page.codeHTML != null) collect(page.codeHTML,null,null,true);
  else for (const block of page.blocks) collect(blockSource(block),block,null);
}
function blockSource(block) {
  return rawElementHTML(block) ?? renderBlock(block,false,{..._projectData,_imageMap:buildImageAssetMap(_projectData)});
}
function currentLayer() { return layerNodes.find(n=>n.id===activeLayer); }
function layerLabel(entry) {
  const {node} = entry;
  const name = node.attrs.id ? '#'+node.attrs.id : layerText(node) || node.attrs.alt || node.attrs['aria-label'] || '';
  return '<'+node.tag+'> '+name.slice(0,55);
}
function renderHTMLLayers(reuseTree=false) {
  const list = document.getElementById('layout-list');
  if (!_projectData || !list) return;
  const previous = list.contains(document.activeElement) && document.activeElement.dataset.layer;
  if (!reuseTree) buildLayers();
  syncInsertPosition();
  list.replaceChildren();
  if (!layerNodes.length) {
    list.textContent = isComponentEditor() ? 'Choose Elements to start your design.' : 'Add an element or write HTML in Code.';
    return;
  }
  const selected = currentLayer() || layerNodes.find(n=>n.block?.id === (STATE.selectedBlockId || STATE.selectedColumn?.parentId));
  function row(entry,depth) {
    const el = document.createElement('div');
    const label = layerLabel(entry);
    el.setAttribute('role','treeitem');
    el.setAttribute('aria-label',label);
    el.setAttribute('aria-selected',String(selected===entry));
    el.dataset.layer = entry.id;
    el.tabIndex = (selected || layerNodes[0]) === entry ? 0 : -1;
    const line = document.createElement('div');
    line.className = 'layer-line';
    line.style.paddingInlineStart = Math.min(depth*12,96)+'px';
    if (entry.block && !entry.parent && !entry.node.index) {
      line.classList.add('layout-item');
      line.dataset.blockId = entry.block.id;
    }
    const disclosure = document.createElement('span');
    disclosure.setAttribute('aria-hidden','true');
    if (entry.children.length) {
      const open = !foldedLayers.has(entry.id);
      disclosure.textContent = open ? '−' : '+';
      disclosure.onclick = e=>{ e.stopPropagation(); toggleLayer(entry,open); };
      el.setAttribute('aria-expanded',String(open));
    }
    const text = document.createElement('span');
    const tag = document.createElement('code');
    tag.textContent = '<'+entry.node.tag+'>';
    text.append(tag,label.slice(tag.textContent.length));
    line.title = label;
    line.append(disclosure,text);
    line.onclick = e=>builderSelection.pickLayer(entry,e,true);
    el.append(line);
    if (entry.children.length && !foldedLayers.has(entry.id)) {
      const group = document.createElement('div');
      group.setAttribute('role','group');
      for (const child of entry.children) group.append(row(child,depth+1));
      el.append(group);
    }
    return el;
  }
  for (const root of layerNodes.filter(n=>!n.parent)) list.append(row(root,0));
  const rows = [...list.querySelectorAll('[role=treeitem]')];
  if (!rows.some(r=>r.tabIndex===0)) rows[0].tabIndex=0;
  if (previous) rows.find(r=>r.dataset.layer===previous)?.focus({preventScroll:true});
  if (builderSelection.layerGroup) builderSelection.paint();
  setupLayoutDrag();
  setCommandDragMode(_commandDragActive);
}
function focusLayer(id) {
  const rows = [...document.querySelectorAll('#layout-list [role=treeitem]')];
  const target = rows.find(r=>r.dataset.layer===id);
  if (!target) return;
  rows.forEach(r=>r.tabIndex = r===target ? 0 : -1);
  target.focus({preventScroll:true});
  target.querySelector('.layer-line').scrollIntoView({block:'nearest'});
}
function toggleLayer(entry,close) {
  if (close) foldedLayers.add(entry.id);
  else foldedLayers.delete(entry.id);
  renderHTMLLayers();
  focusLayer(entry.id);
}
function activateLayer(entry) {
  builderSelection.reset();
  activeLayer = entry.id;
  insertPosition.dataset.selection = '';
  _undoPending = false;
  STATE.selectedColumn = null;
  STATE.selectedBlockId = entry.block?.id || null;
  for (let up=entry.parent;up;up=up.parent) foldedLayers.delete(up.id);
  renderHTMLLayers();
}
function selectLayer(entry,fromList = false) {
  if (!entry) return;
  if (!isMobile() && workspace.classList.contains('panel-right-collapsed')) toggleBuilderPanel('right',false);
  activateLayer(entry);
  if (STATE.currentMode==='code') {
    inspectedLayer = rememberInspector();
    revealLayer(entry);
    return;
  }
  renderProps();
  showLayerSelection(fromList);
  if (fromList) focusLayer(entry.id);
  else document.querySelector('#layout-list [aria-selected=true] > .layer-line')?.scrollIntoView({block:'nearest'});
  if (isMobile()) {
    switchMobileTab('props');
    const panel = document.getElementById('props-panel');
    panel.scrollTop=0;
    if (fromList) panel.querySelector('button')?.focus({preventScroll:true});
  }
}
function selectCanvasLayer(entry,event) {
  if (!entry) return;
  builderSelection.pickLayer(entry,event);
  if (svgDrawing.root(entry) && !event.shiftKey && !event.ctrlKey && !event.metaKey) svgDrawing.start('move');
}
function showLayerSelection(scroll = false) {
  svgDrawing.sync();
  animationEditor.sync();
  gridEditor.sync();
  const entry = currentLayer();
  const ids=builderSelection.layerIds();
  if (layerPage().codeHTML != null) {
    visualSource.querySelector('iframe').contentWindow?.postMessage({selectLayer:entry?.node.index ?? -1,selected:ids.map(id=>Number(id.slice(5))),scroll},'*');
    return;
  }
  const doc = document.getElementById('canvas-iframe').contentDocument;
  if (!doc) return;
  doc.querySelectorAll('[data-layer-active]').forEach(el=>el.removeAttribute('data-layer-active'));
  if (!entry) return;
  doc.querySelectorAll('.block-wrapper.selected,.selected-column').forEach(el=>el.classList.remove('selected','selected-column'));
  doc.defaultView?.hideMicroProps?.();
  const target = [...doc.querySelectorAll('[data-visual-layer]')].find(el=>el.dataset.visualLayer===entry.id);
  const selected=new Set(ids);
  for (const el of doc.querySelectorAll('[data-visual-layer]')) {
    if (selected.has(el.dataset.visualLayer)) el.setAttribute('data-layer-active','');
  }
  if (scroll) target?.scrollIntoView({block:'nearest'});
}
function bindCanvasLayers(doc) {
  const style = doc.createElement('style');
  style.textContent = layerOutlineCSS + ' :where(.fw-custom :is(div,section,article,header,aside,footer)[data-visual-layer]:empty) { height:40px; outline:1px dashed currentColor }';
  doc.head.append(style);
  for (const wrap of doc.querySelectorAll('.block-wrapper')) {
    const id = wrap.dataset.blockId;
    const nodes = layerNodes.filter(n=>n.block?.id===id);
    let i=0;
    for (const el of wrap.querySelectorAll('*')) {
      if (el.closest('.block-wrapper')!==wrap || el.matches('.fw-custom')) continue;
      if (el.closest('.block-controls,.block-resize-handle,.column-controls,.column-width-handle')) continue;
      if (el.localName===nodes[i]?.node.tag) {
        const entry=nodes[i++];
        el.dataset.visualLayer=entry.id;
        if (editableLayer(entry)) el.setAttribute('data-edit-text','');
      }
    }
  }
  const frame=document.getElementById('canvas-iframe');
  bindPreviewContext(doc,'data-visual-layer',data=>{
    if (frame.contentDocument===doc) previewContext(frame,data);
  });
  canvasEditors.set(doc,installTextEditing(doc,'data-visual-layer',(id,value)=>{
    if (doc===document.getElementById('canvas-iframe').contentDocument) changeLayerText(layerNodes.find(n=>n.id===id),value,true);
  },(id,value)=>{ if (doc===frame.contentDocument) changeCanvasRange(id,value); }));
  svgDrawing.bind(doc);
  animationEditor.bind(doc);
  gridEditor.bind(doc);
  doc.defaultView.addEventListener('click',event=>{
    const el = event.target.closest('[data-visual-layer]');
    const entry = el && layerNodes.find(n=>n.id===el.dataset.visualLayer);
    if (!entry || event.target.isContentEditable || event.target.closest('.block-controls,.block-resize-handle,.column-controls,.column-width-handle')) return;
    if (rawElementHTML(entry.block) === null && workspace.dataset.browser!=='layers' &&
        (event.shiftKey || event.ctrlKey || event.metaKey)) {
      const owner=layerNodes.find(n=>n.block===entry.block && !n.node.index);
      event.preventDefault();
      event.stopImmediatePropagation();
      return builderSelection.pickLayer(owner,event);
    }
    if (rawElementHTML(entry.block) === null && (workspace.dataset.browser!=='layers' ||
        event.target.closest('.nav-toggle,dialog.nav-panel[open]'))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    selectCanvasLayer(entry,event);
  },true);
  showLayerSelection();
}
// Draw inside filled boxes so white ink on a colored block stays visible
// even when the surrounding page is white. Leave the text caret clear.
const layerOutlineCSS = `
  [data-layer-active] { outline:2px solid currentColor!important; outline-offset:-2px }
  [data-layer-active][data-edit-text] { outline-offset:1px }
  [data-visual-layer]:hover:not(:has([data-visual-layer]:hover)),
  [data-editor-layer]:hover:not(:has([data-editor-layer]:hover)) { outline:1px dashed currentColor; cursor:pointer }
  [data-edit-text]:hover { cursor:text!important }
  :where([data-edit-text]:empty) { min-width:1ch; height:1em }
  [data-edit-text][contenteditable] {
    outline:2px solid currentColor!important; outline-offset:2px;
    user-select:text!important; cursor:text!important
  }
`;

function confirmMarkupChange(subject,onConfirm,pageChange = false) {
  const dialog = document.getElementById('markup-warning');
  dialog.querySelector('h2').textContent = pageChange ? 'Use HTML Layers for this layout?' : 'Switch to custom HTML?';
  dialog.querySelector('[data-continue]').textContent = pageChange ? 'Use HTML Layers' : 'Use custom HTML';
  dialog.querySelector('p').textContent = pageChange
    ? subject + ' has structural edits that the preset controls can’t represent. You can keep editing elements in Layers. Restore visual in Code brings back the original blocks and discards those edits. Cancel to keep working in Code.'
    : subject + ' will use custom HTML. You can still edit elements in Layers, but the preset’s layout controls will be replaced. Undo brings back this version.';
  dialog.querySelector('[data-continue]').onclick = ()=>{dialog.close();onConfirm();};
  dialog.querySelector('[data-cancel]').onclick = ()=>dialog.close();
  showBuilderScreen(dialog);
}
function commitLayer(entry,html,select = entry.node.index,continuous = false,patch = null) {
  if (html === entry.source) return;
  const {block} = entry;
  const native = block && rawElementHTML(block) === null;
  const merged = native && compatibleEdit([block],entry.source,html,([candidate])=>blockSource(candidate));
  function commit() {
    if (continuous) pushUndoDebounced(); else pushUndo();
    if (!block) layerPage().codeHTML = html;
    else if (merged) block.props = merged[0].props;
    else if (native) {
      block.props.sectionCode = {...block.props.sectionCode,html,ids:[block.id]};
    } else if (block.props.sectionCode?.html) block.props.sectionCode.html = html;
    else block.props.code = html;
    activeLayer = select == null ? null : (block?.id || 'page')+':'+select;
    if (select == null) STATE.selectedBlockId = null;
    renderHTMLLayers();
    if (patch) patchCanvas(entry,patch);
    else renderCanvas();
    if (!continuous) renderProps();
  }
  if (native && !merged) confirmMarkupChange('This block',commit);
  else commit();
}
// Keep layout components as builder blocks, including when nested in plain
// containers. Existing hand-written HTML stays source-backed.
const insertPosition = document.getElementById('element-position');
const containerTags = new Set(['section','main','div','article','aside','header','footer','nav','form','fieldset','details','figure','blockquote','ul','ol','li','td','th','search','hgroup','address','dialog','menu','dl','select','optgroup','table','tbody','thead','tfoot','tr','colgroup','picture','audio','video','ruby','datalist','map']);
function acceptsChildren(node) {
  return !!node?.loc.endTag && node.raw.namespaceURI!=='http://www.w3.org/2000/svg' &&
    !voidTags.has(node.tag) && !['textarea','option','iframe'].includes(node.tag);
}
function childList(block,entry) {
  if (!block || block.props.sectionCode?.html) return null;
  if (Array.isArray(block.props.blocks) && (!entry || !entry.node.index || block.type==='section')) return block.props.blocks;
  if (block.props.columns && entry?.node.parent?.attrs.class?.split(' ').includes('fw-grid')) {
    return block.props.columns[entry.node.parent.children.indexOf(entry.node)];
  }
  return null;
}
function syncInsertPosition() {
  const entry = svgDrawing.root() || currentLayer();
  const column = STATE.selectedColumn;
  const block = findBlockById(STATE.selectedBlockId);
  const key = [layerPage().id,entry?.id,block?.id,column?.parentId,column?.index].join('/');
  if (key===insertPosition.dataset.selection) return;
  insertPosition.dataset.selection = key;
  const node = entry?.node;
  const label = column ? 'column '+(Number(column.index)+1) : node ? '<'+node.tag+'>' : block?.type;
  const raw = node && (!block || rawElementHTML(block)!=null);
  const container = childList(block,entry);
  const canNest = !!column || !!container || (raw && acceptsChildren(node));
  const [after,inside,before] = insertPosition.options;
  const siblingLabel=siblingAnchor(entry)!==entry && !column ? '<label>' : label;
  before.disabled = !label || !!column;
  before.textContent = label ? 'Before '+siblingLabel : 'Before selection';
  after.disabled = !label || !!column;
  after.textContent = label ? 'After '+siblingLabel : 'After selection';
  inside.disabled = !canNest;
  inside.textContent = label ? 'Inside '+label : 'Inside selection';
  insertPosition.value = !label ? 'page' : canNest && (column || container || containerTags.has(node.tag)) ? 'inside' : 'after';
}
function startNesting() { browseElements('inside'); }
function browseElements(placement) {
  setWorkspacePanels('elements',STATE.currentMode);
  if (isMobile()) switchMobileTab('add');
  else if (document.getElementById('mode-visual').classList.contains('panel-left-collapsed')) toggleBuilderPanel('left',false);
  insertPosition.value = placement;
  const input = document.getElementById('element-search');
  input.value = '';
  input.dispatchEvent(new Event('input'));
  document.getElementById('left-add-panel').scrollTop = 0;
  input.focus();
}
function insertMarkup(markup,focusTag) {
  const node = htmlTree(markup).nodes[0];
  const plain = node && containerTags.has(node.tag) && !node.raw.childNodes.length;
  insertPageSection([mkBlock('element',plain ? {code:markup,blocks:[]} : {code:markup})],undefined,focusTag);
}
// Format only the new boundary. Never reserialize the author's document or
// introduce spaces between inline siblings (or in whitespace-sensitive text).
function insertionWhitespace(source,at,node,placement,markup) {
  if (_projectData.projectType!=='plain') return ['', ''];
  const child = !node || placement==='inside';
  const container = child ? node : node.parent;
  const block = /^(?:main|section|article|div|header|footer|nav|aside|h[1-6]|p|ul|ol|li|figure|table|thead|tbody|tfoot|tr|td|th|caption|details|form|fieldset|blockquote|pre|hr|dl|dt|dd|dialog|menu|hgroup|search|address)$/;
  for (let n=container;n;n=n.parent) if (!block.test(n.tag)) return ['', ''];
  if (!child && !block.test(node.tag) && !block.test(htmlTree(markup).nodes[0]?.tag)) return ['', ''];
  const before = source.slice(source.lastIndexOf('\n',at-1)+1,at);
  const indent = before.match(/^[ \t]*/)[0];
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  if (child) {
    if (before.trim() && !before.endsWith('>')) return ['', ''];
    return [(before.trim() ? newline+indent : '')+'  ', newline+indent];
  }
  return placement==='before' ? ['',newline+indent] : [newline+indent,''];
}

function insertSourceMarkup(page,entry,placement,blocks,focusTag) {
  const inside=placement==='inside';
  const ctx = {..._projectData,_imageMap:buildImageAssetMap(_projectData)};
  let markup = blocks.map(block=>block.componentId || block.recipeKey
    ? designSource(_projectData,page,block) : renderBlock(block,false,ctx)).join('\n');
  const source = entry?.source ?? page.codeHTML;
  let at;
  if (entry) {
    if (inside && !acceptsChildren(entry.node)) return toast('Select a container first.','info');
    at = inside ? entry.node.loc.endTag.startOffset : placement==='before' ? entry.node.loc.startOffset : entry.node.loc.endOffset;
  } else {
    const {tree,nodes} = htmlTree(source,true);
    const body = tree.childNodes.find(n=>n.tagName==='html')?.childNodes.find(n=>n.tagName==='body');
    at = nodes.find(n=>n.tag==='main')?.loc.endTag?.startOffset ?? body?.sourceCodeLocation?.endTag?.startOffset ?? source.length;
  }
  const [prefix,suffix] = insertionWhitespace(source,at,entry?.node,placement,markup);
  // Indent multiline palette examples without reformatting user HTML.
  if (focusTag && markup.includes('\n')) {
    const before=source.slice(0,at)+prefix;
    const indent=before.slice(before.lastIndexOf('\n')+1);
    if (!indent.trim()) markup=markup.replaceAll('\n',(source.includes('\r\n')?'\r\n':'\n')+indent);
  }
  const html = source.slice(0,at)+prefix+markup+suffix+source.slice(at);
  at += prefix.length;
  // A layout can start with a responsive <style>. Select its first visible
  // element instead of requiring a tag at the exact start of the insertion.
  const inserted = htmlTree(html,!entry?.block).nodes.filter(n=>n.loc.startOffset>=at && n.loc.startOffset<at+markup.length);
  const target=inserted[0];
  if (!target || (inside && target.parent?.loc.startOffset!==entry.node.loc.startOffset)) {
    toast('This element cannot go here. Choose another container.','info');
    return;
  }
  // A labeled input or table cell may come with a wrapper. Inspect the
  // requested element while validating placement against its outer wrapper.
  const selected=inserted.find(n=>n.tag===focusTag) || target;
  if (entry) commitLayer(entry,html,selected.index);
  else {
    pushUndo();
    page.codeHTML = html;
    clearBuilderSelection();
    activeLayer = 'page:'+selected.index;
    refreshDesignEditor();
  }
  finishInsertion();
}
function insertPageSection(blocks,index,focusTag) {
  if (!blocks.length) return;
  const page = layerPage();
  const placement = index==null ? insertPosition.value : 'page';
  const inside = placement==='inside';
  let entry = placement==='page' ? null : currentLayer();
  // A selected drawing primitive is not an HTML insertion point.
  if (entry && !inside) entry = svgDrawing.root(entry) || siblingAnchor(entry);
  const ctx = placement==='page' ? null : findBlockContext(STATE.selectedBlockId);
  const column = placement==='page' ? null : STATE.selectedColumn;
  const container = column ? findBlockById(column.parentId)?.props.columns?.[column.index] : childList(ctx?.block,entry);
  if (page.codeHTML!=null || (entry && rawElementHTML(entry.block)!=null &&
      (entry.node.parent || (inside && !container) || entry.block.type!=='element' ||
       htmlTree(entry.source).nodes.some(n=>!n.parent && n.index)))) {
    return insertSourceMarkup(page,entry,placement,blocks,focusTag);
  }
  if (inside && !container && ctx) return toast('Select a container first.','info');
  const target = inside && container ? container : ctx?.blocks || page.blocks;
  const at = index ?? (inside || !ctx ? target.length : ctx.index+(placement==='before' ? 0 : 1));
  pushUndo();
  target.splice(at,0,...blocks);
  clearBuilderSelection();
  const first = blocks[0];
  STATE.selectedBlockId = STATE.pendingScrollBlockId = first.id;
  if (first.type==='element') {
    const node=focusTag && htmlTree(first.props.code).nodes.find(n=>n.tag===focusTag);
    activeLayer=first.id+':'+(node?.index ?? 0);
  }
  setProjectIdInUrl(STATE.currentProjectId,STATE.currentPageIndex);
  refreshDesignEditor();
  finishInsertion();
}
function finishInsertion() {
  if (STATE.currentMode!=='code') {
    if (currentLayer()?.node.tag==='svg') svgDrawing.start();
    if (isMobile()) switchMobileTab('canvas');
    return;
  }
  const entry = currentLayer() || layerNodes.find(n=>n.block?.id===STATE.selectedBlockId);
  if (!entry) return;
  inspectedLayer = rememberInspector();
  revealLayer(entry,true);
}
function renderLayerProperties(panel,entry) {
  const {node,block} = entry;
  const raw = !block || rawElementHTML(block)!==null;
  const form = document.createElement('div');
  form.className = 'element-inspector';
  panel.replaceChildren(form);
  function text(tag,content,parent = form) {
    const el = document.createElement(tag); el.textContent = content; parent.append(el); return el;
  }
  function action(label,fn,parent=form) {
    const el = text('button',label,parent); el.type='button'; el.onclick = fn; return el;
  }
  const crumbs = text('nav','');
  crumbs.setAttribute('aria-label','Element path');
  const chain = [];
  for (let n=entry;n;n=n.parent) chain.unshift(n);
  chain.forEach((item,i)=>{
    if (i) crumbs.append(' / ');
    if (item === entry) text('strong','<'+item.node.tag+'>',crumbs);
    else action('<'+item.node.tag+'>',()=>selectLayer(item),crumbs);
  });
  if (animationEditor.mount(form,entry)) return;
  const actions=liveSource.enabled ? text('details','') : form;
  if (actions!==form) text('summary','Element actions',actions);
  renderMovementControls(actions,entry);
  const tools = text('div','',actions);
  tools.className = 'layer-actions';
  if (childList(block,entry) || (raw && containerTags.has(node.tag) && acceptsChildren(node))) action('Add inside',startNesting,tools);
  if (!isComponentEditor()) {
    action('Show in Code',()=>revealLayer(currentLayer()),tools);
    componentTools(tools,isBlockRoot(entry) ? entry.block : null);
  }
  action('Duplicate',()=>layerAction('duplicate'),tools);
  action('Delete',()=>builderSelection.layerGroup ? builderSelection.deleteGroup() : layerAction('delete'),tools);
  if (block && block.type !== 'element') {
    action('Block settings',()=>selectBlock(block.id),tools);
    action('Edit section code',()=>openSectionCode(),tools).className='edit-section-code';
  }
  if (!isComponentEditor() && !['br','option','source','script','style'].includes(node.tag)) {
    text('div','').className='motion-open';
  }
  const svg = svgDrawing.root(entry);
  if (svg && raw) action('Edit SVG',()=>svgDrawing.start()).className='svg-start';
  if (svg && raw) action('Download SVG',svgDrawing.download,tools);
  if (node.tag==='button' && node.children.some(n=>n.tag==='a') || node.tag==='a' && node.parent?.tag==='button') {
    text('p','For navigation use a link. For an action use a button. Avoid nesting a link inside a button.');
  }
  function field(label,value,change,multi=false,parent=form,live=raw) {
    const box = text('label',label,parent);
    const input = document.createElement(multi ? 'textarea' : 'input');
    input.value = value;
    input.className = 'input';
    if (multi) input.rows=3;
    const send = ()=>{ const latest=currentLayer(); if (latest?.id===entry.id) change(latest,input.value); };
    if (live) input.oninput = send;
    else input.onchange = send;
    box.append(input);
    return input;
  }
  const chunks = node.texts.filter(n=>n.value.trim());
  if (chunks.length || ((!svg || ['text','tspan','desc'].includes(node.tag)) && !['progress','meter'].includes(node.tag) &&
      !entry.children.length && node.loc.endTag && node.raw.childNodes.length===node.texts.length && node.texts.length<=1)) {
    // Clearing one text node in mixed content must never shift the next field onto a sibling.
    const live = raw && node.raw.childNodes.length <= 1;
    const slots = chunks.length ? chunks : [node.texts[0] || null];
    slots.forEach((chunk,i)=>{
      const textIndex = node.texts.indexOf(chunk);
      const caption = /^h[1-6]$/.test(node.tag) ? 'Heading text' : 'Text';
      const input = field(slots.length===1?caption:caption+' '+(i+1),chunk?.value ?? '',(current,value)=>{
        if (editableLayer(current)) return changeLayerText(current,value);
        const loc = current.node.texts[Math.max(0,textIndex)]?.sourceCodeLocation;
        const from = loc?.startOffset ?? current.node.loc.startTag.endOffset;
        const to = loc?.endOffset ?? from;
        commitLayer(current,patchSource(current.source,[{from,to,value:escapeHtml(value)}]),current.node.index,live);
      },true,form,live);
      input.dataset.textIndex=Math.max(0,textIndex);
      if (editableLayer(entry)) {
        input.dataset.layerText='';
        input.rows=2;
        action('Edit on canvas',editOnCanvas).className='edit-on-canvas';
      }
    });
  }
  const range=node.tag==='input' && node.attrs.type==='range';
  const fields = {
    ...svgDrawing.fields(node),
    progress:['value','max'],meter:['value','min','max','low','high','optimum'],
    a:['href','target','rel'],button:['type','name','value'],img:['src','alt','width','height','loading'],
    input:range ? ['type','name','min','max','step','value'] : ['type','name','value','placeholder'],textarea:['name','placeholder'],label:['for'],
    form:['action','method'],select:['name'],option:['value'],video:['src','poster'],audio:['src'],
    map:['name'],area:['shape','coords','href','alt'],abbr:['title'],time:['datetime'],data:['value'],q:['cite'],blockquote:['cite'],ins:['cite','datetime'],del:['cite','datetime'],
    output:['for','name'],optgroup:['label'],ol:['start','type'],canvas:['width','height'],details:['name'],
    track:['kind','src','srclang','label'],source:['src','type','srcset','media','sizes'],iframe:['src','title'],td:['colspan','rowspan'],th:['scope','colspan','rowspan']
  };
  function editAttribute(current,key,value,live) {
    if (!allowedLayerAttribute(key)) return;
    if (/^(?:xlink:href|href|src|action|formaction)$/i.test(key) && /^javascript:/i.test(value?.replace(/\s/g,''))) {
      toast('Use a URL for this attribute.','error'); return;
    }
    const change = attributeChange(current.source,current.node,key,value);
    const patch=live && (svg || range || ['progress','meter'].includes(node.tag)) && safeVisualAttribute(key) ? {attributes:{[key]:value}} : null;
    commitLayer(current,patchSource(current.source,[change]),current.node.index,live,patch);
    if (svg) svgDrawing.sync();
    if (live) form.querySelector('.css-inspector')?.dispatchEvent(new Event('refresh-sources'));
  }
  const flags = {input:['disabled','required','checked'],button:['disabled'],textarea:['required','disabled'],select:['multiple','required'],option:['selected'],details:['open'],dialog:['open'],ol:['reversed'],track:['default'],audio:['controls'],video:['controls']};
  const names = new Set([...(fields[node.tag] || []),'id','class','aria-label','title',...Object.keys(node.attrs)]);
  names.delete('style');
  if (!fields[node.tag]) renderStyleInspector(form,entry);
  for (const key of names) {
    if (!allowedLayerAttribute(key)) continue;
    const bool = flags[node.tag]?.includes(key) || ['hidden','readonly','autofocus'].includes(key);
    if (bool) continue;
    if (key==='id' && fields[node.tag]) renderStyleInspector(form,entry);
    const input=field(key,node.attrs[key] ?? '',(current,value)=>editAttribute(current,key,value || (key==='alt' ? '' : null),raw),svg && ['d','points'].includes(key));
    input.dataset.attribute=key;
    if (node.tag==='input' && key==='type') input.onchange=()=>renderProps();
    if (raw && (svg || range || ['progress','meter'].includes(node.tag))) addVisualControl(input,node,form);
  }
  for (const key of new Set([...(flags[node.tag] || []),...Object.keys(node.attrs).filter(k=>['hidden','readonly','autofocus'].includes(k))])) {
    const label = text('label','');
    const control = document.createElement('input');
    control.type='checkbox'; control.checked=Object.hasOwn(node.attrs,key);
    label.append(control,' '+key);
    control.onchange=()=>editAttribute(currentLayer(),key,control.checked?'':null,false);
  }
  const extra = text('details','');
  text('summary','Add attribute',extra);
  const name = field('Name','',()=>{},false,extra);
  const value = field('Value','',()=>{},false,extra);
  action('Add',()=>{
    const key = svg ? name.value.trim() : name.value.toLowerCase().trim();
    if (!allowedLayerAttribute(key)) {toast('Use a valid attribute, such as data-name.','info');return;}
    editAttribute(currentLayer(),key,value.value,false);
  },extra);

}
function isBlockRoot(entry) {
  return !!entry.block && !entry.node.parent && !entry.node.index &&
    (rawElementHTML(entry.block)===null || htmlTree(entry.source).nodes.filter(n=>!n.parent).length===1);
}
function blockDestinations(ctx) {
  const destinations = [];
  function visit(blocks,path) {
    if (blocks!==ctx.blocks) destinations.push({name:path || 'Page',blocks});
    blocks.forEach((block,i)=>{
      if (block===ctx.block) return; // Exclude the moved subtree, including all its descendants.
      const groups = getBlockChildGroups(block);
      if (!groups.length) return;
      const tag = block.type==='element' ? htmlTree(block.props.code).nodes[0]?.tag : block.type;
      const prefix = (path ? path+' / ' : '')+(i+1)+' · ';
      groups.forEach((group,j)=>visit(group,prefix+(groups.length===1 ? tag : 'column '+(j+1))));
    });
  }
  visit(layerPage().blocks,'');
  return destinations;
}
function reparentBlock(ctx,target,index=target.length) {
  if (ctx.blocks[ctx.index]!==ctx.block || ctx.blocks===target) return;
  pushUndo();
  ctx.blocks.splice(ctx.index,1);
  target.splice(index,0,ctx.block);
  STATE.pendingScrollBlockId = ctx.block.id;
  refreshDesignEditor();
  const entry = currentLayer();
  if (entry) {
    for (let p=entry.parent;p;p=p.parent) foldedLayers.delete(p.id);
    renderHTMLLayers();
  }
}
function removeSourceNode(source,node) {
  const {startOffset:from,endOffset:to}=node.loc;
  if (_projectData.projectType==='plain') {
    for (let n=node.parent;n;n=n.parent) if (['pre','textarea','code'].includes(n.tag)) return {from,to,value:''};
    const line=source.lastIndexOf('\n',from-1)+1;
    const trailing=source.slice(to).match(/^[ \t]*\r?\n/);
    if (trailing && !source.slice(line,from).trim()) {
      return {from:line,to:to+trailing[0].length,value:''};
    }
  }
  return {from,to,value:''};
}
function moveSourceNode(entry,destination,placement='inside') {
  const at=placement==='inside' ? destination.loc.endTag.startOffset : destination.loc.endOffset;
  const {source,node,block} = entry;
  const {startOffset:from,endOffset:to} = node.loc;
  if (at==null || (at>=from && at<=to)) return;
  const chunk = source.slice(from,to);
  const remove=removeSourceNode(source,node);
  const [prefix,suffix]=insertionWhitespace(source,at,destination,placement,chunk);
  const html = patchSource(source,[remove,{from:at,to:at,value:prefix+chunk+suffix}]);
  const offset = at+prefix.length-(at>to ? remove.to-remove.from : 0);
  const target = htmlTree(html,!block).nodes.find(n=>n.loc.startOffset===offset);
  if (target?.tag===node.tag) commitLayer(entry,html,target.index);
}
function movementOptions(entry) {
  if (isBlockRoot(entry)) {
    const ctx = findBlockContext(entry.block.id);
    const parent = ctx.parentBlock && findBlockContext(ctx.parentBlock.id);
    const previous = getBlockChildGroups(ctx.blocks[ctx.index-1])[0];
    return {
      up:ctx.index>0, down:ctx.index+1<ctx.blocks.length,
      out:parent && (()=>reparentBlock(ctx,parent.blocks,parent.index+1)),
      nest:previous && (()=>reparentBlock(ctx,previous)),
      targets:blockDestinations(ctx).map(t=>({name:t.name,move:()=>reparentBlock(ctx,t.blocks)}))
    };
  }
  const {node,block,source} = entry;
  const group = node.parent?.children || htmlTree(source,!block).nodes.filter(n=>!n.parent);
  const index = group.findIndex(n=>n.index===node.index);
  const prev = group[index-1];
  const raw = !block || rawElementHTML(block)!=null;
  const targets = [];
  if (raw) for (const candidate of layerNodes) {
    if (candidate.block!==block || candidate.id===entry.parent?.id || (svgDrawing.root(entry) && node.tag!=='svg')) continue;
    const dest = candidate.node;
    if (!acceptsChildren(dest) || !containerTags.has(dest.tag)) continue;
    if (dest.loc.startOffset>=node.loc.startOffset && dest.loc.startOffset<node.loc.endOffset) continue;
    targets.push({name:(dest.index+1)+' · '+layerLabel(candidate),move:()=>moveSourceNode(entry,dest)});
  }
  return {
    up:index>0,down:index+1<group.length,
    out:raw && node.parent?.tag!=='svg' && node.parent?.loc.endTag && (()=>moveSourceNode(entry,node.parent,'after')),
    nest:raw && acceptsChildren(prev) && containerTags.has(prev.tag) && (()=>moveSourceNode(entry,prev)),
    targets
  };
}
function renderMovementControls(parent,entry) {
  const moves = movementOptions(entry);
  const bar = document.createElement('div');
  bar.className = 'layer-movement';
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label','Move element');
  for (const [key,glyph,label] of [['up','↑','Move up'],['down','↓','Move down'],['out','←','Move out one level'],['nest','→','Nest inside previous element']]) {
    const btn = document.createElement('button');
    btn.type='button';
    btn.dataset.move = key;
    btn.title=label;
    btn.setAttribute('aria-label',label);
    btn.textContent=glyph;
    btn.disabled=!moves[key];
    btn.onclick=()=>{
      const active = currentLayer() || entry;
      const move = movementOptions(active)[key];
      if (typeof move==='function') move();
      else if (move) layerAction(key,active);
      const next = document.querySelector('#props-panel [data-move="'+key+'"]');
      if (next?.disabled) next.parentElement.querySelector('button:enabled')?.focus({preventScroll:true});
      else next?.focus({preventScroll:true});
    };
    bar.append(btn);
  }
  parent.append(bar);
  if (moves.targets.length) {
    const select = document.createElement('select');
    select.className='move-target';
    select.setAttribute('aria-label','Move to container');
    select.append(new Option('Move to…',''));
    moves.targets.forEach((t,i)=>select.append(new Option(t.name,i)));
    select.onchange=()=>{
      if (!select.value) return;
      movementOptions(currentLayer() || entry).targets[Number(select.value)]?.move();
      document.querySelector('#props-panel .move-target')?.focus({preventScroll:true});
    };
    parent.append(select);
  }
}
function layerAction(action,entry=currentLayer()) {
  if (!entry) return;
  const {block,node,source} = entry;
  if (isBlockRoot(entry)) {
    if (action==='delete') { activeLayer=null; return removeBlock(block.id); }
    if (action==='duplicate') return duplicateDesignBlock(block.id);
    return moveBlock(block.id,action==='up'?-1:1);
  }
  const from = node.loc.startOffset, to = node.loc.endOffset;
  const chunk = source.slice(from,to);
  if (action==='delete') return commitLayer(entry,patchSource(source,[removeSourceNode(source,node)]),null);
  if (action==='duplicate') {
    const [prefix]=insertionWhitespace(source,to,node,'after',chunk);
    return commitLayer(entry,source.slice(0,to)+prefix+chunk+source.slice(to));
  }
  const group = node.parent?.children || htmlTree(source,!block).nodes.filter(n=>!n.parent);
  const other = group[group.findIndex(n=>n.index===node.index)+(action==='up'?-1:1)];
  if (!other) return;
  const a = other.loc.startOffset, b = other.loc.endOffset;
  const html = patchSource(source,[{from,to,value:source.slice(a,b)},{from:a,to:b,value:chunk}]);
  const offset = a<from ? a : b-chunk.length;
  commitLayer(entry,html,htmlTree(html,!block).nodes.find(n=>n.loc.startOffset===offset)?.index);
}
function revealLayer(entry,wholeElement = false) {
  if (!isMobile() && workspace.classList.contains('panel-right-collapsed')) toggleBuilderPanel('right',false);
  if (STATE.currentMode!=='code') setWorkspacePanels(workspace.dataset.browser,'code',{path:selectedPagePath()});
  else if (currentFile?.path!==selectedPagePath()) openSiteFile(selectedPagePath());
  showFilePane('editor');
  const nodes = htmlTree(pageSource(),true).nodes;
  const target = layerCodeNode(entry,nodes);
  if (target) selectCodeNode(target,wholeElement);
  else sourceEditor.focus();
}
function layerCodeNode(entry,nodes,documentSource=pageSource()) {
  const {block,node,source} = entry;
  if (!block) return nodes[node.index];
  // Generated tags use classes in page source. Locate them by their owner
  // and position in its subtree, even when the opening tags differ.
  if (rawElementHTML(block) === null) {
    const owner = nodes.find(n=>n.attrs['data-fw-block']===block.id);
    const target = owner && nodes[owner.index+node.index];
    if (target?.tag === node.tag) return target;
  } else {
    // Plain elements have no block ID in the file. Match in document order
    // under the generated <main>, including identical elements inside other blocks.
    const matches = nodes.filter(n=>n.parent && n.tag===node.tag);
    const layers = layerNodes.filter(n=>n.node.tag===node.tag);
    const target = matches[layers.findIndex(n=>n.id===entry.id)];
    if (target && matches.length===layers.length) return target;
  }
  const rendered = block?.props.blocks?.length && block.type==='element' ? renderBlock(block,false,{..._projectData,_imageMap:buildImageAssetMap(_projectData)}) : source;
  const repeated = layerNodes.filter(n=>!n.node.index && n.source===source && n.block?.props.blocks?.length===block.props.blocks?.length).findIndex(n=>n.block===block);
  let start = 0;
  for (let i=0;i<=repeated;i++) {
    start = documentSource.indexOf(rendered,i ? start+rendered.length : 0);
    if (start<0) break;
  }
  const opening = source.slice(node.loc.startOffset,node.loc.startTag.endOffset);
  if (start<0 && rendered!==source) start=documentSource.indexOf(rendered);
  const offset = start>=0 ? start+node.loc.startOffset : documentSource.indexOf(opening);
  return nodes.find(n=>n.loc.startOffset===offset);
}
