// Shared desktop selection rules. The anchor stays put while Shift grows or
// shrinks a range. Only visible rows participate, in their displayed order.
function itemSelection() {
  let anchor=null;
  const ids=new Set();
  function clear() { ids.clear(); anchor=null; }
  function choose(order,id,event={},current) {
    const toggle=event.metaKey || event.ctrlKey;
    if (!ids.size && current!=null && order.includes(current)) {
      ids.add(current);
      anchor=current;
    }
    if (event.shiftKey && order.includes(anchor) && order.includes(id)) {
      const a=order.indexOf(anchor),b=order.indexOf(id);
      if (!toggle) ids.clear();
      for (const key of order.slice(Math.min(a,b),Math.max(a,b)+1)) ids.add(key);
    } else {
      if (!toggle) ids.clear();
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      anchor=id;
    }
    return ids;
  }
  function all(order) {
    clear();
    anchor=order[0];
    for (const id of order) ids.add(id);
  }
  return {ids,choose,all,clear};
}

const builderSelection=(()=>{
  const layers=itemSelection(),files=itemSelection();
  const tree=document.getElementById('layout-list');
  const bar=document.getElementById('selection-actions');
  const remove=bar.querySelector('button');
  const summary=document.getElementById('selection-summary');
  function showSummary(group,title) {
    summary.hidden=!group || STATE.currentMode!=='visual';
    const list=summary.querySelector('div');
    list.replaceChildren();
    if (!summary.hidden) {
      summary.querySelector('h2').textContent=title;
      if (group===layers) {
        for (const entry of layerNodes) {
          if (group.ids.has(entry.id)) fileButton(list,layerLabel(entry),()=>pickLayer(entry,{},true));
        }
      } else {
        for (const path of group.ids) fileButton(list,path,()=>openFileProperties(path));
      }
      if (workspace.classList.contains('panel-left-collapsed')) fileButton(list,'Delete selected',deleteGroup);
    }
    learning.refresh();
  }
  const modified=e=>e.shiftKey || e.metaKey || e.ctrlKey;
  const layerRows=()=>[...tree.querySelectorAll('[data-layer]')];
  const fileRows=()=>[...fileTree.querySelectorAll('summary,[data-file]')].filter(el=>el.getClientRects().length);
  const paths=()=>fileRows().map(el=>el.dataset.file).filter(Boolean);
  const openPath=()=>currentFile?.path || propertyPath || selectedPagePath();
  const multiple=()=>layers.ids.size>1 ? layers : files.ids.size>1 ? files : null;
  function paint() {
    const group=multiple();
    bar.hidden=!group;
    const label=group===layers ? 'layers' : 'files';
    bar.querySelector('span').textContent=group ? group.ids.size+' '+label+' selected' : '';
    showSummary(group,bar.querySelector('span').textContent);
    if (group) remove.setAttribute('aria-label','Delete '+group.ids.size+' selected '+label);
    for (const row of fileTree.querySelectorAll('[data-file]')) {
      if (group===files) row.setAttribute('aria-pressed',String(files.ids.has(row.dataset.file)));
      else row.removeAttribute('aria-pressed');
    }
    const current=activeLayer || layerNodes.find(n=>n.block?.id===STATE.selectedBlockId)?.id;
    for (const row of layerRows()) {
      row.setAttribute('aria-selected',String(group===layers ? layers.ids.has(row.dataset.layer) : row.dataset.layer===current));
    }
  }
  function reset() {
    const group=multiple();
    layers.clear();
    files.clear();
    if (group || !bar.hidden) paint();
  }
  function clear() {
    const group=multiple();
    reset();
    if (group===layers && STATE.currentMode==='visual') showLayerSelection();
    if (group===layers && STATE.currentMode==='code') highlightCodeNode(false);
  }
  function focusFile(path) {
    const el=fileRows().find(el=>el.dataset.file===path);
    el?.focus({preventScroll:true});
    el?.scrollIntoView({block:'nearest'});
  }
  function layerIds() {
    return layers.ids.size>1 ? [...layers.ids] : activeLayer ? [activeLayer] : [];
  }
  function updateLayers(id,fromList) {
    files.clear();
    if (layers.ids.size<=1) {
      const entry=layerNodes.find(n=>layers.ids.has(n.id));
      reset();
      if (entry) {selectLayer(entry,fromList);id=entry.id;}
      else {
        clearBuilderSelection();
        renderHTMLLayers();
        if (STATE.currentMode==='visual') {renderProps();showLayerSelection();}
        else {codePick=null;renderCodeScope();highlightCodeNode(false);}
      }
    } else {
      svgDrawing.stop();
      if (!layers.ids.has(activeLayer)) {
        const current=layerNodes.find(n=>layers.ids.has(n.id));
        activeLayer=current.id;
        STATE.selectedBlockId=current.block?.id || null;
        if (STATE.currentMode==='visual') renderProps();
      }
      paint();
      if (STATE.currentMode==='visual') showLayerSelection();
      else highlightCodeNode(false);
    }
    if (fromList) focusLayer(id);
  }
  function pickLayer(entry,event,fromList=false) {
    if (!entry) return;
    if (!modified(event)) {
      reset();
      selectLayer(entry,fromList);
      if (fromList && !isMobile()) focusLayer(entry.id);
      return;
    }
    if (files.ids.size) clear();
    const order=fromList ? layerRows().map(el=>el.dataset.layer) : layerNodes.map(n=>n.id);
    const current=activeLayer || layerNodes.find(n=>n.block?.id===STATE.selectedBlockId)?.id;
    layers.choose(order,entry.id,event,current);
    updateLayers(entry.id,fromList);
  }
  function updateFiles(id) {
    if (layers.ids.size) clear();
    if (files.ids.size===1) {
      const chosen=[...files.ids][0];
      reset();
      id=chosen;
      fileTree.querySelector('[data-file="'+CSS.escape(chosen)+'"]')?.click();
    } else paint();
    focusFile(id);
  }
  function pickFile(path,e) {
    if (layers.ids.size) clear();
    if (!modified(e)) {reset();return false;}
    files.choose(paths(),path,e,openPath());
    updateFiles(path);
    return true;
  }
  function deleteFiles(keys) {
    const order=paths();
    const first=order.findIndex(path=>keys.has(path));
    const kept=order.filter(path=>!keys.has(path));
    const next=kept[Math.min(first,kept.length-1)];
    fileAction('delete','',[...keys][0],new Set(keys),next);
  }
  function deleteLayers(ids,fromTree) {
    const roots=layerNodes.filter(entry=>{
      if (!ids.has(entry.id)) return false;
      for (let p=entry.parent;p;p=p.parent) if (ids.has(p.id)) return false;
      return true;
    });
    if (!roots.length) return;
    const first=layerRows().findIndex(r=>r.dataset.layer===roots[0].id);
    const page=layerPage(),groups=new Map(),blocks=[];
    for (const entry of roots) {
      if (isBlockRoot(entry)) {
        blocks.push(entry.block.id);
        continue;
      }
      if (!groups.has(entry.block)) groups.set(entry.block,{source:entry.source,changes:[]});
      groups.get(entry.block).changes.push(removeSourceNode(entry.source,entry.node));
    }
    const edits=[];
    let converts=false;
    for (const [block,{source,changes}] of groups) {
      const html=patchSource(source,changes);
      const native=block && rawElementHTML(block)===null;
      if (native) converts=true;
      edits.push(()=>{
        if (!block) page.codeHTML=html;
        else if (native) block.props.sectionCode={...block.props.sectionCode,html,ids:[block.id]};
        else if (block.props.sectionCode?.html!=null) block.props.sectionCode.html=html;
        else block.props.code=html;
      });
    }
    function apply() {
      if (page!==layerPage() || roots.some(e=>e.source!==(e.block ? blockSource(e.block) : page.codeHTML))) return;
      _undoPending=false;
      pushUndo();
      clearBuilderSelection();
      for (const fn of edits) fn();
      for (const id of blocks) {
        const ctx=findBlockContext(id);
        if (ctx) ctx.blocks.splice(ctx.index,1);
      }
      if (page.codeHTML==null) setProjectIdInUrl(STATE.currentProjectId,STATE.currentPageIndex);
      refreshDesignEditor();
      const rows=layerRows();
      const row=rows[Math.max(0,Math.min(first,rows.length-1))];
      if (row && fromTree) {
        pickLayer(layerNodes.find(n=>n.id===row.dataset.layer),{},true);
      } else if (fromTree) document.getElementById('left-tab-layout').focus();
    }
    if (converts) confirmMarkupChange('The affected preset content',apply);
    else apply();
  }
  function deleteGroup() {
    if (multiple()===files) deleteFiles(files.ids);
    else if (multiple()===layers) deleteLayers(layers.ids,workspace.dataset.browser==='layers');
  }
  remove.onclick=deleteGroup;
  bar.querySelector('[data-clear]').onclick=()=>{
    const group=multiple();
    clear();
    if (group===layers) focusLayer(activeLayer);
    else focusFile(openPath());
  };
  function menu(kind,id) {
    const group=multiple();
    if (!group || group!==(kind==='files'?files:layers) || !group.ids.has(id)) return;
    return [group.ids.size+' '+kind,[['Delete selected',deleteGroup],['Clear selection',clear]]];
  }

  function keyboard(e) {
    if (e.defaultPrevented || e.isComposing || e.altKey || document.querySelector('dialog[open]')) return;
    const isLayer=e.currentTarget===tree,group=isLayer?layers:files;
    const item=e.target.closest(isLayer ? '[data-layer]' : '[data-file],summary');
    if (!item) return;
    const rows=isLayer ? layerRows() : fileRows();
    const key=e.key, index=rows.indexOf(item), cmd=e.metaKey || e.ctrlKey;
    const id=isLayer ? item.dataset.layer : item.dataset.file;
    const entry=isLayer && layerNodes.find(n=>n.id===id);
    const consume=()=>{e.preventDefault();e.stopPropagation();};
    if (cmd && key.toLowerCase()==='a') {
      consume();
      const all=isLayer ? rows.map(r=>r.dataset.layer) : paths();
      if (!all.length) return;
      group.all(all);
      if (isLayer) updateLayers(id,true);
      else updateFiles(id);
      return;
    }
    if (key==='Escape') { consume(); clear(); return; }
    if (key==='Delete' || key==='Backspace') {
      consume();
      if (e.repeat || !id) return;
      if (group.ids.size>1) deleteGroup();
      else if (isLayer) deleteLayers(new Set([id]),true);
      else deleteFiles(new Set([id]));
      return;
    }
    if (cmd && /^(ArrowUp|ArrowDown)$/.test(key)) {
      if (!isLayer || multiple() || currentLayer()!==entry) consume();
      return;
    }
    if (cmd && key!==' ') return;
    if (!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(key)) return;
    consume();
    let next;
    if (key==='Enter' && isLayer && !modified(e) && !multiple() && STATE.currentMode==='visual' && svgDrawing.root(entry)) {
      pickLayer(entry,{},true);
      svgDrawing.start();
      return;
    }
    if (key==='ArrowDown') next=rows[index+1];
    else if (key==='ArrowUp') next=rows[index-1];
    else if (key==='Home') next=rows[0];
    else if (key==='End') next=rows.at(-1);
    else if (key==='ArrowLeft' || key==='ArrowRight') {
      const left=key==='ArrowLeft';
      if (isLayer) {
        if (entry.children.length && left!==foldedLayers.has(id)) return toggleLayer(entry,left);
        next=rows.find(r=>r.dataset.layer===(left?entry.parent:entry.children[0])?.id);
      } else {
        const parent=item.closest('details');
        if (!id && parent.open===left) {parent.open=!left;return;}
        next=left ? (id ? parent : parent?.parentElement.closest('details'))?.querySelector('summary') :
          !id && parent.contains(rows[index+1]) ? rows[index+1] : null;
      }
    } else next=item;
    if (!next) return;
    if (isLayer) pickLayer(layerNodes.find(n=>n.id===next.dataset.layer),e,true);
    else if (next.dataset.file) {
      if (!modified(e)) {next.click();focusFile(next.dataset.file);}
      else pickFile(next.dataset.file,e);
    } else {
      next.focus();
      if (next===item) next.click();
    }
  }
  tree.addEventListener('keydown',keyboard);
  fileTree.addEventListener('keydown',keyboard);
  return {pickFile,pickLayer,layerIds,clear,reset,paint,focusFile,deleteGroup,menu,
    get layerGroup(){return layers.ids.size>1;},get fileGroup(){return files.ids.size>1;}};
})();

