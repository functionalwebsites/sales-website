// Keep source offsets, including for grouped selectors like "from, 100%".
// Keyframes are never serialized through CSSOM, which drops comments and units.
function animationRanges(css) {
  const animations=[];
  declarationParser.parse(css).iterate({enter({node}) {
    if (node.name!=='KeyframesStatement') return;
    const name=node.getChild('KeyframeName'), list=node.getChild('KeyframeList');
    if (!name || !list || css[list.to-1]!=='}') return;
    const frames=[];
    let selectors=[];
    for (let item=list.firstChild;item;item=item.nextSibling) {
      if (item.name==='KeyframeSelector') selectors.push(item);
      if (item.name!=='Block') continue;
      if (css[item.to-1]!=='}') return;
      for (const part of selectors) {
        const label=css.slice(part.from,part.to);
        const at=/^from$/i.test(label) ? 0 : /^to$/i.test(label) ? 100 :
          /^(?:\d+\.?\d*|\.\d+)%$/.test(label) ? parseFloat(label) : NaN;
        if (!(at>=0 && at<=100)) return;
        frames.push({at,label,start:part.from,end:part.to,grouped:selectors.length>1,
          from:item.from+1,to:item.to-1});
      }
      selectors=[];
    }
    frames.sort((a,b)=>a.at-b.at);
    animations.push({name:css.slice(name.from,name.to),from:node.from,to:node.to,frames});
  }});
  return animations;
}

