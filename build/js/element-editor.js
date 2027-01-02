// Only bind a single literal text run. Replacing the textContent of a mixed
// paragraph would remove links, comments and inline formatting.
function canvasTextNode(node) {
  return !!node?.loc.endTag && (node.tag.includes('-') || /^(h[1-6]|p|span|a|button|label|li|strong|em|small|blockquote|code|pre|figcaption|summary|td|th|div|address|caption|legend|dt|dd|mark|time|abbr|data|q|cite|dfn|sub|sup|kbd|samp|var|ins|del|s|b|i|u|bdi|bdo|rt|rp|output)$/.test(node.tag))
    && (node.raw.childNodes.length===0 || (node.raw.childNodes.length===1 && node.texts.length===1));
}
function editableLayer(entry) {
  return (!entry.block || rawElementHTML(entry.block)!=null) && !entry.children.length && canvasTextNode(entry.node);
}

// Shared by the ordinary canvas and the opaque-origin HTML preview. This
// function is also serialized into the preview and must not close over state.
function installTextEditing(doc,attribute,notify,range) {
  doc.addEventListener('input',event=>{
    const el=event.target;
    if (el.matches('input[type=range][data-layer-active]')) range(el.getAttribute(attribute),el.value);
  },true);
  const win = doc.defaultView;
  let editing, original, previousMode;
  function start(target) {
    if (!target?.hasAttribute('data-edit-text') || editing===target) return;
    editing?.blur();
    editing = target;
    original = target.textContent;
    previousMode = target.getAttribute('contenteditable');
    target.setAttribute('contenteditable','plaintext-only');
    target.focus();
    const range = doc.createRange();
    range.selectNodeContents(target);
    const selection = win.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  win.addEventListener('dblclick',event=>{
    const el = event.target.closest('[data-edit-text]');
    if (!el || el.closest('[data-motion-editing]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    start(el);
  },true);
  win.addEventListener('click',event=>{
    if (!editing || !editing.contains(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
  win.addEventListener('input',event=>{
    if (event.target===editing) notify(editing.getAttribute(attribute),editing.textContent);
  },true);
  win.addEventListener('keydown',event=>{
    if (!editing || event.target!==editing || event.isComposing) return;
    if (event.key==='Escape') {
      editing.textContent=original;
      notify(editing.getAttribute(attribute),original);
    } else if (event.key!=='Enter' || event.shiftKey) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    editing.blur();
  },true);
  win.addEventListener('blur',event=>{
    if (editing && event.target===editing) {
      if (previousMode===null) editing.removeAttribute('contenteditable');
      else editing.setAttribute('contenteditable',previousMode);
      editing=null;
    }
  },true);
  return start;
}

// A real input has both a current value and a default value. In the designer
// an intentional drag changes the default. In Test site it only changes state.
function changeCanvasRange(id,value) {
  const entry=currentLayer();
  if (!entry || entry.id!==id || entry.node.tag!=='input' || entry.node.attrs.type!=='range' ||
      typeof value!=='string' || !Number.isFinite(Number(value)) || builderSelection.layerGroup) return;
  const field=document.querySelector('#props-panel [data-attribute=value]');
  if (!field) return;
  field.value=value;
  field.dispatchEvent(new Event('input',{bubbles:true}));
  liveSource.showHTML();
}

function applyCanvasPatch(element,patch,start) {
  if (!element) return;
  for (const [key,value] of Object.entries(patch.attributes || {})) {
    if (value==null) element.removeAttribute(key);
    else element.setAttribute(key,value);
    if (key==='value' && element.matches('input[type=range]')) element.value=value ?? '';
  }
  if (patch.edit) start?.(element);
  if (typeof patch.text==='string' && element.hasAttribute('data-edit-text') && !element.isContentEditable) element.textContent=patch.text;
  if (typeof patch.style==='string') {
    if (patch.style) element.setAttribute('style',patch.style);
    else element.removeAttribute('style');
  }
}
const canvasEditors = new WeakMap();
function flushLayerPatches(frame) {
  const patches=frame.pendingLayerPatches;
  frame.pendingLayerPatches=null;
  svgDrawing.sync();
  for (const [id,patch] of patches || []) {
    const entry=layerNodes.find(n=>n.id===id);
    if (entry) patchCanvas(entry,patch);
  }
}
function patchCanvas(entry,patch) {
  // A control can change immediately after insertion, before srcdoc has loaded.
  const frame=entry.block ? document.getElementById('canvas-iframe') : visualSource.querySelector('iframe');
  const pending=frame.pendingLayerPatches;
  if (pending) {
    const previous=pending.get(entry.id);
    pending.set(entry.id,{...previous,...patch,attributes:{...previous?.attributes,...patch.attributes}});
    return;
  }
  if (!entry.block) {
    visualSource.querySelector('iframe').contentWindow?.postMessage({patchLayer:entry.node.index,patch},'*');
    return;
  }
  const doc = document.getElementById('canvas-iframe').contentDocument;
  const target = [...doc.querySelectorAll('[data-visual-layer]')].find(el=>el.dataset.visualLayer===entry.id);
  applyCanvasPatch(target,patch,canvasEditors.get(doc));
  if (!patch.edit) updateCanvasIframeHeight();
}
function changeLayerText(entry,value,fromCanvas=false) {
  if (!entry || !editableLayer(entry)) return;
  const loc = entry.node.texts[0]?.sourceCodeLocation;
  const from = loc?.startOffset ?? entry.node.loc.startTag.endOffset;
  const to = loc?.endOffset ?? from;
  const next = patchSource(entry.source,[{from,to,value:escapeHtml(value)}]);
  commitLayer(entry,next,entry.node.index,true,fromCanvas ? {} : {text:value});
  if (fromCanvas && activeLayer===entry.id) {
    const field = document.querySelector('#props-panel [data-layer-text]');
    if (field) field.value=value;
  }
}
function editOnCanvas() {
  const entry=currentLayer();
  if (!entry) return;
  if (isMobile()) switchMobileTab('canvas');
  showLayerSelection(true);
  patchCanvas(entry,{edit:true});
}

// Keep comments on either side of the value, including before !important.
function declarationValueRange(decl) {
  const colon=decl.getChild(':');
  if (!colon) return null;
  let start=colon.nextSibling, end=decl.lastChild;
  while (start?.name==='Comment') start=start.nextSibling;
  while (end && ['Important','Comment'].includes(end.name)) end=end.prevSibling;
  if (!start || start.name==='Important') return {from:colon.to,to:colon.to};
  return {from:start.from,to:end.to};
}
// Use the same CSS parser as Code mode. Patch the declaration's value range
// rather than serializing CSSStyleDeclaration, which loses comments and units.
function rewriteDeclaration(css,property,value) {
  const wrapped = 'x{'+css+'}';
  const block = declarationParser.parse(wrapped).topNode.firstChild?.getChild('Block');
  let match;
  for (const decl of block?.getChildren('Declaration') || []) {
    const key=decl.firstChild;
    const name=wrapped.slice(key.from,key.to);
    if ((name.startsWith('--')?name:name.toLowerCase())!==property) continue;
    if (!match?.getChild('Important') || decl.getChild('Important')) match=decl;
  }
  if (!match) {
    if (!value) return css;
    const prefix=css.trimEnd();
    const indent=css.match(/\n([ \t]+)\S/)?.[1] || '  ';
    const line=prefix && !prefix.endsWith(';') ? prefix+';' : prefix;
    if (css.includes('\n')) return line+'\n'+indent+property+': '+value+';\n'+(css.match(/\n([ \t]*)$/)?.[1] || '');
    return line+(line?'\n':'')+property+': '+value+';';
  }
  if (!value) {
    const end = match.nextSibling?.name===';' ? match.nextSibling.to : match.to;
    return css.slice(0,match.from-2)+css.slice(end-2);
  }
  const range=declarationValueRange(match);
  return range ? css.slice(0,range.from-2)+value+css.slice(range.to-2) : css;
}

// Keep the original selector, surrounding at-rules and offsets. This also
// makes media rules editable without moving them out of their breakpoint.
function styleRuleRanges(sheet) {
  const rules=[];
  function visit(parent,conditions) {
    for (let rule=parent.firstChild;rule;rule=rule.nextSibling) {
      const block=rule.getChild('Block');
      if (!block || sheet[block.to-1]!=='}') continue;
      const selector=sheet.slice(rule.from,block.from).trim();
      if (rule.name==='RuleSet') {
        rules.push({selector,conditions,from:block.from+1,to:block.to-1});
      } else if (/^@(media|supports|layer|container)\b/i.test(selector)) {
        visit(block,[...conditions,selector]);
      }
    }
  }
  visit(declarationParser.parse(sheet).topNode,[]);
  return rules;
}

function authoredDeclarations(css) {
  const source='x{'+css+'}';
  const block=declarationParser.parse(source).topNode.firstChild?.getChild('Block');
  const entries=new Map();
  for (const decl of block?.getChildren('Declaration') || []) {
    const range=declarationValueRange(decl);
    if (!range) continue;
    const key=source.slice(decl.firstChild.from,decl.firstChild.to);
    const property=key.startsWith('--') ? key : key.toLowerCase();
    const priority=decl.getChild('Important');
    if (!priority && entries.get(property)?.priority) continue;
    entries.set(property,{value:source.slice(range.from,range.to),priority:!!priority,
      from:range.from-2,to:range.to-2});
  }
  return entries;
}

// Rules are offered individually, so editing a class is a deliberate choice.
// The default declaration list always belongs to the selected HTML element.
function ruleSources(entry,visitSheet) {
  if (isComponentEditor()) return [];
  const page=layerPage();
  const sources=[];
  const template=document.createElement('template');
  let target;
  if (!entry.block) {
    template.innerHTML=decorateSource(entry.source,htmlTree(entry.source,true).nodes);
    target=template.content.querySelector('[data-editor-layer="'+entry.node.index+'"]');
  } else {
    // A detached path mirrors the export without the canvas control wrappers.
    const path=[];
    for (let n=entry;n;n=n.parent) path.unshift(n);
    template.innerHTML='<main>'+path.map(n=>n.source.slice(n.node.loc.startOffset,n.node.loc.startTag.endOffset)).join('');
    target=template.content.querySelector('main');
    while (target?.firstElementChild) target=target.firstElementChild;
  }
  if (!target) return sources;
  function scan(name,get,set,embeddedOffset) {
    const sheet=get();
    const matched=[];
    const occurrences=new Map();
    for (const rule of styleRuleRanges(sheet)) {
      const {selector,conditions,from}=rule;
      try { if (!target.matches(selector)) continue; } catch { continue; }
      matched.push(rule);
      let to=rule.to;
      const label=[selector,...conditions].join(' · ');
      const index=occurrences.get(label) || 0;
      occurrences.set(label,index+1);
      sources.push({selector,conditional:conditions.length>0,key:name+'#'+index+':'+label,label:label+' · '+name,
        embeddedRange:embeddedOffset && (()=>{
          const offset=embeddedOffset();
          return {from:offset+from,to:offset+to};
        }),
        read:()=>get().slice(from,to),
        reveal:()=>{
          const offset=embeddedOffset ? embeddedOffset() : 0;
          setWorkspacePanels(workspace.dataset.browser,'code',{path:embeddedOffset ? selectedPagePath() : name});
          sourceEditor.select(offset+from,offset+to);
        },
        write:value=>{
          const current=get();
          if (current.slice(from,to)===value) return;
          pushUndoDebounced();
          set(current.slice(0,from)+value+current.slice(to));
          to+=get().length-current.length;
        }});
    }
    visitSheet?.({name,read:get,set,matched});
  }
  const globalPath=sourcePath(_projectData,'css/pages.css');
  const pagePath=selectedPagePath();
  const links=new Set([...template.content.querySelectorAll('link[rel~="stylesheet"][href]')].map(el=>localFilePath(el.getAttribute('href'),pagePath)));
  if (_projectData.projectType!=='plain' && globalPath && (entry.block || links.has(globalPath))) {
    scan(globalPath,()=>_projectData.globalCSS || '',(css,defer)=>{
      _projectData.globalCSS=css;
      if (defer) return;
      const style=document.getElementById('canvas-iframe').contentDocument?.getElementById('fw-pages-css');
      if (entry.block && style) {
        style.textContent=css;
        canvasWidth.scan(style.ownerDocument);
      }
      else renderCanvas();
    });
  }
  if (!entry.block) {
    // Read positions again after HTML inspector changes shift the source.
    let lastHTML,locations;
    function embeddedStyles() {
      if (locations && page.codeHTML===lastHTML) return locations;
      const styles=[];
      function visit(node) {
        if (node.tagName==='style' && node.sourceCodeLocation?.endTag) styles.push(node.sourceCodeLocation);
        for (const child of node.childNodes || []) visit(child);
      }
      lastHTML=page.codeHTML;
      visit(htmlTree(lastHTML,true).tree);
      locations=styles;
      return styles;
    }
    embeddedStyles().forEach((_,i)=>{
      scan('<style> '+(i+1),()=>{
        const loc=embeddedStyles()[i];
        return page.codeHTML.slice(loc.startTag.endOffset,loc.endTag.startOffset);
      },(css,defer)=>{
        const loc=embeddedStyles()[i];
        page.codeHTML=patchSource(page.codeHTML,[{from:loc.startTag.endOffset,to:loc.endTag.startOffset,value:css.replace(/<\/style/gi,'<\\/style')}]);
        if (defer) return;
        renderHTMLLayers();
        renderCanvas();
      },()=>embeddedStyles()[i].startTag.endOffset);
    });
  } else {
    for (const path of page.linkedFiles || []) links.add(path);
  }
  for (const path of links) {
    if (!path?.endsWith('.css') || !Object.hasOwn(_projectData.sourceFiles?.added || {},path)) continue;
    scan(path,()=>_projectData.sourceFiles.added[path],(css,defer)=>{
      _projectData.sourceFiles.added[path]=css;
      if (!defer) renderCanvas();
    });
  }
  for (const key of Object.keys(_projectData.sourceFiles?.edits || {})) {
    const path=sourcePath(_projectData,key);
    if (!path?.endsWith('.css') || (!entry.block && !links.has(path))) continue;
    scan(path,()=>_projectData.sourceFiles.edits[key],(css,defer)=>{
      _projectData.sourceFiles.edits[key]=css;
      if (!defer) renderCanvas();
    });
  }
  return sources;
}
function swatchValue(value) {
  if (!value || /var\(|currentcolor/i.test(value) || !CSS.supports('color',value)) return null;
  const pen=document.createElement('canvas').getContext('2d');
  pen.fillStyle=value;
  if (pen.fillStyle.startsWith('#')) return pen.fillStyle;
  pen.fillRect(0,0,1,1);
  const [r,g,b]=pen.getImageData(0,0,1,1).data;
  return '#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function inspectorControl(parent,tag,text,cls) {
  const el=document.createElement(tag);
  if (cls) el.className=cls;
  if (text) el.textContent=text;
  parent.append(el);
  return el;
}
function renderStyleInspector(form,entry) {
  const group=document.createElement('section');
  group.className='css-inspector';
  group.setAttribute('aria-label','Element styles');
  form.append(group);
  const source=inspectorControl(group,'select');
  source.setAttribute('aria-label','Style source');
  let rules,sheets;
  function refreshSources(event) {
    const previous=source.value;
    const firstLoad=!source.options.length;
    const selected=currentLayer() || entry;
    sheets=[];
    rules=ruleSources(selected,sheet=>sheets.push(sheet));
    const motion=form.querySelector('.motion-open');
    if (motion) animationEditor.offer(motion,selected,sheets);
    source.replaceChildren(new Option('Inline CSS',''));
    rules.forEach(rule=>source.append(new Option(rule.label,rule.key)));
    source.hidden=!rules.length;
    if (rules.some(rule=>rule.key===previous)) source.value=previous;
    // Reflect an unambiguous authored rule in Plain HTML. Leave an explicit
    // choice for competing rules, breakpoints and elements with inline edits.
    if ((firstLoad || event?.type==='refresh-sources') && _projectData.projectType==='plain' &&
        !(currentLayer() || entry).node.attrs.style) {
      const base=rules.filter(rule=>!rule.conditional && rule.selector!=='*');
      if (base.length===1) source.value=base[0].key;
    }
    selectSource();
  }
  const shared=inspectorControl(group,'p','Shared rule. Changes affect every matching element.');
  const reveal=inspectorControl(group,'button','Show rule in Code');
  reveal.type='button';
  reveal.onclick=()=>active?.reveal();
  const codeLabel=inspectorControl(group,'div','', 'css-label');
  const title=inspectorControl(codeLabel,'strong');
  const move=inspectorControl(group,'button','Move CSS','move-element-css');
  move.type='button';
  move.setAttribute('aria-controls','css-move');
  move.title='Move this element’s inline styles to a stylesheet';
  move.onclick=()=>moveCSS.open(currentLayer().node);
  function updateMove() {
    move.hidden=!!active || !!entry.block || isComponentEditor() || !css.value.trim();
  }
  title.id='css-label-'+uid();
  const field=inspectorControl(codeLabel,'div',null,'code-surface css-declarations');
  const css=compactCodeEditor(field,'css','',{
    'aria-labelledby':title.id,'aria-placeholder':'Add CSS declarations'
  },apply);
  let active;
  function selectSource() {
    active=rules.find(rule=>rule.key===source.value);
    title.textContent=active?'Rule CSS':'Inline CSS';
    shared.hidden=reveal.hidden=!active;
    css.value=active ? active.read() : currentLayer()?.node.attrs.style || '';
    updateMove();
    syncFields();
  }
  function apply() {
    const current=currentLayer();
    if (current?.id!==entry.id) return;
    const value=css.value;
    const previous=active ? active.read() : current.node.attrs.style;
    if (active) active.write(value);
    else {
      const edit=attributeChange(current.source,current.node,'style',value || null);
      commitLayer(current,patchSource(current.source,[edit]),current.node.index,true,{style:value});
    }
    if (/animation/i.test(previous || '') || /animation/i.test(value)) {
      const row=form.querySelector('.motion-open');
      if (row) animationEditor.offer(row,currentLayer());
    }
    updateMove();
    syncFields();
  }
  // Editing a rule can move all subsequent ranges in the same stylesheet.
  // Re-read the ranges before selecting another rule, preserving source order.
  source.onchange=refreshSources;
  group.addEventListener('refresh-sources',refreshSources);
  group.liveStyle={
    get key(){ return source.value; },
    get sheets(){ return sheets; },
    get label(){ return active?.label || 'Inline CSS'; },
    get value(){ return css.value; },
    get range(){ return active?.embeddedRange?.(); },
    write(value){ css.value=value; apply(); },
    // Match an embedded declaration by source position, even when several
    // identical selectors apply to this element at different breakpoints.
    embeddedAt(at) {
      for (const rule of rules) {
        const range=rule.embeddedRange?.();
        if (range && range.from<=at && at<=range.to) return {...range,key:rule.key};
      }
    }
  };
  group.explore=mountCSSBrowser(form,entry,group.liveStyle);
  group.grid=gridEditor.mount(group,entry,css,()=>rules);
  group.append(codeLabel);
  // Include extra declarations from matching selectors on first inspection.
  // Keep shared edits in their own rule and recalculate shifted ranges.
  const syncFields=styleControls(group,entry.node.tag,()=>css.value,value=>{ css.value=value; apply(); },
    ()=>active ? [] : rules.filter(rule=>rule.selector!=='*').map(rule=>({
      ...rule,write(value) {
        rule.write(value);
        rules=ruleSources(currentLayer() || entry);
        syncFields();
      }
    })));
  refreshSources();
}

// Shared by element properties and the stylesheet rule editor.
function styleControls(group,tag,read,write,related=()=>[],keyframe=false) {
  const notice=inspectorControl(group,'small','');
  notice.setAttribute('role','status');
  const controls=[];
  const standard=new Set();
  const prefix=group.closest('#section-properties') ? 'section-style-' : 'style-';
  const extra=inspectorControl(group,'div',null,'css-extra');
  // Keep authored spelling (variables, functions, units and shorthand) and
  // reuse focused inputs as the declaration list changes under the cursor.
  const fields=new Map();
  function syncExtras(css) {
    const entries=authoredDeclarations(css);
    const shared=related();
    for (const rule of shared) {
      for (const [key,decl] of authoredDeclarations(rule.read())) {
        if (!entries.has(key)) entries.set(key,{...decl,rule});
      }
    }
    for (const [key,field] of fields) {
      if (field===document.activeElement && field.cssRule) {
        field.cssRule=shared.find(r=>r.key===field.cssRule.key) || field.cssRule;
      }
      if (!entries.has(key) && field!==document.activeElement) {
        field.parentElement.remove();
        fields.delete(key);
      }
    }
    for (const [key,{value,rule}] of entries) {
      if (group.grid && !rule && ((!group.grid.panel.hidden && key==='grid-template-rows') ||
          (group.grid.gridItem && ['grid-column','grid-row'].includes(key)))) continue;
      if (standard.has(key) || (!tag && key.startsWith('--'))) continue;
      let field=fields.get(key);
      if (!field) {
        const label=inspectorControl(extra,'label',key);
        label.dataset.cssProperty=key;
        field=inspectorControl(label,'input',null,'input');
        const origin=inspectorControl(label,'small');
        origin.id='css-origin-'+uid();
        field.setAttribute('aria-label',key);
        field.setAttribute('aria-describedby',origin.id);
        field.spellcheck=false;
        field.autocomplete='off';
        field.oninput=()=>{
          const next=field.value.trim();
          if (next && !CSS.supports(key,next)) {
            field.setAttribute('aria-invalid','true');
            notice.textContent='Check the CSS value for '+key+'.';
            return;
          }
          field.removeAttribute('aria-invalid');
          const target=field.cssRule;
          if (target) target.write(rewriteDeclaration(target.read(),key,next));
          else write(rewriteDeclaration(read(),key,next));
        };
        field.onblur=()=>queueMicrotask(syncFields);
        fields.set(key,field);
      }
      if (field!==document.activeElement) field.cssRule=rule;
      field.nextElementSibling.textContent=rule ? 'Shared rule · '+rule.label : '';
      if (field!==document.activeElement) {
        field.value=value;
        field.removeAttribute('aria-invalid');
      }
    }
  }
  function syncFields() {
    const style=document.createElement('div').style;
    const value=read();
    style.cssText=value;
    notice.textContent=value.trim() && !style.length ? 'Enter CSS declarations such as height: 160px.' : '';
    group.grid?.sync(style);
    group.explore?.sync(style);
    syncExtras(value);
    for (const control of controls) control(style);
  }
  function control(parent,name,property,limit) {
    const row=inspectorControl(parent,'div',null,'style-row');
    row.dataset.cssProperty=property;
    const label=inspectorControl(row,'label',name);
    const value=inspectorControl(row,'input',null,'input');
    value.type='text';
    standard.add(property);
    value.id=prefix+property;
    label.htmlFor=value.id;
    value.autocomplete='off';
    value.spellcheck=false;
    const adjust=inspectorControl(row,'input');
    adjust.setAttribute('aria-label',name+(limit?' slider':' picker'));
    adjust.type=limit?'range':'color';
    value.placeholder=['height','width','margin'].includes(property)?'auto':'default';
    if (limit) {adjust.min=0;adjust.max=limit;adjust.step=1;}
    let unit='px';
    function update(next) {
      const literal=next.trim();
      const normalized=limit && /^\d+(?:\.\d+)?$/.test(literal) ? literal+unit : literal;
      if (normalized && !CSS.supports(property,normalized)) {
        value.setAttribute('aria-invalid','true');
        notice.textContent='Check the CSS value for '+name.toLowerCase()+'.';
        return;
      }
      value.removeAttribute('aria-invalid');
      write(rewriteDeclaration(read(),property,normalized));
    }
    value.oninput=()=>update(value.value);
    value.onblur=()=>syncFields();
    adjust.oninput=()=>update(adjust.value+(limit?unit:''));
    controls.push(style=>{
      const literal=style.getPropertyValue(property);
      const current=!limit && /^rgb\(/.test(literal) ? swatchValue(literal) || literal : literal;
      if (value!==document.activeElement) {
        value.value=current;
        value.removeAttribute('aria-invalid');
      }
      if (!limit) {
        const hex=swatchValue(current);
        adjust.value=hex || (property==='color'?'#000000':'#ffffff');
        return;
      }
      const match=/^(-?\d*\.?\d+)(px|%|v[wh]|[sdl]v[wh]|r?em|ch)?$/i.exec(current);
      unit=match?.[2] || 'px';
      const n=Number(match?.[1] || 0);
      const max=unit==='px'?limit:unit.endsWith('em')?10:100;
      adjust.max=Math.max(n,max);
      adjust.min=property==='margin'?Math.min(-max,n):0;
      const decimals=match?.[1].split('.')[1]?.length || 0;
      adjust.step=10**-Math.max(unit==='px'?0:1,decimals);
      adjust.value=n;
      adjust.disabled=!!current && !match && current!=='auto';
      adjust.setAttribute('aria-valuetext',current || 'Not set');
      adjust.title=current || 'Drag to set '+name.toLowerCase()+' in pixels';
    });
  }
  function choice(parent,name,property,values) {
    const row=inspectorControl(parent,'div',null,'style-choice');
    row.dataset.cssProperty=property;
    const label=inspectorControl(row,'label',name);
    const select=inspectorControl(row,'select',null,'input');
    standard.add(property);
    select.id=prefix+property;
    label.htmlFor=select.id;
    select.append(new Option('Default',''));
    for (const key of values) select.append(new Option(key,key));
    select.onchange=()=>{
      write(rewriteDeclaration(read(),property,select.value));
    };
    // Keep authored values (including var() and custom fonts) visible and intact.
    const count=select.length;
    controls.push(style=>{
      const current=style.getPropertyValue(property);
      select.length=count;
      if (current && !values.includes(current)) select.append(new Option(current,current));
      select.value=current;
    });
    return select;
  }
  function details(label) {
    const section=inspectorControl(group,'details');
    inspectorControl(section,'summary',label);
    return section;
  }
  const text=!tag || /^(h[1-6]|p|blockquote|pre|li|figcaption|summary|td|th|caption|button|input|textarea|select)$/.test(tag);
  const inline=/^(a|strong|span|em|small|label|code|option)$/.test(tag);
  const media=/^(img|video|audio|iframe|svg|canvas|hr|br)$/.test(tag);
  const box=/^(button|input|select|textarea|fieldset)$/.test(tag);
  const list=/^(ul|ol|li)$/.test(tag);
  const align=parent=>choice(parent,'Text alignment','text-align',['left','center','right','justify','start','end']);
  const size=parent=>control(parent,'Font size','font-size',120);
  const weight=parent=>choice(parent,'Font weight','font-weight',['normal','bold','100','200','300','400','500','600','700','800','900']);
  const color=parent=>control(parent,'Text color','color');
  const radius=parent=>control(parent,'Corner radius','border-radius',120);
  const padding=parent=>control(parent,'Padding','padding',160);
  const decoration=parent=>choice(parent,'Text decoration','text-decoration-line',['none','underline','line-through','overline']);

  if (keyframe) {
    for (const property of ['translate','rotate','scale','opacity']) standard.add(property);
    color(group);
    control(group,'Background color','background-color');
    radius(group);
    control(group,'Width','width',1600);
    control(group,'Height','height',1000);
    return syncFields;
  }
  if (text) align(group);
  if (text || inline) {
    size(group);
    weight(group);
    color(group);
    if (tag==='a') decoration(group);
  }
  if (list) choice(group,'List markers','list-style-type',['disc','circle','square','decimal','lower-alpha','upper-alpha','lower-roman','upper-roman','none']);
  if (/^(img|video)$/.test(tag)) {
    choice(group,'Image fit','object-fit',['contain','cover','fill','none','scale-down']);
    choice(group,'Position in frame','object-position',['center','top','bottom','left','right']);
  }
  control(group,'Background color','background-color');
  if (box) padding(group);
  if (box || media) radius(group);
  control(group,'Height','height',1000);
  control(group,'Width','width',1600);
  if (!media && !inline && !text) {
    align(group);
    color(group);
  }
  if (!media) {
    const type=details('Typography');
    if (!text && !inline) { size(type); weight(type); }
    choice(type,'Font family','font-family',['system-ui','sans-serif','serif','monospace','cursive']);
    choice(type,'Font style','font-style',['normal','italic','oblique']);
    choice(type,'Line height','line-height',['normal','1','1.1','1.2','1.4','1.5','1.6','1.8','2']);
    choice(type,'Letter spacing','letter-spacing',['normal','-0.05em','-0.025em','0.025em','0.05em','0.1em']);
    choice(type,'Capitalization','text-transform',['none','uppercase','lowercase','capitalize']);
    if (tag!=='a') decoration(type);
  }
  const spacing=details('Spacing and size');
  if (!box) padding(spacing);
  control(spacing,'Margin','margin',160);
  control(spacing,'Maximum width','max-width',1600);
  control(spacing,'Minimum height','min-height',1000);
  const border=details('Border and corners');
  if (!box && !media) radius(border);
  choice(border,'Border style','border-style',['none','solid','dashed','dotted','double']);
  control(border,'Border width','border-width',24);
  control(border,'Border color','border-color');
  const layout=details('Layout');
  choice(layout,'Display','display',['block','inline','inline-block','flex','inline-flex','grid','inline-grid','none']);
  choice(layout,'Overflow','overflow',['visible','hidden','clip','scroll','auto']);
  // Keep the same field mounted when switching display while Gap has focus.
  if (group.grid) {
    const spacing=inspectorControl(group,'div',null,'grid-spacing');
    group.grid.panel.after(spacing);
    control(spacing,'Gap','gap',160);
    controls.push(style=>spacing.hidden=group.grid.panel.hidden && !style.display.includes('flex'));
  }
  if (!media && !inline && !box) {
    const flex=inspectorControl(layout,'div');
    choice(flex,'Flex direction','flex-direction',['row','column','row-reverse','column-reverse']);
    choice(flex,'Flex wrap','flex-wrap',['nowrap','wrap','wrap-reverse']);
    const grid=inspectorControl(layout,'div');
    choice(grid,'Grid columns','grid-template-columns',['1fr','1fr 1fr','1fr 1fr 1fr','1fr 1fr 1fr 1fr','1fr 2fr','2fr 1fr']);
    const flow=inspectorControl(layout,'div');
    choice(flow,'Justify content','justify-content',['start','center','end','space-between','space-around','space-evenly','stretch']);
    choice(flow,'Align items','align-items',['start','center','end','stretch','baseline']);
    if (!group.grid) control(flow,'Gap','gap',160);
    controls.push(style=>{
      flex.hidden=!style.display.includes('flex');
      grid.hidden=!style.display.includes('grid');
      flow.hidden=flex.hidden && grid.hidden;
    });
  }
  return syncFields;
}
