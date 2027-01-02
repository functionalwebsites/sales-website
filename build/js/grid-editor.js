// Only offer direct manipulation when we can put the author's units back.
// Keep functions, named lines and variable-driven grids editable as CSS.
function gridTracks(value) {
  if (!value || value==='none') return [];
  const repeat=/^repeat\(\s*(\d+)\s*,\s*([^()]+)\)$/i.exec(value);
  const count=repeat ? Number(repeat[1]) : 1;
  const parts=(repeat ? repeat[2] : value).trim().split(/\s+/);
  if (!count || count*parts.length>64 || !parts.every(s=>/^(?:\d+|\d*\.\d+)(fr|px)$/i.test(s))) return null;
  return Array(count).fill(parts).flat();
}

function resizeGridPair(tracks,index,a,b,delta,snap) {
  const left=tracks[index], right=tracks[index+1];
  const flexible=s=>/fr$/i.test(s);
  const total=a+b, min=Math.min(24,a,b);
  let first=a+delta;
  if (snap) first=Math.abs(first-total/2)<10 ? total/2 : Math.round(first/10)*10;
  first=Math.max(min,Math.min(first,total-min));
  const next=tracks.slice();
  const round=n=>Number(n.toFixed(3));
  if (flexible(left) && flexible(right)) {
    const shares=parseFloat(left)+parseFloat(right);
    if (!shares) return;
    const portion=round(shares*first/total);
    next[index]=portion+'fr';
    next[index+1]=round(shares-portion)+'fr';
  } else {
    // With a fixed track next to a flexible one only change the fixed size.
    if (!flexible(left)) next[index]=round(first)+'px';
    if (!flexible(right)) next[index+1]=round(total-first)+'px';
  }
  return next.join(' ');
}