// The dashboard and saved libraries share the same modifiers as the trees.
// Limit shortcuts to the item name so row actions and text fields stay native.
function bindCollectionSelection(list,selector,label,remove,onChange) {
  list.selectionActions?.remove();
  const items=[...list.querySelectorAll(selector)];
  if (!items.length) return;
  const model=itemSelection(),order=items.map((_,i)=>i);
  const bar=document.createElement('div');
  bar.className='collection-actions';
  bar.hidden=true;
  bar.innerHTML='<span role="status"></span><button type="button" class="btn btn-sm">Delete selected</button><button type="button" class="btn btn-sm">Clear</button>';
  list.selectionActions=bar;
  list.before(bar);
  function paint() {
    const multi=model.ids.size>1;
    bar.hidden=!multi;
    bar.firstChild.textContent=multi ? model.ids.size+' '+label+' selected' : '';
    items.forEach((item,i)=>item.setAttribute('aria-pressed',String(model.ids.has(i))));
    onChange?.(model.ids.size===1 ? [...model.ids][0] : null);
  }
  function select(index,e) {
    model.choose(order,index,e);
    items[index].focus({preventScroll:true});
    paint();
    items[index].scrollIntoView({block:'nearest'});
  }
  function clear() {
    model.clear();
    paint();
  }
  function deleteItems() {
    if (model.ids.size) remove([...model.ids]);
  }
  bar.querySelector('button').onclick=deleteItems;
  bar.lastChild.onclick=()=>{
    const first=items[[...model.ids][0]];
    clear();
    first?.focus();
  };
  items.forEach((item,i)=>{
    item.tabIndex=0;
    item.dataset.selectItem='';
    item.setAttribute('role','button');
    item.setAttribute('aria-pressed','false');
    item.title='Shift selects a range. Command or Ctrl adds or removes one.';
    item.onclick=e=>select(i,e);
    item.onkeydown=e=>{
      if (e.altKey || e.isComposing) return;
      const cmd=e.metaKey || e.ctrlKey;
      const key=e.key;
      if (!(cmd && key.toLowerCase()==='a') &&
          !['Escape','Backspace','Delete',' ','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (cmd && key.toLowerCase()==='a') {model.all(order);paint();return;}
      if (key==='Escape') return clear();
      if (key==='Backspace' || key==='Delete') {
        if (!e.repeat && model.ids.has(i)) deleteItems();
        return;
      }
      const next=key==='Home' ? 0 : key==='End' ? items.length-1 :
        ['ArrowUp','ArrowLeft'].includes(key) ? i-1 : ['ArrowDown','ArrowRight'].includes(key) ? i+1 : i;
      if (items[next]) select(next,e);
    };
  });
}