// This function also runs in the isolated HTML preview. Author CSS stays in a
// style element. Scrubbing and dragging never add attributes to the saved HTML.
function installMotionCanvas(doc,attribute,send) {
  const win=doc.defaultView;
  let target,style,drag,config;
  function close() {
    target?.removeAttribute('data-motion-editing');
    style?.remove();
    style=target=drag=null;
  }
  // Replay a copy. The page's own animations (including other uses of the
  // same name) keep their clocks, direction and play state.
  let replay;
  function playOnce({id,name,index,token,css,duration,direction,easing}) {
    replay?.cancel();
    const element=[...doc.querySelectorAll('['+attribute+']')].find(el=>el.getAttribute(attribute)===id);
    const finish=failed=>send({kind:'replayEnd',token,failed});
    if (!element) return finish(true);
    const running=element.getAnimations().find(a=>a.animationName===name && a.effect.target===element);
    let probe;
    try {
      let effect=running?.effect;
      if (!effect) {
        // Finished animations without fill, and rules disabled by reduced
        // motion, have no active effect. Ask the browser to resolve the
        // keyframes in a temporary shadow tree without restyling the page.
        const computed=win.getComputedStyle(element);
        const i=computed.animationName.split(/,\s*/).indexOf(name);
        if (i!==-1) {
          duration=computed.animationDuration;
          direction=computed.animationDirection;
          easing=computed.animationTimingFunction;
        }
        // CSS repeats shorter timing lists. Keep commas in easing functions.
        const pick=value=>{
          const list=value.split(/,\s*(?![^()]*\))/);
          return list[(i===-1 ? index : i)%list.length];
        };
        probe=doc.createElement('div');
        probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none';
        const shadow=probe.attachShadow({mode:'closed'});
        const rules=doc.createElement('style');
        rules.textContent=css;
        const sample=doc.createElement('div');
        Object.assign(sample.style,{animationName:name,animationDuration:pick(duration) || '1s',
          animationDirection:pick(direction),animationTimingFunction:pick(easing),animationPlayState:'paused',animationFillMode:'both'});
        shadow.append(rules,sample);
        doc.documentElement.appendChild(probe);
        effect=sample.getAnimations()[0]?.effect;
      }
      const frames=effect?.getKeyframes();
      if (!frames?.length) return finish(true);
      const timing=effect.getTiming();
      element.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      replay=element.animate(frames,{duration:Number(timing.duration)||1000,
        direction:timing.direction,easing:timing.easing,iterations:1});
      replay.onfinish=replay.oncancel=()=>finish(false);
    } catch {
      finish(true);
    } finally {
      probe?.remove();
    }
  }
  const suppress=e=>{ e.preventDefault(); e.stopImmediatePropagation(); };
  function position() {
    const translate=win.getComputedStyle(target).translate;
    if (!translate || translate==='none') return [0,0];
    const axes=translate.split(/\s+/);
    if (axes.length>2 || !axes.every(v=>/^-?[\d.]+px$/.test(v))) return;
    return [parseFloat(axes[0]),parseFloat(axes[1] || 0)];
  }
  const inside=e=>target && target.contains(e.target);
  win.addEventListener('pointerdown',e=>{
    if (!inside(e) || e.button!==0 || !e.isPrimary) return;
    suppress(e);
    win.focus();
    if (!config.editable) return;
    const pos=position();
    if (!pos) return send({kind:'units'});
    target.setPointerCapture(e.pointerId);
    // CSS translate on a shape is in its SVG parent's coordinate space.
    const matrix=target.parentElement?.getScreenCTM?.()?.inverse();
    drag={id:e.pointerId,left:e.clientX,top:e.clientY,pos,matrix};
  },true);
  function pointer(e) {
    if (e.pointerId!==drag?.id) return;
    suppress(e);
    const {left,top,pos}=drag;
    const delta=new win.DOMPoint(e.clientX-left,e.clientY-top,0,0);
    const offset=drag.matrix ? delta.matrixTransform(drag.matrix) : delta;
    const x=Math.round(pos[0]+offset.x),y=Math.round(pos[1]+offset.y);
    const kind=e.type==='pointermove' ? 'move' : e.type==='pointerup' ? 'end' : 'cancel';
    if (kind!=='move') drag=null;
    send({kind,x,y});
  }
  for (const type of ['pointermove','pointerup','pointercancel','lostpointercapture']) win.addEventListener(type,pointer,true);
  for (const type of ['click','dblclick','dragstart']) win.addEventListener(type,e=>{if (inside(e)) suppress(e);},true);
  win.addEventListener('keydown',e=>{
    if (!target || e.ctrlKey || e.metaKey || e.altKey || e.isComposing ||
        e.target.isContentEditable || (!inside(e) && e.target!==doc.body)) return;
    if (e.key==='Escape') {
      suppress(e);
      const kind=drag?'cancel':'done';
      drag=null;
      return send({kind});
    }
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if (!delta || !config.editable) return;
    suppress(e);
    const pos=position();
    if (!pos) return send({kind:'units'});
    const step=e.shiftKey?10:1;
    send({kind:'nudge',x:pos[0]+step*delta[0],y:pos[1]+step*delta[1]});
  },true);
  return next=>{
    if (next.replay) return playOnce(next);
    if (next.stopReplay) return replay?.cancel();
    if (next.id==null) return close();
    if (target?.getAttribute(attribute)!==next.id) {
      close();
      target=[...doc.querySelectorAll('['+attribute+']')].find(el=>el.getAttribute(attribute)===next.id);
      if (!target) return;
      target.setAttribute('data-motion-editing','');
      style=doc.createElement('style');
      doc.head.append(style);
    }
    // Force exactly one forward pass while editing, even for loops, delays
    // and reduced motion. Play is explicit and never starts on selection.
    if (config?.css!==next.css || config?.easing!==next.easing || config?.name!==next.name || !style.sheet?.cssRules.length) {
      style.textContent=next.css+'\n[data-motion-editing] {'+
        'animation: '+next.name+' 1s '+next.easing+' 1 normal both paused !important;'+
        'transition:none!important;touch-action:none!important;user-select:none!important;'+
        'cursor:move!important;outline:2px solid currentColor!important;outline-offset:2px!important;}';
    }
    config=next;
    // A CSS animation may already have been running before the inspector
    // opened. Seek absolutely so none of its elapsed time offsets the frame.
    const animation=target.getAnimations().find(item=>item.animationName===next.name);
    if (animation) animation.currentTime=next.at*10;
    if (next.sample && !drag) {
      const pos=position();
      if (pos) send({kind:'sample',at:next.at,x:pos[0],y:pos[1]});
    }
    if (next.scroll) target.scrollIntoView({block:'nearest',inline:'nearest'});
  };
}

