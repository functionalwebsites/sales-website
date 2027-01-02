// Shared by the canvas and the script-paused sandbox. Only send a location
// and a layer identifier. The builder decides which commands are available.
function bindPreviewContext(doc,attribute,send) {
  // WebKit may select a word between pointerdown and contextmenu. Only
  // preserve the native selection menu for a selection the user already made.
  let pointerTarget;
  function hasSelection(target) {
    const selection=doc.getSelection();
    return selection && !selection.isCollapsed && selection.containsNode(target,true);
  }
  function request(event) {
    const target=event.target;
    if (target.isContentEditable || target.closest('input,textarea,select,.block-controls,.column-controls,.micro-props')) return;
    if (hasSelection(target)) {
      if (event.type!=='contextmenu' || pointerTarget!==target) return;
      doc.getSelection().removeAllRanges();
    }
    const native=attribute==='data-visual-layer';
    const slot=native ? target.closest('body > .fw-insert') : null;
    const el=target.closest('['+attribute+']') ||
      (native ? target.closest('.block-wrapper')?.querySelector('[data-visual-layer]') : null);
    const rect=(el || target).getBoundingClientRect();
    const keyboard=event.type==='keydown';
    event.preventDefault();
    event.stopPropagation();
    send({contextTarget:el?.getAttribute(attribute) ?? null,
      beforeBlock:slot?.nextElementSibling?.dataset.blockId,
      x:keyboard ? rect.left+12 : event.clientX,
      y:keyboard ? rect.top+20 : event.clientY});
  }
  doc.addEventListener('contextmenu',request,true);
  doc.addEventListener('keydown',event=>{
    if (event.key==='ContextMenu' || (event.shiftKey && event.key==='F10')) request(event);
  },true);
  doc.addEventListener('pointerdown',e=>{
    pointerTarget=(e.button===2 || e.ctrlKey) && !hasSelection(e.target) ? e.target : null;
    send({dismissMenu:true});
  },true);
}