// Serialized into the script-isolated Plain HTML preview and also used by FW.
// Put handles outside the page body so they never take up a grid cell.
function installGridCanvas(doc,attribute,send) {
  const win=doc.defaultView;
  let config,target,host,shadow,drag,frame;
  const handles=new Map();
  const observer=new win.ResizeObserver(schedule);
  function schedule() {
    if (target && !frame) frame=win.requestAnimationFrame(draw);
  }
  win.addEventListener('resize',schedule);
  win.addEventListener('scroll',schedule,true);
  function reset() {
    if (drag) finish(false);
    observer.disconnect();
    host?.remove();
    handles.clear();
    target=shadow=host=null;
  }
  function mount() {
    host=doc.createElement('div');
    host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483646!important;overflow:hidden!important';
    shadow=host.attachShadow({mode:'open'});
    const css=doc.createElement('style');
    css.textContent=`
      .line {position:absolute; background:#003cff; outline:1px solid white; pointer-events:none}
      .columns {width:2px; transform:translateX(-50%)}
      .rows {height:2px; transform:translateY(-50%)}
      .handle {position:absolute; display:grid; place-items:center; width:36px; height:36px;
        transform:translate(-50%,-50%); touch-action:none; user-select:none; pointer-events:auto}
      .columns .handle {left:50%; top:28%; cursor:col-resize}
      .rows .handle {top:50%; left:28%; cursor:row-resize}
      .handle::before {content:""; background:#003cff; outline:2px solid white; width:10px; height:26px}
      .rows .handle::before {width:26px; height:10px}
      .handle:is(:hover,:active,:focus-visible)::before {background:black}
      .handle:focus-visible {outline:3px solid black; box-shadow:0 0 0 5px white}
      @media(forced-colors:active) { .handle::before, .line {background:Highlight; forced-color-adjust:none} }
    `;
    shadow.append(css);
    doc.documentElement.append(host);
    observer.observe(target);
    observer.observe(doc.documentElement);
  }
  function report(state,kind,delta,snap) {
    const {axis,index,a,b,sign}=state;
    send({revision:config.revision,kind,axis,index,a,b,delta:delta*sign,snap});
  }
  function finish(save) {
    if (!drag) return;
    const state=drag;
    drag=null;
    if (state.original==null) target.removeAttribute('style');
    else target.setAttribute('style',state.original);
    if (state.grip.hasPointerCapture(state.pointer)) state.grip.releasePointerCapture(state.pointer);
    report(state,save && state.delta ? 'commit' : 'cancel',state.delta,state.snap);
    schedule();
  }
  // Properties can change track sizes without changing the outer box. Flush
  // a queued measurement before using it for a new gesture or key repeat.
  function measure() {
    if (!frame) return;
    win.cancelAnimationFrame(frame);
    draw();
  }
  function create(axis,index) {
    const column=axis==='columns', coord=column?'clientX':'clientY';
    const line=doc.createElement('div');
    line.className='line '+axis;
    const grip=doc.createElement('div');
    grip.className='handle';
    grip.tabIndex=0;
    grip.setAttribute('role','separator');
    grip.setAttribute('aria-orientation',column?'vertical':'horizontal');
    grip.setAttribute('aria-label','Resize '+axis+' '+(index+1)+' and '+(index+2));
    grip.title='Drag or use arrow keys. Hold Shift to snap.';
    line.append(grip);
    shadow.append(line);
    grip.onpointerdown=e=>{
      if (e.button!==0 || drag) return;
      e.preventDefault();
      measure();
      if (!grip.isConnected) return;
      grip.focus({preventScroll:true});
      grip.setPointerCapture(e.pointerId);
      drag={...grip.position,grip,start:e[coord],delta:0,pointer:e.pointerId,original:target.getAttribute('style')};
    };
    grip.onpointermove=e=>{
      if (drag?.pointer!==e.pointerId) return;
      drag.delta=e[coord]-drag.start;
      drag.snap=e.shiftKey;
      report(drag,'move',drag.delta,e.shiftKey);
    };
    grip.onpointerup=e=>{ if (drag?.pointer===e.pointerId) finish(true); };
    grip.onlostpointercapture=grip.onpointercancel=e=>{ if (drag?.pointer===e.pointerId) finish(false); };
    grip.onkeydown=e=>{
      if (e.key==='Escape' && drag) {
        e.preventDefault();
        return finish(false);
      }
      if (drag || e.altKey || e.ctrlKey || e.metaKey) return;
      const step=(column ? {ArrowLeft:-1,ArrowRight:1} : {ArrowUp:-1,ArrowDown:1})[e.key];
      if (!step) return;
      e.preventDefault();
      measure();
      if (grip.isConnected) report(grip.position,'nudge',step*(e.shiftKey ? 10 : 1),false);
    };
    return grip;
  }
  // Stop the page-selection click listener at the window capture phase.
  win.addEventListener('click',e=>{
    if (host && e.target===host) e.stopImmediatePropagation();
  },true);
  win.addEventListener('blur',()=>finish(false));
  function draw() {
    frame=null;
    if (!target?.isConnected) return;
    const style=win.getComputedStyle(target), rect=target.getBoundingClientRect();
    const used=new Set();
    const px=prop=>parseFloat(style[prop]) || 0;
    const x=rect.left+target.clientLeft+px('paddingLeft')-target.scrollLeft;
    const y=rect.top+target.clientTop+px('paddingTop')-target.scrollTop;
    const w=target.clientWidth-px('paddingLeft')-px('paddingRight');
    const h=target.clientHeight-px('paddingTop')-px('paddingBottom');
    function lines(axis) {
      const count=config[axis];
      if (count<2) return;
      const column=axis==='columns', rtl=column && style.direction==='rtl';
      const tracks=style.getPropertyValue('grid-template-'+axis).split(/\s+/);
      if (tracks.length<count || !tracks.every(t=>t.endsWith('px'))) return;
      const sizes=tracks.map(parseFloat);
      const extent=column?w:h, align=style[column?'justifyContent':'alignContent'];
      const gapValue=style[column?'columnGap':'rowGap'];
      let gap=(parseFloat(gapValue)||0)*(gapValue.endsWith('%')?extent/100:1);
      const extra=extent-sizes.reduce((sum,n)=>sum+n,0)-gap*(sizes.length-1);
      let offset=0;
      if (align==='space-between') gap+=Math.max(0,extra)/(sizes.length-1);
      if (align==='space-evenly') gap+=(offset=Math.max(0,extra)/(sizes.length+1));
      if (align==='space-around') { offset=Math.max(0,extra)/(2*sizes.length); gap+=2*offset; }
      if (align==='center') offset=extra/2;
      if (['end','flex-end',rtl?'left':'right'].includes(align)) offset=extra;
      for (let i=0;i<count-1;i++) {
        const a=sizes[i],b=sizes[i+1];
        offset+=a+gap;
        const at=rtl ? extent-offset+gap/2 : offset-gap/2;
        if (a+b<=0 || at<0 || at>extent) continue;
        const id=axis+i;
        used.add(id);
        const grip=handles.get(id) || create(axis,i);
        handles.set(id,grip);
        grip.position={axis,index:i,a,b,sign:rtl?-1:1};
        const line=grip.parentElement;
        Object.assign(line.style,{left:(column?x+at:x)+'px',top:(column?y:y+at)+'px',
          [column?'height':'width']:(column?h:w)+'px'});
        grip.setAttribute('aria-valuenow',Math.round(100*a/(a+b)));
        grip.setAttribute('aria-valuetext',Math.round(a)+' and '+Math.round(b)+' pixels');
      }
    }
    if (style.display.includes('grid') && style.writingMode==='horizontal-tb' && w>0 && h>0) {
      lines('columns');
      lines('rows');
    }
    if (config.focus) {
      handles.get(config.focus)?.focus({preventScroll:true});
      config.focus=null;
    }
    for (const [id,grip] of handles) {
      if (!used.has(id) && grip!==drag?.grip) { grip.parentElement.remove(); handles.delete(id); }
    }
  }
  return next=>{
    if (next.sample) {
      if (drag && next.revision===config.revision) {
        target.style.setProperty('grid-template-'+drag.axis,next.sample,'important');
        schedule();
      }
      return;
    }
    if (next.id==null) return reset();
    const el=doc.querySelector('['+attribute+'="'+win.CSS.escape(String(next.id))+'"]');
    if (target!==el) reset();
    config=next;
    if (!el) return;
    target=el;
    if (!host) mount();
    schedule();
  };
}


