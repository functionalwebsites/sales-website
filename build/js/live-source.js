// Both shares Visual's selection, project history and sandbox. The code pane
// is a view of the current file or style source, never another saved draft.
const liveSource=(()=>{
  const area=document.getElementById('property-workspace');
  const pane=document.getElementById('live-source');
  const divider=document.getElementById('live-divider');
  const path=document.getElementById('live-path');
  const hint=document.getElementById('live-hint');
  const surface=document.getElementById('live-editor');
  const props=document.getElementById('props-panel');
  const html=document.getElementById('live-html');
  const css=document.getElementById('live-css');
  let enabled=false, queued=false, editor, key, selection, language, styleMode=false, beforeEdit;
  const inspector=()=>props.querySelector('.css-inspector')?.liveStyle;
  const selected=()=>currentLayer() || layerNodes.find(n=>n.block?.id===STATE.selectedBlockId);
  // Parsers index the original file. CodeMirror always counts a newline as
  // one character, including in a file imported with Windows line endings.
  let original;
  function selectRange(from,to) {
    const pos=n=>original ? original.slice(0,n).replaceAll('\r\n','\n').length : n;
    editor.select(pos(from),pos(to));
  }
  function enable(on) {
    enabled=on && !isComponentEditor();
    area.classList.toggle('split',enabled);
    if (enabled) return schedule();
    editor?.destroy();
    key=editor=selection=beforeEdit=original=null;
    styleMode=false;
    divider.hidden=pane.hidden=true;
    clearMatch();
  }
  // Dirtiness is recorded just before a model edit. Coalesce multiple updates
  // from that edit, then read the finished model before the next paint.
  function schedule() {
    if (!enabled || queued) return;
    queued=true;
    queueMicrotask(()=>{
      queued=false;
      if (enabled && STATE.currentMode==='visual') sync();
    });
  }
  function sync() {
    const entry=selected();
    const style=inspector();
    const id=entry?.id;
    const moved=selection!==id;
    if (moved) styleMode=gridEditor.active || !!style?.key && !svgDrawing.root(entry);
    selection=id;
    const file=propertyPath && siteFiles?.get(propertyPath);
    const page=layerPage();
    const motion=animationEditor.source;
    const sheet=motion || (styleMode && style);
    const asset=file && file.pageIndex==null;
    const generated=!asset && !sheet && page.codeHTML==null;
    const name=asset ? file.path : selectedPagePath();
    language=sheet ? 'css' : asset ? name.split('.').pop().toLowerCase() : 'html';
    const available=!asset || ['css','js'].includes(language);
    divider.hidden=pane.hidden=!available;
    if (!available) {
      editor?.destroy();
      editor=key=null;
      area.classList.remove('split');
      return;
    }
    area.classList.add('split');
    const source=sheet ? sheet.value : asset ? file.content :
      page.codeHTML ?? publicSiteFiles(_projectData).get(name).content;
    const next=sheet ? JSON.stringify([name,id,sheet.key]) : name+':'+generated;
    const fresh=key!==next;
    path.textContent=path.title=sheet ? sheet.label : name;
    path.dataset.subject=language;
    html.parentElement.hidden=!style || !!motion;
    html.setAttribute('aria-pressed',String(!sheet));
    css.setAttribute('aria-pressed',String(!!sheet));
    hint.textContent=motion ? 'Select a keyframe in the CSS to edit it below.' : generated ? 'Generated HTML. Choose Code to edit the page or select an element to edit its CSS.' :
      sheet && sheet.key ? 'Shared rule · styles every match.' : '';
    const doc=source.replace(/\r\n?/g,'\n');
    original=!generated && source.includes('\r\n') ? source : null;
    if (fresh) {
      editor?.destroy();
      key=next;
      editor=compactCodeEditor(surface,language,doc,{
        'aria-labelledby':'live-path','aria-describedby':'live-hint',tabindex:'0',
        ...(generated?{'aria-readonly':'true'}:{})
      },write,{live:true,readOnly:generated,onCursor:cursor});
    }
    if (motion && fresh) {
      const range=animationEditor.range();
      if (range) selectRange(range.from,range.to);
    }
    if (doc!==editor.value) {
      editor.reflect(doc);
    } else if ((fresh || moved) && !sheet && !asset && entry && !surface.contains(document.activeElement)) {
      const node=generated ? layerCodeNode(entry,htmlTree(doc,true).nodes,doc) : entry.node;
      if (node) selectRange(node.loc.startOffset,node.loc.startTag.endOffset);
    }
  }
  function showStyle(on) {
    styleMode=on;
    schedule();
  }
  let previewBlock;
  function previewHTML(source,entry) {
    if (source==null) {
      previewBlock=null;
      return editor?.preview(null);
    }
    if (!editor) return;
    if (language!=='html' || surface.contains(document.activeElement)) return;
    if (entry.block) {
      // A raw element in an FW page is only part of the generated document.
      // Match it once per drag. Don't guess if compilation changed its source.
      if (!previewBlock) {
        const doc=editor.value;
        const node=layerCodeNode(entry,htmlTree(doc,true).nodes,doc);
        const at=node?.loc.startOffset-entry.node.loc.startOffset;
        if (!node || !doc.startsWith(entry.source,at)) return;
        previewBlock={before:doc.slice(0,at),after:doc.slice(at+entry.source.length)};
      }
      source=previewBlock.before+source+previewBlock.after;
    }
    editor.preview(source.replace(/\r\n?/g,'\n'));
  }
  function resume(file,at) {
    // The full editor may have been showing just one element. Its caller
    // translates the caret back into a file offset before closing that view.
    queueMicrotask(()=>{
      if (!enabled || !editor || path.textContent!==file || !at || at>=editor.state.doc.length) return;
      editor.select(at);
      cursor(at,false);
    });
  }
  html.onclick=()=>showStyle(false);
  css.onclick=()=>showStyle(true);
  // A keystroke in Code and a drag in Properties are distinct undo steps,
  // even when the two edits fall inside the same typing interval.
  area.addEventListener('focusin',()=>{
    if (enabled) _undoPending=false;
  });
  props.addEventListener('change',event=>{
    if (!enabled) return;
    if (event.target.matches('[aria-label="Style source"]')) showStyle(!!inspector()?.key);
    const rule=event.target.selectedRule?.();
    if (rule) selectRange(rule.start,rule.from-1);
  });
  props.addEventListener('focusin',event=>{
    if (!enabled) return;
    clearMatch();
    const input=event.target;
    if (animationEditor.active) return;
    const property=input.closest('[data-css-property]')?.dataset.cssProperty ||
      input.closest('.css-browser')?.currentProperty;
    if (property && inspector()?.key) showStyle(true);
    else if (input.matches('[data-text-index],[data-attribute]')) showStyle(false);
    // If we switched sources, wait for sync before selecting the value.
    queueMicrotask(()=>{
      if (!enabled || !editor || document.activeElement!==input) return;
      const node=currentLayer()?.node;
      const source=original || editor.value;
      if (input.scriptRange) {
        selectRange(input.scriptRange.from,input.scriptRange.to);
      } else if (property) {
        const rule=props.querySelector('[data-rule-picker]')?.selectedRule();
        const range=rule || (styleMode && inspector() ? {from:0,to:source.length} : inlineRange(node,source));
        if (!range) return;
        const value=authoredDeclarations(source.slice(range.from,range.to)).get(property);
        if (value) selectRange(range.from+value.from,range.from+value.to);
      } else if (node && layerPage().codeHTML!=null) {
        const loc=node.loc.attrs?.[input.dataset.attribute?.toLowerCase()] ||
          node.texts[input.dataset.textIndex]?.sourceCodeLocation;
        if (loc) selectRange(loc.startOffset,loc.endOffset);
      }
    });
  });
  function inlineRange(node,source) {
    const attr=node?.loc.attrs?.style;
    if (!attr || layerPage().codeHTML==null) return;
    const prefix=source.slice(attr.startOffset,attr.endOffset).match(/^style\s*=\s*(["']?)/i);
    if (prefix) return {from:attr.startOffset+prefix[0].length,to:attr.endOffset-prefix[1].length};
  }
  // A plain text edit can update the existing preview and input in place.
  // Compare the surrounding markup so pastes, nesting and mixed content
  // always take the full parse and render path.
  let textPatch=false;
  function patchText(previous) {
    const next=currentLayer();
    if (!previous || !next || !editableLayer(previous) || !editableLayer(next)) return false;
    const a=previous.node.loc, b=next.node.loc;
    if (previous.source.slice(0,a.startTag.endOffset)!==next.source.slice(0,b.startTag.endOffset) ||
        previous.source.slice(a.endTag.startOffset)!==next.source.slice(b.endTag.startOffset)) return false;
    const text=next.node.texts[0]?.value || '';
    const field=props.querySelector('[data-layer-text]');
    if (!field) return false;
    field.value=text;
    patchCanvas(next,{text});
    return true;
  }
  function write(value) {
    original=null;
    if (animationEditor.active) return animationEditor.write(value);
    const style=inspector();
    if (styleMode && style) return style.write(value);
    if (language==='html') {
      if (layerPage().codeHTML==null) return;
      beforeEdit=rememberInspector();
      const previous=currentLayer();
      pushUndoDebounced();
      layerPage().codeHTML=value;
      buildLayers();
      textPatch=patchText(previous);
      if (!textPatch) renderCanvas();
    } else {
      const file=siteFiles.get(propertyPath);
      pushUndoDebounced();
      writeSiteFile(file,value);
    }
  }
  // Structural edits can change every offset. Rebuild the controls against
  // the new source before accepting another input, without moving the caret.
  function chooseRule(rule) {
    const menu=props.querySelector('[aria-label="Style source"]');
    if (menu && rule!=null && menu.value!==rule && [...menu.options].some(o=>o.value===rule)) {
      menu.value=rule;
      menu.dispatchEvent(new Event('change'));
    }
  }
  function rebuild(same) {
    const scroll=props.scrollTop;
    const browse=same && props.querySelector('.css-browser')?.snapshot();
    const opened=new Set([...props.querySelectorAll('details[open] summary')].map(n=>n.textContent));
    const rule=inspector()?.key;
    const hadRules=props.querySelector('[aria-label="Style source"]')?.options.length>1;
    renderProps();
    if (same) {
      if (hadRules) chooseRule(rule);
      if (browse) props.querySelector('.css-browser')?.restore(browse);
      for (const summary of props.querySelectorAll('details > summary')) {
        if (opened.has(summary.textContent)) summary.parentElement.open=true;
      }
    }
    props.scrollTop=same ? scroll : 0;
  }
  function restore(snapshot) {
    // A builder undo also invalidates this editor's local history.
    key=null;
    const entry=matchingLayer(snapshot);
    if (entry) activateLayer(entry);
    rebuild(!!entry);
    if (entry) showLayerSelection();
  }
  function clearMatch() {
    props.querySelector('[data-live-match]')?.removeAttribute('data-live-match');
  }
  function mark(row) {
    clearMatch();
    if (!row) return;
    row.setAttribute('data-live-match','');
    const details=row.closest('details');
    if (details) details.open=true;
    if (!row.offsetHeight) return;
    const box=props.getBoundingClientRect(), rect=row.getBoundingClientRect();
    if (rect.top<box.top) props.scrollTop+=rect.top-box.top-6;
    else if (rect.bottom>box.bottom) props.scrollTop+=rect.bottom-box.bottom+6;
  }
  function followCSS(text,at) {
    const source='x{'+text+'}';
    while (at>0 && /[;\s]/.test(text[at-1])) at--;
    let decl=declarationParser.parse(source).resolveInner(at+2,at ? -1 : 1);
    while (decl && decl.name!=='Declaration') decl=decl.parent;
    const key=decl && source.slice(decl.firstChild.from,decl.firstChild.to);
    const prop=key?.startsWith('--') ? key : key?.toLowerCase();
    if (prop && props.querySelector('.css-browser[open]')?.currentProperty===prop) return clearMatch();
    mark([...props.querySelectorAll('[data-css-property]')].find(row=>row.dataset.cssProperty===prop));
  }
  function cursor(at,changed) {
    if (!enabled || (!changed && !editor.state.selection.main.empty)) return;
    learning.refresh();
    const source=original || editor.value;
    if (original) {
      for (let i=0;i<at;i++) if (source[i]==='\r' && source[i+1]==='\n') at++;
    }
    if (animationEditor.active) return animationEditor.follow(at);
    if (styleMode && inspector()) return followCSS(source,at);
    if (language==='html') {
      if (layerPage().codeHTML==null) return;
      const target=layerNodes.findLast(({node:{loc}})=>loc.startOffset<=at && at<loc.endOffset);
      // A paste of a whole page leaves the caret after </html>. Keep a
      // surviving selection but never point a control at a different tag.
      const embedded=!target && !changed && inspector()?.embeddedAt(at);
      const id=target?.id ?? (embedded ? activeLayer : changed ? matchingLayer(beforeEdit)?.id : null);
      const same=id===activeLayer;
      if (!same || changed) {
        activeLayer=selection=id;
        STATE.selectedBlockId=null;
        for (let parent=target?.parent;parent;parent=parent.parent) foldedLayers.delete(parent.id);
        renderHTMLLayers(true);
        if (!same || !textPatch) rebuild(same);
        showLayerSelection(!same);
      }
      const node=target?.node;
      if (!node) {
        const rule=embedded || inspector()?.embeddedAt(at);
        if (!rule) return clearMatch();
        chooseRule(rule.key);
        return followCSS(source.slice(rule.from,rule.to),at-rule.from);
      }
      const inside=loc=>loc && loc.startOffset<=at && at<=loc.endOffset;
      if (inside(node.loc.attrs?.style)) {
        const range=inlineRange(node,source);
        if (range && at>=range.from && at<=range.to) {
          chooseRule('');
          return followCSS(source.slice(range.from,range.to),at-range.from);
        }
      }
      const field=[...props.querySelectorAll('[data-text-index],[data-attribute]')].find(el=>
        inside(node.loc.attrs?.[el.dataset.attribute?.toLowerCase()]) || inside(node.texts[el.dataset.textIndex]?.sourceCodeLocation));
      mark(field?.closest('label'));
    } else {
      if (changed) rebuild(true);
      const selector=props.querySelector('[data-rule-picker]');
      selector?.followCode(at);
      const range=selector?.selectedRule();
      if (range && at>=range.from && at<=range.to) {
        return followCSS(source.slice(range.from,range.to),at-range.from);
      }
      const input=[...props.querySelectorAll('[data-script-value]')].find(el=>el.scriptRange.from<=at && el.scriptRange.to>=at);
      mark(input?.parentElement);
    }
  }
  // Keep the pane usable with a narrow inspector or the mobile keyboard.
  const vertical=()=>getComputedStyle(divider).cursor==='col-resize';
  new ResizeObserver(()=>{
    divider.setAttribute('aria-orientation',vertical()?'vertical':'horizontal');
  }).observe(area);
  function resize(percent) {
    const value=Math.max(20,Math.min(70,Math.round(percent)));
    divider.setAttribute('aria-valuenow',value);
    area.style.setProperty('--code-share',value+'%');
  }
  divider.onpointerdown=event=>{
    if (event.button!==0) return;
    divider.setPointerCapture(event.pointerId);
    const rect=area.getBoundingClientRect();
    divider.onpointermove=e=>resize(100*(vertical()?(e.clientX-rect.left)/rect.width:(e.clientY-rect.top)/rect.height));
  };
  divider.onlostpointercapture=()=>divider.onpointermove=null;
  divider.ondblclick=()=>resize(40);
  divider.onkeydown=event=>{
    const delta={ArrowUp:-5,ArrowDown:5,ArrowLeft:-5,ArrowRight:5,Home:-100,End:100}[event.key];
    if (!delta) return;
    event.preventDefault();
    resize(Number(divider.getAttribute('aria-valuenow'))+delta);
  };
  function followFrame() {
    const range=animationEditor.range();
    if (enabled && editor && range && !surface.contains(document.activeElement)) selectRange(range.from,range.to);
  }
  return {enable,schedule,restore,rebuild,resume,previewHTML,followFrame,showHTML:()=>showStyle(false),
    showCSS:()=>showStyle(true),
    previewStyle(value,entry,style) {
      if (!enabled) return;
      if (value==null) return previewHTML(null);
      if (styleMode) return editor?.preview(value.replace(/\r\n?/g,'\n'));
      if (!style.key) {
        const edit=attributeChange(entry.source,entry.node,'style',value);
        previewHTML(patchSource(entry.source,[edit]),entry);
      } else {
        const range=style.range;
        if (range) previewHTML(patchSource(entry.source,[{...range,value}]),entry);
      }
    },
    previewMotion(value){ if (enabled && animationEditor.active) editor?.preview(value?.replace(/\r\n?/g,'\n')); },
    get enabled(){return enabled;},
    focused:()=>enabled && surface.contains(document.activeElement) && editor ?
      {state:editor.state,language,property:props.querySelector('[data-live-match]')?.dataset.cssProperty} : null};
})();