const animationEditor=(()=>{
  const bar=document.getElementById('motion-tools');
  const byId=id=>document.getElementById('motion-'+id);
  const play=byId('play'), time=byId('time'), frames=byId('frames'), add=byId('add');
  const plain=visualSource.querySelector('iframe'), fw=document.getElementById('canvas-iframe');
  const controllers=new WeakMap();
  let session,ui,tick,dragCSS;
  function bind(doc) {
    controllers.set(doc,installMotionCanvas(doc,'data-visual-layer',edit=>{
      if (doc===fw.contentDocument) receive(edit);
    }));
  }
  function send(motionTools,owner=session) {
    if (owner.block) controllers.get(fw.contentDocument)?.(motionTools);
    else plain.contentWindow?.postMessage({motionTools},'*');
  }
  let preview;
  function stopPreview() {
    if (!preview) return;
    const {button,label}=preview;
    send({stopReplay:true},preview);
    preview=null;
    button.classList.remove('playing');
    button.setAttribute('aria-label',button.title=label);
  }
  function previewOnce(button,name) {
    const same=preview?.button===button;
    stopPreview();
    const entry=currentLayer();
    if (same || !entry || session || STATE.currentMode!=='visual') return;
    const list=sheets(entry);
    const binding=bindings(entry,list).findLast(item=>item.name===name);
    if (!binding) return renderProps();
    const {style,index}=binding;
    let css='';
    for (const sheet of list) {
      const source=sheet.read();
      const rule=animationRanges(source).findLast(rule=>rule.name===name);
      if (rule) css=source.slice(rule.from,rule.to);
    }
    const token=uid();
    const block=!!entry.block;
    preview={block,button,token,label:button.title,request:{replay:true,token,name,css,
      id:block ? entry.id : String(entry.node.index),index,duration:style.animationDuration,
      direction:style.animationDirection,easing:style.animationTimingFunction}};
    button.classList.add('playing');
    button.setAttribute('aria-label',button.title='Stop preview · '+name);
    if (isMobile()) switchMobileTab('canvas');
    if (!(block?fw:plain).pendingLayerPatches) sync();
  }
  function sync(scroll=false) {
    if (preview?.request) {
      send(preview.request,preview);
      preview.request=null;
    }
    if (!session) return;
    const {animation,at,css,style}=session;
    if (!animation) return send({});
    send({id:session.target,scroll,at,name:animation.name,editable:!!selected() && !tick,
      sample:!tick && !!selected() && !authoredDeclarations(contents()).has('translate'),
      css:css.slice(animation.from,animation.to),easing:style?.animationTimingFunction || 'ease'});
  }
  function sheets(entry) {
    const list=[];
    ruleSources(entry,sheet=>list.push(sheet));
    return list;
  }
  function bindings(entry,list) {
    const found=[];
    function scan(text,sheet,rule) {
      if (!/animation/i.test(text)) return;
      const style=document.createElement('div').style;
      style.cssText=text;
      for (const [index,name] of style.animationName.split(',').map(s=>s.trim()).entries()) {
        if (!name || name==='none') continue;
        found.push({name,index,style,sheet,rule});
      }
    }
    for (const sheet of list) {
      const css=sheet.read();
      for (const rule of sheet.matched) scan(css.slice(rule.from,rule.to),sheet,rule);
    }
    scan(entry.node.attrs.style || '');
    return found;
  }
  function offer(row,entry,list=sheets(entry)) {
    if (preview && row.contains(preview.button)) stopPreview();
    row.replaceChildren();
    const attached=bindings(entry,list);
    const options=new Map();
    if (attached.length) for (const sheet of list) {
      for (const {name} of animationRanges(sheet.read())) {
        if (attached.some(b=>b.name===name)) options.set(name,sheet.name);
      }
    }
    function button(parent,title,fn) {
      const button=inspectorControl(parent,'button',title);
      button.type='button';
      button.onclick=fn;
      return button;
    }
    if (!attached.length) return button(row,'Add CSS animation',create);
    for (const name of new Set(attached.map(b=>b.name))) {
      const line=inspectorControl(row,'div',null,'motion-action');
      const sheet=options.get(name);
      if (sheet) button(line,'Edit animation · '+name,()=>open(sheet,name));
      else inspectorControl(line,'span',name+' · Edit in Code');
      const quick=button(line,'',()=>previewOnce(quick,name));
      quick.className='motion-quick';
      quick.setAttribute('aria-label',quick.title='Play once · '+name);
      quick.innerHTML='<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">'+
        '<path d="M3 1h2v2h3v2h3v2h3v2h-3v2H8v2H5v2H3z"/><path d="M2 2h12v12H2z"/></svg>';
    }
  }
  function create() {
    const entry=currentLayer();
    const {node,block,source}=entry;
    const list=sheets(entry);
    if (bindings(entry,list).length) return renderProps();
    const global=sourcePath(_projectData,'css/pages.css');
    if (block && !list.some(s=>s.name===global)) return toast('Restore the site stylesheet in Files first.','info');
    const base='move-'+node.tag.toLowerCase().replace(/[^a-z0-9-]/g,'');
    let name=base;
    const existing=[...list.map(s=>s.read()),...layerNodes.map(e=>e.node.attrs.class || '')].join('\n');
    for (let i=2;existing.includes(name);i++) name=base+'-'+i;
    const inline=['a','span','strong','em','label','code','time','small'].includes(node.tag);
    const css='@keyframes '+name+' {\n  from { translate: 0px 16px; }\n  to { translate: 0px 0px; }\n}\n\n'+
      '@media (prefers-reduced-motion: no-preference) {\n  .'+name+' {\n'+
      (inline?'    display: inline-block;\n':'')+
      '    animation-name: '+name+';\n    animation-duration: 1s;\n    animation-fill-mode: both;\n  }\n}\n';
    const change=attributeChange(source,node,'class',((node.attrs.class || '')+' '+name).trim());
    const html=patchSource(source,[change]);
    let sheetName;
    if (!block) {
      const {tree,nodes}=htmlTree(html,true);
      const head=tree.childNodes.find(n=>n.tagName==='html')?.childNodes.find(n=>n.tagName==='head');
      const at=head?.sourceCodeLocation?.endTag?.startOffset ?? nodes[0]?.loc.startOffset;
      if (at==null) return;
      pushUndo();
      layerPage().codeHTML=html.slice(0,at)+'<style>\n'+css+'</style>\n'+html.slice(at);
    } else {
      const native=rawElementHTML(block)===null;
      const merged=native && compatibleEdit([block],source,html,([item])=>blockSource(item));
      if (native && !merged) return toast('Choose an HTML element in Layers to animate it.','info');
      pushUndo();
      if (merged) block.props=merged[0].props;
      else if (block.props.sectionCode?.html) block.props.sectionCode.html=html;
      else block.props.code=html;
      _projectData.globalCSS=(_projectData.globalCSS || '')+'\n'+css;
      sheetName=global;
    }
    renderHTMLLayers();
    sheetName ??= sheets(currentLayer()).find(s=>s.read().includes('@keyframes '+name+' {'))?.name;
    renderCanvas();
    open(sheetName,name);
  }
  function open(sheetName,name) {
    const entry=currentLayer();
    svgDrawing.stop();
    session={id:entry.id,page:layerPage().id,block:!!entry.block,sheetName,name,at:0,
      target:entry.block ? entry.id : String(entry.node.index)};
    if (!liveSource.enabled) setWorkspacePanels(workspace.dataset.browser,'both',{editorTab:'both'});
    else renderProps();
    if (!session) return;
    document.getElementById('props-panel').scrollTop=0;
    if (isMobile()) switchMobileTab('canvas');
    sync(true);
    play.focus({preventScroll:true});
  }
  function pause() {
    cancelAnimationFrame(tick);
    tick=null;
    play.textContent='Play once';
  }
  function stop(reloading=false) {
    stopPreview();
    if (!session) return;
    pause();
    cancelDraft();
    send({});
    bar.hidden=true;
    const dirty=session.deferred;
    session=ui=null;
    if (dirty && !reloading && STATE.currentMode==='visual') renderCanvas();
  }
  function done() {
    stop();
    renderProps();
    document.querySelector('.motion-open button')?.focus({preventScroll:true});
  }
  // Undo can restore the class. Leave the stylesheet intact in case the
  // selector or the same keyframes are used on other elements or pages.
  function detach() {
    const entry=currentLayer();
    const keep=entry.node.attrs.class.split(/\s+/).filter(token=>token!==session.name).join(' ');
    const change=attributeChange(entry.source,entry.node,'class',keep || null);
    if (!keep && entry.source[change.from-1]===' ') change.from--;
    stop();
    commitLayer(entry,patchSource(entry.source,[change]));
    document.querySelector('.motion-open button')?.focus({preventScroll:true});
  }
  function reconcile() {
    stopPreview();
    if (!session) return;
    const entry=currentLayer();
    if (STATE.currentMode!=='visual' || entry?.id!==session.id || layerPage().id!==session.page ||
        builderSelection.layerGroup) return stop();
    pause();
    cancelDraft();
    const list=sheets(entry);
    const sheet=list.find(s=>s.name===session.sheetName);
    if (!sheet) return stop();
    const undo=session.sheet && session.css!==sheet.read();
    session.sheet=sheet;
    session.css=sheet.read();
    readAnimation(list);
    if (undo && !session.animation) stop();
  }
  function readAnimation(list) {
    const s=session;
    const animations=animationRanges(s.css);
    const attached=bindings(currentLayer(),list);
    let animation=animations.findLast(a=>a.name===s.name);
    // Follow a rename only if the element actually uses the new name.
    if (!animation && animations.length===1 && attached.some(b=>b.name===animations[0].name)) animation=animations[0];
    s.animation=animation;
    if (!animation) { s.rule=s.style=null; return; }
    s.name=animation.name;
    const binding=attached.findLast(b=>b.name===s.name);
    s.style=binding?.style;
    s.rule=binding?.sheet?.name===s.sheetName && !s.style.animationName.includes(',') ? binding.rule : null;
  }
  function selected() { return session?.animation?.frames.find(f=>f.at===session.at); }
  const contents=()=>selected() ? session.css.slice(selected().from,selected().to) : '';
  const range=()=>selected() && {from:selected().start,to:selected().end};

  // Commit directly to the stylesheet. Keep the canvas document alive while
  // dragging or using sliders. Apply the full stylesheet again when leaving.
  function write(css,mode='code') {
    if (!session || session.css===css) return;
    pause();
    if (mode==='step') { _undoPending=false; pushUndo(); }
    else pushUndoDebounced();
    const previous=session.animation, original=session.css;
    session.sheet.set(css,true);
    session.css=session.sheet.read();
    if (!session.block) buildLayers();
    readAnimation(sheets(currentLayer()));
    const next=session.animation;
    session.deferred=mode!=='code' || !!(previous && next && previous.name===next.name &&
      original.slice(0,previous.from)===session.css.slice(0,next.from) &&
      original.slice(previous.to)===session.css.slice(next.to));
    if (!session.deferred) renderCanvas();
    refresh();
  }
  function setFrame(css,mode) {
    const f=selected();
    if (!f) return;
    // Expand a short frame only when adding another line. Leave hand-written
    // multiline blocks, their indentation and comments alone.
    if (!contents().includes('\n')) {
      const indent=session.css.slice(0,f.start).match(/[ \t]*$/)[0];
      css=css.includes('\n') ? '\n'+css.trim().split('\n').map(line=>indent+'  '+line.trim()).join('\n')+'\n'+indent :
        ' '+css.trim()+(css.trim()?' ':'');
    }
    write(patchSource(session.css,[{...f,value:css}]),mode || 'field');
  }
  function editProperty(key,value) { setFrame(rewriteDeclaration(contents(),key,value)); }
  function follow(at) {
    const f=session?.animation?.frames.find(f=>at>=f.start && at<=f.to+1);
    if (f && f.at!==session.at) seek(f.at,false);
  }
  function seek(at,highlight=true) {
    pause();
    session.at=at;
    refresh();
    if (highlight) liveSource.followFrame();
  }
  function cancelDraft() {
    if (dragCSS==null) return;
    dragCSS=null;
    liveSource.previewMotion(null);
  }
  function receive(edit) {
    if (edit.kind==='replayEnd' && preview?.token===edit.token) {
      stopPreview();
      if (edit.failed) toast('Couldn’t play this animation. Check its keyframes in Code.','info');
      return;
    }
    if (!session || STATE.currentMode!=='visual' || session.id!==activeLayer) return;
    if (edit.kind==='done') return done();
    if (edit.kind==='sample' && session.at===edit.at && Number.isFinite(edit.x) && Number.isFinite(edit.y)) {
      ui?.sample(edit.x,edit.y);
      return;
    }
    if (!selected() || tick) return;
    if (edit.kind==='units') return toast('Use pixel values for translate to drag this frame.','info');
    if (edit.kind==='cancel') { cancelDraft(); return refresh(); }
    if (!['move','end','nudge'].includes(edit.kind) || !Number.isFinite(edit.x) || !Number.isFinite(edit.y)) return;
    const value=edit.x+'px '+edit.y+'px';
    const css=rewriteDeclaration(contents(),'translate',value);
    if (edit.kind==='move') {
      const f=selected();
      dragCSS=patchSource(session.css,[{...f,value:css}]);
      liveSource.previewMotion(dragCSS);
      ui.updatePosition(value);
      const example=animationRanges(dragCSS).findLast(a=>a.name===session.name);
      if (example) send({id:session.target,name:session.name,at:session.at,editable:true,
        css:dragCSS.slice(example.from,example.to),easing:session.style?.animationTimingFunction || 'ease'});
    } else {
      const moved=dragCSS!=null;
      cancelDraft();
      if (moved || edit.kind==='nudge') setFrame(css,edit.kind==='end'?'step':'field');
    }
  }
  function addFrame(at) {
    if (!session?.animation || !Number.isFinite(at) || at<0 || at>100) return;
    const all=session.animation.frames;
    if (all.some(f=>f.at===at)) return seek(at);
    const label=at===0?'from':at===100?'to':at+'%';
    const next=all.find(f=>f.at>at);
    const pos=next && !next.grouped ? next.start : session.animation.to-1;
    const css=session.css;
    const line=css.slice(0,pos).match(/(?:^|\n)([ \t]*)$/);
    const indent=line?.[1] || '';
    const block=(next && !next.grouped?'':'  ')+label+' { }\n'+indent;
    session.at=at;
    write(css.slice(0,pos)+block+css.slice(pos),'step');
    queueMicrotask(()=>liveSource.followFrame());
  }
  function removeFrame() {
    const f=selected(), all=session.animation.frames;
    if (!f || f.grouped || all.length<2) return;
    session.at=(all[all.indexOf(f)-1] || all[1]).at;
    const before=session.css.slice(0,f.start).replace(/\n[ \t]*$/,'');
    write(before+session.css.slice(f.to+1),'step');
    ui.picker.focus();
  }
  function moveFrame(at) {
    const f=selected();
    if (!f || at===f.at || f.grouped) return;
    if (session.animation.frames.some(item=>item.at===at)) {
      ui.at.setCustomValidity('There is already a keyframe here.');
      ui.at.reportValidity();
      return;
    }
    session.at=at;
    const value=at===0?'from':at===100?'to':at+'%';
    write(patchSource(session.css,[{from:f.start,to:f.end,value}]),'step');
    queueMicrotask(()=>liveSource.followFrame());
  }
  function animationSetting(property,value) {
    const rule=session.rule;
    if (!rule) return;
    const css=session.css.slice(rule.from,rule.to);
    const next=rewriteDeclaration(css,property,value);
    write(patchSource(session.css,[{...rule,value:next}]),'field');
  }
  function timeline() {
    const {animation,at}=session;
    time.value=at;
    byId('position').textContent=at+'%';
    time.setAttribute('aria-valuetext',at+'%');
    const frame=selected();
    play.disabled=time.disabled=!animation;
    if (!tick && animation) {
      const stops=animation.frames.map(f=>f.at);
      const after=stops.find(n=>n>at) ?? 100;
      const before=stops.findLast(n=>n<at) ?? 0;
      const midway=at===100 ? (before+at)/2 : (at+after)/2;
      add.value=frame ? Math.round(midway*1000)/1000 : at;
      add.textContent='Add '+add.value+'%';
    }
    add.disabled=!animation || !!tick || animation.frames.some(f=>f.at===Number(add.value));
    for (const button of frames.children) button.setAttribute('aria-pressed',String(+button.value===at));
    const message=!animation ? 'Finish the @keyframes rule in Code to resume.' :
      tick ? 'Previewing one pass.' : frame ? 'Drag the element or use arrow keys. Shift moves 10px.' :
      'Between keyframes. Add one here to change the path.';
    if (byId('tip').textContent!==message) byId('tip').textContent=message;
  }
  function refresh() {
    const {animation,style,rule,at}=session;
    const items=animation?.frames || [];
    const key=JSON.stringify(items.map(f=>f.label));
    if (frames.dataset.key!==key || ui.picker.dataset.key!==key) {
      frames.dataset.key=ui.picker.dataset.key=key;
      frames.replaceChildren();
      ui.picker.replaceChildren(new Option('Between frames',''));
      ui.picker.firstChild.disabled=true;
      for (const f of items) {
        const button=inspectorControl(frames,'button',f.label);
        button.type='button';
        button.value=f.at;
        button.onclick=()=>seek(f.at);
        ui.picker.append(new Option(f.label,String(f.at)));
      }
    }
    timeline();
    const f=selected();
    ui.title.textContent='@keyframes '+session.name;
    ui.picker.value=f ? String(at) : '';
    ui.remove.disabled=!f || items.length<2 || f.grouped;
    ui.move.disabled=!f || f.grouped;
    ui.at.setCustomValidity('');
    if (!f) ui.at.value=at;
    ui.fields.hidden=!f;
    ui.options.hidden=!rule;
    ui.detach.hidden=!rule || !session.name.startsWith('move-') || rule.selector!=='.'+session.name ||
      !currentLayer().node.attrs.class?.split(/\s+/).includes(session.name);
    ui.detach.textContent='Remove .'+session.name+' from this element';
    if (rule) {
      const duration=style.animationDuration;
      if (document.activeElement!==ui.duration) ui.duration.value=duration || '0s';
      const easing=style.animationTimingFunction || 'ease';
      ui.ease.length=5;
      if (![...ui.ease.options].some(o=>o.value===easing)) ui.ease.append(new Option(easing,easing));
      ui.ease.value=easing;
    }
    const hint=!animation ? 'Check the animation name and closing braces in Code.' :
      !style ? 'No matching animation name on this element. The preview is isolated.' :
      f?.grouped ? 'These percentages share a block. Changing it updates them together.' :
      !f ? 'Choose a keyframe or add one at the current position.' :
      'Each keyframe sets a style. The browser fills in the steps between them.';
    if (ui.hint.textContent!==hint) ui.hint.textContent=hint;
    ui.add.disabled=!animation;
    if (f) {
      const values=authoredDeclarations(contents());
      ui.updatePosition(values.get('translate')?.value || '');
      for (const update of ui.updates) update(values);
      ui.syncStyles();
    }
    sync();
  }
  function mount(form,entry) {
    if (!session || session.id!==entry.id) return false;
    bar.hidden=false;
    ui={updates:[]};
    const el=inspectorControl;
    const heading=el(form,'div',null,'motion-line');
    ui.title=el(heading,'strong');
    el(heading,'button','Done editing').onclick=done;
    const row=el(form,'div',null,'motion-fields');
    ui.picker=fileField(row,'Keyframe','select');
    ui.picker.onchange=()=>seek(+ui.picker.value);
    ui.remove=el(row,'button','Remove frame');
    ui.remove.onclick=removeFrame;
    const create=el(form,'div',null,'motion-fields');
    const at=ui.at=fileField(create,'Position (%)','number',50);
    at.min=0; at.max=100; at.step='any'; at.required=true;
    at.oninput=()=>at.setCustomValidity('');
    const actions=el(create,'div',null,'motion-line');
    ui.add=el(actions,'button','Add frame');
    create.classList.add('motion-at');
    ui.move=el(actions,'button','Move here');
    ui.move.title='Move the selected keyframe to this percentage';
    ui.move.onclick=()=>{ if (at.reportValidity()) moveFrame(at.valueAsNumber); };
    ui.add.onclick=()=>{ if (at.reportValidity()) addFrame(at.valueAsNumber); };
    ui.hint=el(form,'p');
    ui.hint.setAttribute('role','status');
    const fields=ui.fields=el(form,'div',null,'motion-controls');
    const axes=el(fields,'div',null,'motion-fields');
    axes.dataset.cssProperty='translate';
    const x=fileField(axes,'Move X (px)','number'), y=fileField(axes,'Move Y (px)','number');
    // A newly added frame inherits its position between neighboring stops.
    // Show that value as a hint and retain it when setting just one axis.
    ui.sample=(left,top)=>{
      if (x.value || y.value) return;
      x.placeholder=String(Math.round(left*100)/100);
      y.placeholder=String(Math.round(top*100)/100);
    };
    const literal=fileField(fields,'Translate','text');
    for (const axis of [x,y]) {
      axis.step='any'; axis.placeholder='0';
      axis.oninput=()=>{
        if (!x.validity.valid || !y.validity.valid) return;
        editProperty('translate',x.value || y.value ? (x.value || x.placeholder)+'px '+(y.value || y.placeholder)+'px' : '');
      };
    }
    literal.oninput=()=>{
      const value=literal.value.trim();
      const valid=!value || CSS.supports('translate',value);
      literal.setAttribute('aria-invalid',!valid);
      if (valid) editProperty('translate',value);
    };
    ui.updatePosition=value=>{
      const parts=value && value!=='none' ? value.split(/\s+/) : [];
      const px=parts.length<=2 && parts.every(v=>/^(?:0|-?[\d.]+px)$/.test(v));
      x.placeholder=y.placeholder='0';
      axes.hidden=!px;
      literal.parentElement.hidden=px && document.activeElement!==literal;
      if (document.activeElement!==literal) literal.value=value;
      if (document.activeElement!==x) x.value=parts[0]?parseFloat(parts[0]):'';
      if (document.activeElement!==y) y.value=parts[1]?parseFloat(parts[1]):'';
    };
    const styles=el(fields,'div',null,'css-inspector');
    function adjust(label,key,min,max,step,unit,initial) {
      const row=el(styles,'div',null,'style-row');
      row.dataset.cssProperty=key;
      const name=el(row,'label',label);
      const field=el(row,'input',null,'input');
      name.htmlFor=field.id='motion-'+key;
      field.placeholder=initial+unit;
      const slider=el(row,'input');
      slider.type='range';
      slider.setAttribute('aria-label',label+' slider');
      slider.step=step;
      slider.oninput=()=>editProperty(key,slider.value+unit);
      field.oninput=()=>{
        const raw=field.value.trim();
        const value=unit && /^-?[\d.]+$/.test(raw) ? raw+unit : raw;
        const valid=!value || CSS.supports(key,value);
        field.setAttribute('aria-invalid',!valid);
        if (valid) editProperty(key,value);
      };
      field.onblur=()=>{ if (session) refresh(); };
      ui.updates.push(values=>{
        const v=values.get(key)?.value || '';
        if (document.activeElement!==field) {
          field.value=v;
          field.removeAttribute('aria-invalid');
        }
        const numeric=v && unit && v.endsWith(unit) ? v.slice(0,-unit.length) : v;
        const n=!v || v==='none' ? initial : Number(numeric);
        slider.disabled=!Number.isFinite(n);
        if (!slider.disabled) {
          slider.min=Math.min(n,min);
          slider.max=Math.max(n,max);
          slider.value=n;
        }
        slider.setAttribute('aria-valuetext',v || 'Not set');
      });
    }
    adjust('Opacity','opacity',0,1,.01,'',1);
    adjust('Rotate','rotate',-180,180,1,'deg',0);
    adjust('Scale','scale',0,3,.01,'',1);
    const more=el(styles,'details');
    el(more,'summary','Color, size and more');
    ui.syncStyles=styleControls(more,entry.node.tag,contents,setFrame,undefined,true);
    const options=ui.options=el(form,'div',null,'motion-fields');
    ui.duration=fileField(options,'Duration');
    ui.duration.oninput=()=>{
      const raw=ui.duration.value.trim();
      const value=/^[\d.]+$/.test(raw) ? raw+'s' : raw;
      const valid=CSS.supports('animation-duration',value) && !value.includes(',');
      ui.duration.setAttribute('aria-invalid',!valid);
      if (valid) animationSetting('animation-duration',value);
    };
    ui.ease=fileField(options,'Easing','select');
    for (const value of ['ease','linear','ease-in','ease-out','ease-in-out']) ui.ease.append(new Option(value,value));
    ui.ease.onchange=()=>animationSetting('animation-timing-function',ui.ease.value);
    el(form,'p','Changes apply to every element using these keyframes. Play once shows one forward pass.');
    ui.detach=el(form,'button');
    ui.detach.onclick=detach;
    refresh();
    return true;
  }
  time.oninput=()=>seek(+time.value);
  add.onclick=()=>addFrame(Number(add.value));
  byId('done').onclick=done;
  play.onclick=()=>{
    if (tick) return seek(session.at);
    ui.fields.hidden=true;
    ui.remove.disabled=ui.move.disabled=true;
    const duration=session.style?.animationDuration || '1s';
    const ms=parseFloat(duration)*(duration.endsWith('ms')?1:1000) || 1000;
    const start=performance.now();
    play.textContent='Pause';
    function step(now) {
      if (!session) return;
      const at=Math.max(0,Math.round((now-start)*1000/ms)/10);
      if (at>=100) return seek(100);
      session.at=at;
      timeline();
      sync();
      tick=requestAnimationFrame(step);
    }
    tick=requestAnimationFrame(step);
  };
  return {offer,mount,bind,sync,receive,reconcile,stop,stopPreview,range,write,follow,
    get active(){return !!session;},
    get source(){return session && {key:'animation:'+session.sheetName,label:session.sheetName,value:session.css};}};
})();