const gridEditor=(()=>{
  const plain=visualSource.querySelector('iframe'), fw=document.getElementById('canvas-iframe');
  const controllers=new WeakMap();
  const el=inspectorControl;
  let active, revision=0;
  function bind(doc) {
    controllers.set(doc,installGridCanvas(doc,'data-visual-layer',edit=>{
      if (doc===fw.contentDocument) receive(edit);
    }));
  }
  function send(gridTools) {
    if (active.block) controllers.get(fw.contentDocument)?.(gridTools);
    else plain.contentWindow?.postMessage({gridTools},'*');
  }
  function sync() {
    if (!active) return;
    if (active.id!==activeLayer || STATE.currentMode!=='visual' || !active.panel.isConnected) return clear();
    send({revision,id:active.target,columns:active.columns?.length || 0,rows:active.rows?.length || 0,focus:active.focus});
    active.focus=null;
  }
  function clear() {
    if (!active) return;
    if (active.draft) active.preview(null);
    document.getElementById('grid-help').hidden=true;
    send({id:null});
    active=null;
    revision++;
  }
  function receive(edit) {
    if (!active || edit.revision!==revision || activeLayer!==active.id || STATE.currentMode!=='visual') return;
    const {kind,axis,index,a,b,delta,snap}=edit;
    if (kind==='cancel') return active.preview(null);
    if (!['columns','rows'].includes(axis) || !Number.isInteger(index) || index<0 ||
        !active[axis]?.[index+1] || ![a,b,delta].every(Number.isFinite) || a<0 || b<0 || a+b<=0) return;
    const next=resizeGridPair(active[axis],index,a,b,delta,snap);
    if (!next) return;
    const value=rewriteDeclaration(active.source,'grid-template-'+axis,next);
    if (kind==='move') {
      active.preview(value,axis,next);
      send({revision,sample:next});
    } else if (kind==='commit' || kind==='nudge') {
      const state=active;
      state.preview(null);
      if (kind==='commit') _undoPending=false;
      state.style.write(value);
      // Changing a shared rule can reload the iframe. Keep keyboard focus on
      // this separator when the new document reports its selection.
      if (kind==='nudge' && (state.block?fw:plain).pendingLayerPatches) state.focus=axis+index;
      if (kind==='commit') _undoPending=false;
    }
  }
  function button(parent,label,action) {
    const b=el(parent,'button',label);
    b.type='button';
    b.onclick=action;
    return b;
  }
  function field(parent,name,key,style) {
    const label=el(parent,'label',name);
    label.dataset.cssProperty=key;
    const input=el(label,'input',null,'input');
    input.spellcheck=false;
    input.autocomplete='off';
    input.placeholder='auto';
    input.oninput=()=>{
      const value=input.value.trim();
      if (value && !CSS.supports(key,value)) {
        input.setAttribute('aria-invalid','true');
        input.setAttribute('aria-describedby',error.id);
        error.hidden=false;
        return;
      }
      error.hidden=true;
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      style.write(rewriteDeclaration(style.value,key,value));
    };
    const error=el(parent,'small','Check the value for '+key+'.');
    error.setAttribute('role','status');
    error.hidden=true;
    error.id='grid-error-'+uid();
    return {input,update(value){
      if (document.activeElement===input) return;
      input.value=value || '';
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      error.hidden=true;
    }};
  }
  function displaysGrid(value) {
    if (!value || !/grid/i.test(value)) return false;
    const style=document.createElement('div').style;
    style.cssText=value;
    return style.display.includes('grid');
  }
  function mount(group,entry,css,getRules) {
    if ((entry.block && rawElementHTML(entry.block)==null) || isComponentEditor() || svgDrawing.root(entry)) return;
    const style=group.liveStyle;
    const parent=entry.parent;
    const gridItem=parent && (displaysGrid(parent.node.attrs.style) ||
      ruleSources(parent).some(rule=>displaysGrid(rule.read())));
    const itemFields=[];
    if (gridItem) {
      const box=el(group,'div',null,'grid-item');
      const title=el(box,'div',null,'grid-title');
      el(title,'strong','Grid item');
      button(title,'Parent grid',()=>selectLayer(currentLayer()?.parent));
      const fields=el(box,'div',null,'motion-fields');
      for (const key of ['grid-column','grid-row']) {
        const ctrl=field(fields,key==='grid-column'?'Column':'Row',key,style);
        itemFields.push(decls=>ctrl.update(decls.get(key)?.value));
      }
      el(box,'small','Try span 2 or 1 / -1 to reach the last line.');
    }
    const canMake=['div','main','section','article','header','footer','aside','nav','form','ul','ol'].includes(entry.node.tag);
    const make=canMake && button(group,'Make grid',()=>{
      const current=authoredDeclarations(style.value);
      let value=rewriteDeclaration(style.value,'display','grid');
      if (!current.has('grid-template-columns') && !current.has('grid-template') && !current.has('grid')) {
        value=rewriteDeclaration(value,'grid-template-columns','1fr 1fr');
      }
      _undoPending=false;
      style.write(value);
      axes.columns.input.focus();
    });
    // If inline styles and a class both match, let the user pick the rule
    // explicitly instead of layering a second grid on top of it.
    const choose=button(group,'Edit grid rule',()=>{
      const menu=group.querySelector('[aria-label="Style source"]');
      menu.value=choose.rule;
      menu.dispatchEvent(new Event('change'));
      axes.columns.input.focus();
    });
    const panel=el(group,'div',null,'grid-panel');
    const top=el(panel,'div',null,'grid-title');
    el(top,'strong','CSS Grid');
    const watch=button(top,'Watch CSS',()=>{
      if (!liveSource.enabled) setWorkspacePanels(workspace.dataset.browser,'both',{editorTab:'both'});
      liveSource.showCSS();
      document.querySelector('.grid-panel input')?.focus();
    });
    const axes={};
    for (const axis of ['columns','rows']) {
      const key='grid-template-'+axis;
      const row=el(panel,'div',null,'grid-axis');
      const name=axis==='columns'?'Columns':'Rows';
      const ctrl=field(row,name,key,style);
      ctrl.input.title=key;
      const change=delta=>{
        const values=gridTracks(authoredDeclarations(style.value).get(key)?.value);
        if (!values) return;
        if (delta<0) values.pop();
        else values.push(axis==='columns'?'1fr':'80px');
        _undoPending=false;
        style.write(rewriteDeclaration(style.value,key,values.join(' ')));
      };
      const buttons=el(row,'div',null,'grid-count');
      const minus=button(buttons,'−',()=>change(-1));
      const plus=button(buttons,'+',()=>change(1));
      const noun=axis==='columns'?'column':'row';
      minus.title='Remove last '+noun;
      plus.title='Add '+noun;
      minus.setAttribute('aria-label',minus.title);
      plus.setAttribute('aria-label',plus.title);
      axes[axis]={...ctrl,sync(decls){
        const value=decls.get(key)?.value;
        ctrl.update(value);
        const tracks=gridTracks(value);
        minus.disabled=!tracks?.length;
        plus.disabled=!tracks || tracks.length>=64;
        return tracks;
      }};
    }
    const tip=el(panel,'small');
    const help=document.getElementById('grid-help');
    const ui={panel,style,block:!!entry.block,id:entry.id,target:entry.block ? entry.id : entry.node.index,
      preview(value,axis,next) {
        if (value==null && !ui.draft) return;
        ui.draft=value!=null;
        css.preview(value);
        liveSource.previewStyle(value,currentLayer(),style);
        if (ui.draft) {
          axes[axis].input.value=next;
          help.textContent=axis+' · '+next;
        } else {
          help.textContent=ui.hint;
          const decls=authoredDeclarations(ui.source);
          for (const ctrl of Object.values(axes)) ctrl.sync(decls);
        }
      }};
    return {panel,gridItem,sync(parsed){
      const source=style.value;
      const decls=authoredDeclarations(source);
      itemFields.forEach(update=>update(decls));
      const grid=parsed.display.includes('grid') || (!parsed.display && (decls.has('grid-template-columns') || decls.has('grid-template-rows')));
      const shared=!grid && !style.key && getRules().find(rule=>displaysGrid(rule.read()));
      choose.hidden=!shared;
      choose.rule=shared?.key;
      if (make) make.hidden=grid || gridItem || !!shared;
      panel.hidden=!grid;
      if (!grid) {
        if (active===ui) clear();
        return;
      }
      watch.hidden=liveSource.enabled;
      ui.source=source;
      ui.columns=axes.columns.sync(decls);
      ui.rows=axes.rows.sync(decls);
      const complex=!ui.columns || !ui.rows;
      const handles=ui.columns?.length>1 || ui.rows?.length>1;
      help.textContent=ui.hint=handles ? 'Drag a divider or use its arrow keys.' : 'Set tracks in Properties.';
      help.hidden=false;
      tip.textContent=complex ? 'Edit responsive or named tracks here or in Code. Dragging works with simple fr and px tracks.' :
        handles ? 'Shift snaps to 10px or equal sizes. Esc cancels a drag.' : 'Try 1fr 2fr for two columns. Each value sets one track.';
      active=ui;
      revision++;
      sync();
    }};
  }
  return {bind,sync,clear,receive,mount,get active(){return !!active;}};
})();