const builderMenu=(()=>{
  const menu=document.createElement('div');
  menu.id='builder-context';
  menu.hidden=true;
  menu.setAttribute('role','menu');
  menu.setAttribute('aria-labelledby','context-title');
  document.body.append(menu);
  let origin,point,stack=[],typed='',timer;
  function dismiss(restore=false) {
    if (menu.hidden) return;
    menu.hidden=true;
    menu.replaceChildren();
    stack=[];
    menu.onkeydown=null;
    if (restore && origin?.isConnected) origin.focus({preventScroll:true});
    origin=null;
  }
  function draw() {
    const {title,items,index}=stack.at(-1);
    typed='';
    menu.replaceChildren();
    const heading=document.createElement('div');
    heading.id='context-title';
    heading.textContent=title;
    menu.append(heading);
    function back() { stack.pop(); draw(); }
    const rows=stack.length>1 ? [['Back',back],null,...items] : items;
    const buttons=[];
    let group=false;
    for (const row of rows) {
      if (!row) { group=true; continue; }
      const [label,action]=row;
      const button=document.createElement('button');
      button.type='button';
      button.tabIndex=-1;
      button.setAttribute('role','menuitem');
      button.textContent=label;
      if (group && buttons.length) button.className='start-group';
      group=false;
      const i=buttons.length;
      if (Array.isArray(action)) {
        button.dataset.more='';
        button.setAttribute('aria-haspopup','menu');
      }
      button.onpointermove=event=>{
        if (event.pointerType==='mouse' && document.activeElement!==button) button.focus({preventScroll:true});
      };
      button.onclick=()=>{
        if (Array.isArray(action)) {
          stack.at(-1).index=i;
          stack.push({title:label,items:action,index:1});
          draw();
        } else if (action===back) back();
        else {
          dismiss(true);
          action();
        }
      };
      menu.append(button);
      buttons.push(button);
    }
    menu.hidden=false;
    menu.scrollTop=0;
    // Keep a corner at the click, flipping toward the available space at an edge.
    function fit(at,size,limit) {
      const max=limit-size-6;
      if (at>max && at-size>=6) return at-size;
      return Math.max(6,Math.min(at,max));
    }
    menu.style.left=fit(point.x,menu.offsetWidth,innerWidth)+'px';
    menu.style.top=fit(point.y,menu.offsetHeight,innerHeight)+'px';
    function focus(i) {
      const button=buttons[(i+buttons.length)%buttons.length];
      button.focus({preventScroll:true});
      button.scrollIntoView({block:'nearest'});
    }
    focus(index);
    menu.onkeydown=event=>{
      event.stopPropagation();
      const i=buttons.indexOf(event.target);
      if (event.key==='Tab') return dismiss(true);
      if (event.key==='Enter' || event.key===' ' || event.metaKey || event.ctrlKey || event.altKey) return;
      event.preventDefault();
      if (event.key==='Escape') dismiss(true);
      else if (event.key==='ArrowDown') focus(i+1);
      else if (event.key==='ArrowUp') focus(i-1);
      else if (event.key==='Home') focus(0);
      else if (event.key==='End') focus(-1);
      else if (event.key==='ArrowLeft' && stack.length>1) back();
      else if (event.key==='ArrowRight' && event.target.hasAttribute('data-more')) event.target.click();
      else if (event.key.length===1 && !event.ctrlKey && !event.metaKey) {
        clearTimeout(timer);
        typed+=event.key.toLowerCase();
        timer=setTimeout(()=>typed='',600);
        const match=buttons.findIndex(b=>b.textContent.toLowerCase().startsWith(typed));
        if (match>=0) focus(match);
      }
    };
  }
  function show(target,x,y,title,items) {
    if (!items.length) return;
    origin=target;
    point={x,y};
    if (fileTree.contains(target)) {
      point.treeTop=fileTree.scrollTop;
      point.treeLeft=fileTree.scrollLeft;
    }
    stack=[{title,items,index:0}];
    draw();
  }
  menu.oncontextmenu=e=>e.preventDefault();
  for (const event of ['pointerdown','focusin','contextmenu']) {
    document.addEventListener(event,e=>{if (!menu.contains(e.target)) dismiss();},true);
  }
  // WebKit can send a click to the original control when a Control-click
  // is released. A new pointerdown outside the menu already clears origin,
  // so this only consumes the trailing click of the opening gesture.
  workspace.addEventListener('click',event=>{
    if (!origin?.contains(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
  // A code selection can scroll the editor after the preview menu opens.
  // Only moving the panel that anchored the menu should dismiss it.
  document.addEventListener('scroll',event=>{
    if (!origin || !event.target.contains(origin)) return;
    // A scroll queued before the right-click can arrive after the menu opens.
    if (event.target===fileTree && fileTree.scrollTop===point.treeTop && fileTree.scrollLeft===point.treeLeft) return;
    dismiss();
  },true);
  window.addEventListener('resize',()=>dismiss());
  window.addEventListener('blur',()=>dismiss());
  return {show,dismiss};
})();

async function copyBuilderText(text,label) {
  try {
    await navigator.clipboard.writeText(text);
    toast(label+' copied','success');
  } catch {
    toast('Clipboard access is unavailable. Select and copy the text manually.','info');
  }
}
function downloadBuilderFile(file) {
  if (file.pageIndex!=null && !confirmPreflight('downloading',_projectData,true,file.pageIndex)) return;
  const link=document.createElement('a');
  link.download=file.path.split('/').pop();
  const blob=new Blob([file.binary ? Uint8Array.from(atob(file.content),c=>c.charCodeAt(0)) : file.content],{type:file.type});
  link.href=URL.createObjectURL(blob);
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
function folderActions(path) {
  return [
    ['New file',()=>fileAction('new',path)],
    ['New folder',()=>fileAction('folder',path)]
  ];
}
function showFileProperties(path) {
  if (STATE.currentMode==='code') setWorkspacePanels('files','visual',{fileProperties:path});
  else openFileProperties(path);
}
function fileActions(path) {
  const group=builderSelection.menu('files',path);
  if (group) return group[1];
  // Use the same file map that rendered the tree. Compiling every page here
  // delays the menu on larger projects.
  const file=siteFiles?.get(path);
  if (!file) return [];
  const folder=path.split('/').slice(0,-1).join('/');
  const openCode=()=>setWorkspacePanels('files','code',{path});
  const items=[
    ['Open in Properties',()=>showFileProperties(path)],
    [file.binary?'View image':'Open in Code',openCode]
  ];
  const ext=path.split('.').pop();
  if (['js','css'].includes(ext) && !fileLinked(file)) {
    items.push(['Link to page',()=>{
      if (STATE.currentMode==='code') openCode();
      else openFileProperties(path);
      linkSelectedFile(ext,siteFiles.get(path));
    }]);
  }
  items.push(null,['Rename',()=>fileAction('rename','',path)],
    ['Copy path',()=>copyBuilderText(path,'Path')],['Download file',()=>downloadBuilderFile(publicSiteFiles(_projectData).get(path))],
    null,...folderActions(folder),null);
  if (canRestoreFile(file)) {
    items.push([file.pageIndex!=null?'Restore visual':'Restore file',()=>fileAction('reset','',path)]);
  }
  if (file.pageIndex==null || _projectData.pages.length>1) items.push(['Delete',()=>fileAction('delete','',path)]);
  return items;
}

function treeMenu(target) {
  const file=target.closest('[data-file]');
  if (file) return [file.dataset.file,fileActions(file.dataset.file)];
  const dir=target.closest('details[data-path]');
  if (!dir) return ['Files',[['Add page',addPage],...folderActions('')]];
  const path=dir.dataset.path.slice(0,-1);
  const items=[
    [dir.open?'Collapse folder':'Expand folder',()=>{dir.open=!dir.open;}],
    ...folderActions(path),null,['Copy path',()=>copyBuilderText(path,'Path')]
  ];
  if (!dir.querySelector('[data-file],details') && projectFolders(_projectData).includes(path)) {
    items.push(['Remove empty folder',()=>fileAction('removeFolder',path)]);
  }
  return [path+'/',items];
}

const inlineParents=new Set(['p','h1','h2','h3','h4','h5','h6','span','strong','em']);
const elementNames=Object.assign({},...htmlPalette.map(([,names])=>names));
function insertActions(entry,placement) {
  const parent=placement==='inside' ? entry : siblingAnchor(entry)?.parent;
  const tag=parent?.node.tag;
  const common=['h2','p','button','a','img','section','div'];
  const tags=Object.hasOwn(limitedChildren,tag) ? limitedChildren[tag].split(' ') :
    inlineParents.has(tag) ? ['span','strong','em','a','br','img'] :
    tag==='form' ? ['label','input','textarea','button','fieldset'] : common;
  function prepare() {
    if (entry) activateLayer(entry);
    else {
      clearBuilderSelection();
      renderHTMLLayers();
    }
    insertPosition.value=placement;
  }
  const choices=tags.map(tag=>{
    const label=elementNames[tag];
    return [label,()=>{prepare();insertPaletteItem(tag,label);}];
  });
  choices.push(null,['Browse all elements',()=>{
    prepare();
    if (STATE.currentMode==='visual') {
      renderProps();
      showLayerSelection(true);
    }
    browseElements(placement);
  }]);
  return choices;
}

function pageActions(before=null) {
  const actions=[['Insert element here',insertActions(before,before?'before':'page')]];
  if (!isComponentEditor()) {
    actions.push(['Page properties',()=>showFileProperties(selectedPagePath())],
      ['Page code',()=>setWorkspacePanels(workspace.dataset.browser,'code',{path:selectedPagePath()})]);
  }
  if (_undoStack.length) actions.push(null,['Undo',undo]);
  if (_redoStack.length) actions.push(['Redo',redo]);
  return [before?'Before '+layerLabel(before):selectedPagePath(),actions];
}

// A plain container stores its children in separate builder blocks.
function layerMarkup(entry) {
  const {block,node,source}=entry;
  if (isBlockRoot(entry) && block.type==='element' && block.props.blocks?.length) {
    return renderBlock(block,false,{..._projectData,_imageMap:buildImageAssetMap(_projectData)});
  }
  return source.slice(node.loc.startOffset,node.loc.endOffset);
}
let copiedInlineStyle='';
function layerMenu(entry) {
  const group=builderSelection.menu('layers',entry.id);
  if (group) return group;
  const {block,node}=entry;
  const root=isBlockRoot(entry);
  const raw=!block || rawElementHTML(block)!=null;
  const visual=STATE.currentMode==='visual';
  const component=isComponentEditor();
  const run=fn=>()=>{activateLayer(entry);fn();};
  const items=[];
  function properties(target) {
    if (visual) return selectLayer(target);
    activateLayer(target);
    setWorkspacePanels('layers','visual',{inspector:rememberInspector()});
  }
  if (visual && raw && svgDrawing.root(entry)) {
    items.push(['Edit SVG',()=>{properties(entry);svgDrawing.start('move');}]);
  }
  const quickFields={
    a:[['Edit link','href']], img:[['Change image','src'],['Edit alt text','alt']],
    form:[['Edit form action','action']], input:[['Edit placeholder','placeholder']],
    video:[['Change video','src']], audio:[['Change audio','src']]
  };
  if (visual) for (const [label,key] of quickFields[node.tag] || []) {
    items.push([label,()=>{
      selectLayer(entry);
      const input=document.querySelector('#props-panel [data-attribute="'+key+'"]');
      input?.focus();
      input?.select();
    }]);
  }
  if (visual && !workspace.classList.contains('file-preview')) {
    if (editableLayer(entry)) items.push(['Edit text',()=>{
      selectLayer(entry);
      editOnCanvas();
    }]);
    else if (!raw) {
      const doc=document.getElementById('canvas-iframe').contentDocument;
      const editable=doc?.querySelector('[data-visual-layer="'+CSS.escape(entry.id)+'"]')?.closest('[data-inline-edit]');
      if (editable) items.push(['Edit text',()=>{
        if (isMobile()) switchMobileTab('canvas');
        editable.scrollIntoView({block:'nearest'});
        doc.defaultView.startInlineEdit(editable);
      }]);
    }
  }
  items.push(['Properties',()=>properties(entry)]);
  if (visual && block && block.type!=='element') items.push(['Block settings',()=>{
    if (workspace.classList.contains('panel-right-collapsed')) toggleBuilderPanel('right',false);
    selectBlock(block.id);
  }]);
  if (!component) {
    items.push(['Show in Code',run(()=>{
      inspectedLayer=rememberInspector();
      if (codeSlice) leaveCodeSlice();
      revealLayer(entry);
    })]);
    if (workspace.dataset.browser!=='layers') items.push(['Reveal in Layers',run(()=>{
      setWorkspacePanels('layers',STATE.currentMode);
      if (workspace.classList.contains('panel-left-collapsed')) toggleBuilderPanel('left',false);
      if (isMobile()) switchMobileTab('add');
      if (visual) {renderProps();showLayerSelection();}
      focusLayer(entry.id);
    })]);
  }
  if (entry.parent) items.push(['Select parent',()=>properties(entry.parent)]);

  // Generated internals are edited through their owning block. A real
  // column, authored container or section can also accept child elements.
  const inside=!!childList(block,entry) || (raw && acceptsChildren(node) &&
    (containerTags.has(node.tag) || inlineParents.has(node.tag) || node.tag==='select'));
  const owner=!raw && !root ? layerNodes.find(n=>n.block===block && isBlockRoot(n)) : entry;
  items.push(null);
  if (inside) items.push([owner!==entry?'Insert in '+(block.props.columns?'column':'block'):'Insert inside',insertActions(entry,'inside')]);
  if (owner) {
    const suffix=owner!==entry?' block':'';
    items.push(['Insert before'+suffix,insertActions(owner,'before')],['Insert after'+suffix,insertActions(owner,'after')]);
  }

  const moves=movementOptions(entry);
  const movement=[];
  for (const [key,label] of [['up','Move up'],['down','Move down'],['nest','Nest inside previous'],['out','Move out one level']]) {
    if (moves[key]) movement.push([label,run(()=>{
      if (typeof moves[key]==='function') moves[key]();
      else layerAction(key,entry);
    })]);
  }
  if (moves.targets.length) movement.push(['Move to…',moves.targets.map(dest=>[dest.name,run(dest.move)])]);
  if (movement.length) items.push(['Move',movement]);
  items.push(null,['Duplicate',run(()=>layerAction('duplicate',entry))],
    ['Copy HTML',()=>copyBuilderText(layerMarkup(entry),'HTML')]);
  if (raw && node.attrs.style) items.push(['Copy inline style',()=>{
    copiedInlineStyle=node.attrs.style;
    toast('Inline style copied','success');
  }]);
  if (raw && copiedInlineStyle && copiedInlineStyle!==node.attrs.style) {
    items.push([node.attrs.style?'Replace inline style':'Paste inline style',run(()=>{
      const change=attributeChange(entry.source,node,'style',copiedInlineStyle);
      commitLayer(entry,patchSource(entry.source,[change]));
    })]);
  }
  if (root && !raw && VISUAL_STYLE_KEYS.some(key=>key in block.props)) {
    items.push(['Copy style',()=>{copyDesignStyle(block.id);toast('Style copied','success');}]);
    if (copiedBlockStyle) items.push(['Paste style',run(()=>pasteDesignStyle(block.id))]);
  }
  if (!component) items.push(['Save as component',()=>saveSelectionAsComponent(entry)]);
  const key=block?.componentId || block?.recipeKey;
  if (key && document.body.classList.contains('developer') &&
      (savedComponentIds().includes(key) || Object.hasOwn(sectionPresets,key) ||
       (key.startsWith('layout-') && Object.hasOwn(layoutLabels,key.slice(7))))) {
    items.push(['Edit original',()=>openSectionCode(key)]);
  }
  items.push(null,['Delete',run(()=>layerAction('delete',entry))]);
  return [layerLabel(entry),items];
}

function paletteMenu(button) {
  const key=button.closest('[data-design]')?.dataset.design;
  const add=key ? button.closest('[data-design]').querySelector('.block-btn') : button;
  const items=[];
  for (const option of insertPosition.options) {
    if (option.disabled) continue;
    items.push([option.textContent,()=>{
      insertPosition.value=option.value;
      add.click();
    }]);
  }
  if (key && document.body.classList.contains('developer')) items.push(null,['Edit original',()=>openSectionCode(key)]);
  if (!key) items.push(null,['Copy HTML',()=>copyBuilderText(paletteMarkup(add.dataset.tag,elementNames[add.dataset.tag]),'HTML')]);
  return [add.textContent,items];
}

function workspaceContext(event) {
  const target=event.target;
  if (!STATE.currentProjectId || isEditableShortcutTarget(target) || target.closest('#code-editor')) return;
  const inTree=fileTree.contains(target);
  // File and folder names are controls, even when the browser selects the
  // word under the pointer. Keep native selection menus in actual text.
  const selection=document.getSelection();
  if (!inTree && !target.closest('button,summary,[role=treeitem]') &&
      selection && !selection.isCollapsed && selection.containsNode(target,true)) return;
  const layer=target.closest('[data-layer][role=treeitem]');
  const palette=target.closest('#element-list button[data-tag],.preset-row button');
  let actions;
  if (inTree) actions=treeMenu(target);
  else if (layer) {
    const entry=layerNodes.find(n=>n.id===layer.dataset.layer);
    if (entry) actions=layerMenu(entry);
  } else if (palette) actions=paletteMenu(palette);
  else if (target.closest('#layout-list,.canvas-wrap')) actions=pageActions();
  else if (target.closest('#current-file .file-bar,.file-properties .file-bar')) {
    const path=currentFile?.path || propertyPath;
    if (path) actions=[path,fileActions(path)];
  }
  if (!actions) return;
  event.preventDefault();
  event.stopPropagation();
  const origin=layer || target.closest('button,summary') || target;
  const rect=origin.getBoundingClientRect();
  const keyboard=event.type==='keydown';
  builderMenu.show(origin,keyboard?rect.left+12:event.clientX,keyboard?rect.top+20:event.clientY,...actions);
}
workspace.addEventListener('contextmenu',workspaceContext);
workspace.addEventListener('keydown',event=>{
  if (event.key==='ContextMenu' || (event.shiftKey && event.key==='F10')) workspaceContext(event);
});

function previewContext(frame,data) {
  if (data.dismissMenu) return builderMenu.dismiss();
  if (!STATE.currentProjectId || !frame.getClientRects().length || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
  const rect=frame.getBoundingClientRect();
  const x=rect.left+data.x*rect.width/frame.offsetWidth;
  const y=rect.top+data.y*rect.height/frame.offsetHeight;
  if (data.beforeBlock && frame.id==='canvas-iframe') {
    const before=layerNodes.find(n=>n.block?.id===data.beforeBlock);
    if (before) builderMenu.show(frame,x,y,...pageActions(before));
    return;
  }
  let entry;
  if (data.contextTarget!=null) {
    if (frame===liveFrame) {
      const nodes=htmlTree(frame.pickSource,true).nodes;
      const node=nodes[Number(data.contextTarget)];
      if (!node) return;
      entry=previewCodeLayer(nodes,node);
    } else {
      const id=frame===visualSource.querySelector('iframe')?'page:'+data.contextTarget:data.contextTarget;
      entry=layerNodes.find(n=>n.id===id);
    }
    if (!entry && frame!==liveFrame) return;
  }
  builderMenu.show(frame,x,y,...(entry ? layerMenu(entry) : pageActions()));
}
