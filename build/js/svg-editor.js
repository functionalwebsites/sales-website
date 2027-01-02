// Run in the preview document, including the isolated Plain HTML iframe.
// Only the gesture lives here. The parent edits the original source by offset.
function installSVGDrawing(doc,attribute,send) {
  const win=doc.defaultView;
  // Touch WebKit can send pointerup without a click on an SVG that only
  // has delegated listeners. Keep selection in the existing capture handler.
  function enableTaps() {
    for (const svg of doc.querySelectorAll('svg['+attribute+']')) svg.addEventListener('click',()=>{});
  }
  if (doc.readyState==='loading') doc.addEventListener('DOMContentLoaded',enableTaps,{once:true});
  else enableTaps();
  let canvas, config, drag, frame;
  const style=doc.createElement('style');
  style.textContent='svg[data-svg-tool] { touch-action:none!important; user-select:none; outline:1px dashed currentColor!important; outline-offset:-1px!important }'+
    'svg[data-svg-tool],svg[data-svg-tool] * { cursor:crosshair!important }'+
    'svg[data-svg-tool=direct] :is(rect,circle,ellipse,line,path,polygon,polyline,text) { pointer-events:all; cursor:pointer!important }'+
    'svg[data-svg-tool=move] { cursor:default!important } svg[data-svg-tool=move] :is(rect,circle,ellipse,line,path,polygon,polyline,text) { cursor:move!important; pointer-events:all }'+
    'svg[data-svg-tool] :hover,svg[data-svg-tool] [data-layer-active] { outline:none!important }'+
    'svg[data-svg-tool=move] [data-layer-active] { outline:1px dashed currentColor!important; outline-offset:3px!important }';
  doc.head.append(style);
  const round=n=>Math.round(n*100)/100;
  // The handles live only in the editor's preview. Shape coordinates stay
  // local to their group, even when the viewBox or parent is transformed.
  let overlay,activePoint=null;
  const shapeSelector='path,circle,ellipse,rect,line,polygon,polyline,text';
  function selectedShape() {
    if (!canvas || config.selected==null) return null;
    return canvas.querySelector('['+attribute+'="'+win.CSS.escape(config.selected)+'"]');
  }
  function handles(el) {
    const points=[];
    const value=k=>Number(el.getAttribute(k));
    function add(x,y,label,change) {
      if (Number.isFinite(x+y)) points.push({x,y,label,change});
    }
    function pair(a,b,label) {
      add(value(a),value(b),label,(x,y)=>({[a]:x,[b]:y}));
    }
    if (el.localName==='line') {
      pair('x1','y1','Start');
      pair('x2','y2','End');
    } else if (['circle','ellipse'].includes(el.localName)) {
      pair('cx','cy','Center');
      const cx=value('cx'),cy=value('cy');
      if (el.localName==='circle') {
        add(cx+value('r'),cy,'Radius',(x,y)=>({r:round(Math.hypot(x-cx,y-cy))}));
      } else {
        add(cx+value('rx'),cy,'Horizontal radius',x=>({rx:round(Math.abs(x-cx))}));
        add(cx,cy+value('ry'),'Vertical radius',(_,y)=>({ry:round(Math.abs(y-cy))}));
      }
    } else if (el.localName==='rect') {
      const left=value('x'),top=value('y'),right=left+value('width'),bottom=top+value('height');
      for (const [a,b] of [[left,top],[right,top],[right,bottom],[left,bottom]]) {
        const otherX=a===left ? right : left,otherY=b===top ? bottom : top;
        add(a,b,'Corner '+(points.length+1),(x,y)=>({
          x:Math.min(x,otherX),y:Math.min(y,otherY),width:round(Math.abs(x-otherX)),height:round(Math.abs(y-otherY))
        }));
      }
    } else if (el.matches('polygon,polyline,path')) {
      // Edit only explicit absolute coordinate pairs. Never turn a relative
      // offset, an arc flag or a single-axis command into a different shape.
      const key=el.localName==='path' ? 'd' : 'points';
      const source=el.getAttribute(key) || '';
      const tokens=[...source.matchAll(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[^\s,]/g)];
      let command='L',part=0;
      for (let i=0;i<tokens.length;) {
        if (key==='d' && /^[MLCQSTZz]$/.test(tokens[i][0])) {
          command=tokens[i++][0];
          part=0;
          continue;
        }
        const a=tokens[i++],b=tokens[i++];
        if (!b || !Number.isFinite(+a[0]+ +b[0]) || /z/i.test(command)) return [];
        const count=command==='C' ? 3 : /[QS]/.test(command) ? 2 : 1;
        const control=++part % count!==0;
        const from=a.index,to=b.index+b[0].length;
        add(+a[0],+b[0],(control?'Control point ':'Point ')+(points.length+1),(x,y)=>({
          [key]:source.slice(0,from)+(/[\d.]/.test(source[from-1])?' ':'')+x+' '+y+(source[to]==='.'?' ':'')+source.slice(to)
        }));
      }
    }
    return points;
  }
  function showPoints() {
    const hadFocus=overlay?.contains(doc.activeElement);
    overlay?.remove();
    overlay=null;
    const shape=selectedShape();
    if (config.tool!=='direct' || !shape) return;
    const pts=handles(shape);
    if (!pts.length) return;
    if (!pts[activePoint]) activePoint=null;
    const screen=canvas.getScreenCTM(),matrix=shape.getScreenCTM();
    if (!screen || !matrix) return;
    const inv=screen.inverse();
    overlay=doc.createElementNS(canvas.namespaceURI,'g');
    overlay.setAttribute('data-svg-handles','');
    // Map CSS-pixel handles to SVG units so the hit area stays usable on zoom.
    overlay.setAttribute('transform','matrix('+[inv.a,inv.b,inv.c,inv.d,inv.e,inv.f].join(' ')+')');
    pts.forEach(({x,y,label},i)=>{
      const p=new win.DOMPoint(x,y).matrixTransform(matrix);
      const dot=doc.createElementNS(canvas.namespaceURI,'circle');
      dot.dataset.point=i;
      dot.setAttribute('aria-label',label+' at '+x+', '+y+'. Use arrows to adjust.');
      dot.setAttribute('role','button');
      dot.setAttribute('tabindex',i===(activePoint ?? 0)?'0':'-1');
      dot.setAttribute('cx',p.x);
      dot.setAttribute('cy',p.y);
      dot.style.cssText='r:5px!important;fill:white!important;stroke:black!important;stroke-width:2px!important;cursor:grab!important;pointer-events:all!important';
      dot.setAttribute('r',5);
      if (activePoint===i) dot.style.setProperty('fill','#00aaff','important');
      overlay.append(dot);
    });
    canvas.append(overlay);
    if (hadFocus) overlay.children[activePoint ?? 0]?.focus({preventScroll:true});
  }
  function markPoint(index) {
    activePoint=index;
    if (!overlay) return;
    for (const el of overlay.children) {
      const selected=+el.dataset.point===index;
      el.setAttribute('tabindex',selected?'0':'-1');
      el.style.setProperty('fill',selected?'#00aaff':'white','important');
    }
  }
  function choosePoint(key) {
    if (!overlay) return;
    const last=overlay.children.length-1;
    const index=key==='Home' ? 0 : key==='End' ? last :
      Math.max(0,Math.min(last,(activePoint ?? (key==='[' ? last+1 : -1))+(key==='['?-1:1)));
    overlay.children[index].focus({preventScroll:true});
  }
  function nudge(dx,dy) {
    if (drag || !canvas) return;
    const target=overlay?.children[activePoint] || selectedShape();
    if (!target?.matches(shapeSelector) || !begin(target)) return;
    drag.start={x:0,y:0};
    drag.last={x:dx,y:dy};
    paint('end');
  }
  win.addEventListener('focusin',e=>{
    if (overlay?.contains(e.target)) markPoint(+e.target.dataset.point);
  });

  function coordinates(e) {
    const {x,y}=new win.DOMPoint(e.clientX,e.clientY).matrixTransform(drag.inverse);
    return {x:round(x),y:round(y)};
  }
  // Keep the same live canvas across successive strokes. The parser will
  // assign the new child the next index in its page or enclosing FW block.
  function register(el) {
    const prefix=config.id.slice(0,config.id.lastIndexOf(':')+1);
    const index=node=>Number(node.getAttribute(attribute).slice(prefix.length));
    const next=index(canvas)+1+canvas.querySelectorAll('['+attribute+']').length;
    for (const node of doc.querySelectorAll('['+attribute+']')) {
      if (node.getAttribute(attribute).startsWith(prefix) && index(node)>=next) {
        node.setAttribute(attribute,prefix+(index(node)+1));
      }
    }
    el.setAttribute(attribute,prefix+next);
  }
  function paint(phase) {
    const {el,start,last,points,original}=drag;
    const {x,y}=start;
    const dx=round(last.x-x),dy=round(last.y-y);
    let attrs={};
    if (drag.point) {
      attrs=drag.point.change(round(drag.point.x+dx),round(drag.point.y+dy));
    } else if (drag.move) {
      if (drag.axes) {
        for (const [key,axis] of Object.entries(drag.axes)) {
          attrs[key]=round(Number(original[key] || 0)+(axis==='x'?dx:dy));
        }
      } else {
        const transform=original.transform || '';
        const previous=transform.match(/^translate\((-?[\d.]+) (-?[\d.]+)\)$/);
        attrs.transform=previous ? 'translate('+round(+previous[1]+dx)+' '+round(+previous[2]+dy)+')' :
          ('translate('+dx+' '+dy+') '+transform).trim();
      }
    } else {
      const w=Math.abs(dx),h=Math.abs(dy);
      switch (el.localName) {
        case 'rect': attrs={x:Math.min(x,last.x),y:Math.min(y,last.y),width:w,height:h}; break;
        case 'circle': attrs={cx:x,cy:y,r:round(Math.hypot(w,h))}; break;
        case 'ellipse': attrs={cx:x,cy:y,rx:w,ry:h}; break;
        case 'line': attrs={x1:x,y1:y,x2:last.x,y2:last.y}; break;
        case 'path': attrs={d:'M'+x+' '+y+' L'+points.map(p=>p.x+' '+p.y).join(' ')}; break;
      }
      attrs.fill='none';
      attrs.stroke=config.ink;
      attrs['stroke-width']=config.weight;
      if (el.localName==='line' || el.localName==='path') attrs['stroke-linecap']='round';
      if (el.localName==='path') attrs['stroke-linejoin']='round';
    }
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    if (drag.point && overlay) {
      const point=handles(el)[activePoint];
      if (point) {
        const p=new win.DOMPoint(point.x,point.y).matrixTransform(el.getScreenCTM());
        overlay.children[activePoint].setAttribute('cx',p.x);
        overlay.children[activePoint].setAttribute('cy',p.y);
      }
    }
    const message={phase,root:config.id,tag:el.localName,target:drag.move ? el.getAttribute(attribute) : null,attrs};
    if (phase==='end') {
      if (!drag.move) register(el);
      drag=null;
    }
    send(message);
  }
  function cancel() {
    if (!drag) return;
    win.cancelAnimationFrame(frame);
    frame=null;
    if (!drag.move) drag.el.remove();
    else {
      for (const [key,value] of Object.entries(drag.original)) {
        if (value==null) drag.el.removeAttribute(key);
        else drag.el.setAttribute(key,value);
      }
    }
    drag=null;
    send({root:config.id,phase:'cancel'});
  }
  function begin(target) {
    const move=config.tool==='move' || config.tool==='direct';
    const handle=overlay?.contains(target);
    const el=handle ? selectedShape() : move ? target.closest(shapeSelector) :
      doc.createElementNS('http://www.w3.org/2000/svg',config.tool);
    if (!el || (move && (!canvas.contains(el) || !el.hasAttribute(attribute)))) return false;
    const point=handle && handles(el)[Number(target.dataset.point)];
    if (handle && !point) return false;
    if (point) markPoint(+target.dataset.point);
    // In editable local coordinates a move can teach cx/cy or x/y. For a
    // path, percentage position or point list preserve the geometry verbatim.
    let axes=move && ({rect:{x:'x',y:'y'},circle:{cx:'x',cy:'y'},ellipse:{cx:'x',cy:'y'},
      line:{x1:'x',y1:'y',x2:'x',y2:'y'}})[el.localName];
    if (axes && Object.keys(axes).some(key=>!Number.isFinite(Number(el.getAttribute(key))))) axes=null;
    if (point) axes=point.change(point.x,point.y);
    const space=move ? axes ? el : el.parentElement : canvas;
    const inverse=space.getScreenCTM?.()?.inverse();
    if (!inverse || !Number.isFinite(inverse.a)) return false;
    const original={};
    if (move) for (const key of axes ? Object.keys(axes) : ['transform']) original[key]=el.getAttribute(key);
    if (!move) canvas.append(el);
    drag={el,move,point,axes,inverse,original,points:[]};
    return true;
  }
  function sample(e) {
    const p=coordinates(e);
    drag.last=p;
    if (drag.el.localName!=='path' || drag.move) return;
    const points=drag.points;
    const b=points.at(-1),a=points.at(-2) || drag.start;
    // Replace nearly collinear samples to keep hand-drawn paths readable.
    if (b) {
      const dx=p.x-a.x,dy=p.y-a.y;
      if ((p.x-b.x)*(b.x-a.x)+(p.y-b.y)*(b.y-a.y)>=0 &&
          Math.abs(dx*(b.y-a.y)-dy*(b.x-a.x))<=drag.tolerance*Math.hypot(dx,dy)) points.pop();
    }
    points.push(p);
  }
  win.addEventListener('pointerdown',e=>{
    if (!canvas?.contains(e.target) || !e.isPrimary || e.button!==0 || drag) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    let target=e.target;
    if (config.tool==='move' || config.tool==='direct') {
      const shape=target.closest(shapeSelector);
      // Let the click below finish a multi-pick. Closing the toolbar on
      // pointerdown would let that same click toggle the shape a second time.
      if (shape?.hasAttribute(attribute) && (e.shiftKey || e.metaKey || e.ctrlKey)) return;
      if (overlay && !overlay.contains(target)) {
        // Give fingers a larger hit target without obscuring nearby points.
        let best=e.pointerType==='touch' ? 14 : 7;
        for (const dot of overlay.children) {
          const dist=Math.hypot(+dot.getAttribute('cx')-e.clientX,+dot.getAttribute('cy')-e.clientY);
          if (dist<best) { best=dist; target=dot; }
        }
      }
      if (!overlay?.contains(target)) {
        activePoint=null;
        if (config.tool==='direct' && shape?.hasAttribute(attribute)) {
          send({phase:'select',root:config.id,target:shape.getAttribute(attribute)});
          return;
        }
      }
    }
    if (!begin(target)) return;
    canvas.setPointerCapture(e.pointerId);
    drag.id=e.pointerId;
    drag.tolerance=Math.hypot(drag.inverse.a,drag.inverse.b)*.6;
    drag.start=coordinates(e);
    sample(e);
    if (!drag.move) paint('draw');
  },true);
  win.addEventListener('pointermove',e=>{
    if (!drag || e.pointerId!==drag.id) return;
    sample(e);
    if (!frame) frame=win.requestAnimationFrame(()=>{frame=null;paint('draw');});
  },true);
  win.addEventListener('pointerup',e=>{
    if (!drag || drag.id!==e.pointerId) return;
    win.cancelAnimationFrame(frame);
    frame=null;
    sample(e);
    const {move,start,last,el}=drag;
    const flatX=start.x===last.x,flatY=start.y===last.y;
    if (move && flatX && flatY && drag.point) return cancel();
    if (move && flatX && flatY) {
      const target=el.getAttribute(attribute);
      cancel();
      send({phase:'select',root:config.id,target});
      return;
    }
    if (!move && ((['rect','ellipse'].includes(config.tool) && (flatX || flatY)) ||
        (['line','circle'].includes(config.tool) && flatX && flatY))) return cancel();
    paint('end');
  },true);
  for (const type of ['pointercancel','lostpointercapture']) win.addEventListener(type,e=>{
    if (drag?.id===e.pointerId) cancel();
  },true);
  win.addEventListener('blur',cancel);
  win.addEventListener('keydown',e=>{
    if (canvas && overlay && !e.ctrlKey && !e.metaKey && !e.altKey &&
        (e.target.closest('[data-svg-handles]') || e.target===doc.body) && ['Home','End','[',']'].includes(e.key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      choosePoint(e.key);
      return;
    }
    if (canvas && config.canMove && !e.ctrlKey && !e.metaKey && !e.altKey && /^Arrow/.test(e.key) &&
        !e.target.isContentEditable && !e.target.closest('input,textarea,select')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const step=e.shiftKey ? 10 : 1;
      nudge(e.key==='ArrowLeft' ? -step : e.key==='ArrowRight' ? step : 0,
        e.key==='ArrowUp' ? -step : e.key==='ArrowDown' ? step : 0);
      return;
    }
    if (canvas && e.key==='Escape') {
      e.stopImmediatePropagation();
      if (drag) cancel();
      else send({phase:'stop',root:config.id});
    }
  },true);
  for (const type of ['click','dblclick']) win.addEventListener(type,e=>{
    if (!canvas?.contains(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (type!=='click' || !['move','direct'].includes(config.tool) || !(e.shiftKey || e.metaKey || e.ctrlKey)) return;
    const shape=e.target.closest(shapeSelector);
    if (shape?.hasAttribute(attribute)) send({phase:'select',root:config.id,target:shape.getAttribute(attribute),
      shiftKey:e.shiftKey,metaKey:e.metaKey,ctrlKey:e.ctrlKey});
  },true);
  return next=>{
    if (drag && next.id===config.id && next.tool===config.tool && !next.add) return;
    if (next.pointKey && next.id===config?.id) return choosePoint(next.pointKey);
    if (next.nudge && next.id===config?.id) {
      if (config.canMove) nudge(...next.nudge);
      return;
    }
    if (config?.selected!==next.selected || config?.tool!==next.tool || next.id==null) activePoint=null;
    cancel();
    canvas?.removeAttribute('data-svg-tool');
    canvas=null;
    if (next.id==null) {overlay?.remove();overlay=null;return;}
    config=next;
    canvas=doc.querySelector('svg['+attribute+'="'+win.CSS.escape(next.id)+'"]');
    if (!canvas) return;
    canvas.setAttribute('data-svg-tool',config.tool);
    if (next.scroll) canvas.scrollIntoView({block:'nearest'});
    showPoints();
    if (next.add && begin(canvas)) {
      const box=canvas.viewBox.baseVal;
      const w=box.width || canvas.clientWidth,h=box.height || canvas.clientHeight;
      const x=round(box.x+w/2),y=round(box.y+h/2),r=round(Math.min(w,h)/6);
      drag.start={x,y};
      drag.last={x:x+r,y:round(y+r/2)};
      drag.points=[{x:x+r,y:y-r},drag.last];
      paint('end');
    }
  };
}

const svgDrawing=(()=>{
  const bar=document.getElementById('svg-tools');
  const output=document.getElementById('svg-output');
  const ink=document.getElementById('svg-ink');
  const weight=document.getElementById('svg-weight');
  const add=document.getElementById('svg-add');
  const done=document.getElementById('svg-done');
  const picker=document.getElementById('svg-tool-picker');
  const fwFrame=document.getElementById('canvas-iframe');
  const plainFrame=visualSource.querySelector('iframe');
  const controllers=new WeakMap();
  const geometry={
    path:['d'],line:['x1','y1','x2','y2'],rect:['x','y','width','height','rx','ry'],
    circle:['cx','cy','r'],ellipse:['cx','cy','rx','ry'],polygon:['points'],polyline:['points'],
    text:['x','y','font-size','text-anchor'],g:[]
  };
  const paint=['stroke','stroke-width','fill','opacity','transform'];
  const hints={
    move:'Drag a shape or use the arrow keys. Hold Shift to move 10 units.',
    direct:'Select a shape, then drag a point or use the arrow keys. [ and ] switch points.',
    path:'Draw inside the frame. M starts a path and L connects points.',
    rect:'Drag from corner to corner. Try rounding the corners with rx.',
    circle:'Drag from the center. The distance becomes the radius r.',
    ellipse:'Drag from the center. rx and ry set the two radii.',
    line:'Drag between two points. Watch x2 and y2 follow you.'
  };
  let active,tool='path',pendingScroll=false,previewing=false;
  const changedFields=new Map();
  function root(entry=currentLayer()) {
    if (entry?.node.raw.namespaceURI!=='http://www.w3.org/2000/svg') return;
    for (let n=entry;n;n=n.parent) if (n.node.tag==='svg') return n;
  }
  function fields(node) {
    if (node.raw.namespaceURI!=='http://www.w3.org/2000/svg') return {};
    if (node.tag==='svg') return {svg:['aria-label','viewBox','width','height','preserveAspectRatio']};
    if (!Object.hasOwn(geometry,node.tag)) return {};
    return {[node.tag]:[...geometry[node.tag],...paint]};
  }
  function complete(svg) {
    const {startOffset,startTag,endTag}=svg.node.loc;
    return !!endTag || svg.source.slice(startOffset,startTag.endOffset).endsWith('/>');
  }
  function download() {
    const svg=root();
    if (!svg || !complete(svg)) return toast('Close the SVG before downloading.','info');
    // Standalone SVG is XML. Serialize an inert copy to include the namespace
    // and close tags without touching the user's original HTML.
    const template=document.createElement('template');
    template.innerHTML=svg.source.slice(svg.node.loc.startOffset,svg.node.loc.endOffset);
    const content=new XMLSerializer().serializeToString(template.content.firstElementChild);
    downloadBuilderFile({path:'drawing.svg',type:'image/svg+xml',content});
  }
  function key(entry) { return entry.block ? entry.id : String(entry.node.index); }
  function bind(doc) {
    controllers.set(doc,installSVGDrawing(doc,'data-visual-layer',message=>{
      if (doc===fwFrame.contentDocument) receive(message);
    }));
  }
  function configure(svg,extra={}) {
    const frame=svg.block ? fwFrame : plainFrame;
    if (frame.pendingLayerPatches) return;
    const svgTools={id:active ? key(svg) : null,tool,ink:ink.value,weight:weight.value && weight.validity.valid ? +weight.value : 1,
      selected:active ? key(currentLayer()) : null,
      canMove:active && !builderSelection.layerGroup && ['move','direct'].includes(tool) &&
        Object.hasOwn(geometry,currentLayer().node.tag) && currentLayer().node.tag!=='g',
      scroll:pendingScroll,...extra};
    pendingScroll=false;
    if (svg.block) controllers.get(frame.contentDocument)?.(svgTools);
    else frame.contentWindow?.postMessage({svgTools},'*');
  }
  function start(initialTool) {
    const svg=root();
    if (!svg || (svg.block && rawElementHTML(svg.block)==null)) return;
    if (!complete(svg)) {
      toast('Close the SVG with </svg> before drawing.','info');
      return;
    }
    if (animationEditor.active) { animationEditor.stop(); renderProps(); }
    active={id:svg.id,page:layerPage().id,block:svg.block};
    tool=initialTool || (svg.children.length ? 'move' : 'path');
    const width=Number(svg.node.attrs.viewBox?.trim().split(/[\s,]+/)[2]);
    weight.value=width>0 ? Math.max(.01,Math.round(width/120*100)/100) : 2;
    if (isMobile()) switchMobileTab('canvas');
    pendingScroll=true;
    sync();
    (picker.offsetWidth ? picker : bar.querySelector('[aria-pressed=true]')).focus({preventScroll:true});
  }
  function stop() {
    if (!active) return;
    const last=active;
    active=null;
    bar.hidden=true;
    configure(last);
    clearPreview();
  }
  function clearPreview() {
    if (previewing) liveSource.previewHTML(null);
    previewing=false;
    for (const [input,value] of changedFields) input.value=value;
    changedFields.clear();
  }
  function sync() {
    if (!active) return;
    const svg=root();
    if (STATE.currentMode!=='visual' || svg?.id!==active.id || layerPage().id!==active.page || !complete(svg)) return stop();
    bar.hidden=false;
    picker.value=tool;
    for (const button of bar.querySelectorAll('[data-tool]')) button.setAttribute('aria-pressed',String(button.dataset.tool===tool));
    add.hidden=document.getElementById('svg-pen').hidden=['move','direct'].includes(tool);
    const {source,node}=currentLayer();
    const unsupported=node.tag==='path' && /[a-df-zAHV]/.test((node.attrs.d || '').replace(/z/g,'Z'));
    document.getElementById('svg-hint').textContent=tool==='direct' && (unsupported || ['text','g'].includes(node.tag)) ?
      'Use Move or edit the attributes for this shape. Direct select needs absolute coordinate pairs.' : hints[tool];
    output.textContent=source.slice(node.loc.startOffset,node.loc.startTag.endOffset);
    output.scrollTop=0;
    configure(svg);
  }
  function insert(svg,markup) {
    const {node,source}=svg;
    const {startOffset,startTag,endTag}=node.loc;
    const indent=source.slice(source.lastIndexOf('\n',startOffset-1)+1,startOffset).match(/^[\t ]*/)[0];
    const newline=source.includes('\r\n') ? '\r\n' : '\n';
    const at=endTag?.startOffset ?? startTag.endOffset-2;
    const trailing=source.slice(startTag.endOffset,at).match(/\r?\n[ \t]*$/)?.[0] || '';
    const prefix=(!endTag ? '>' : '')+newline+indent+'  ';
    return {from:at-trailing.length,to:endTag ? at : startTag.endOffset,
      value:prefix+markup+newline+indent+(endTag ? '' : '</svg>'),offset:at-trailing.length+prefix.length};
  }
  function receive({phase,root:id,target,tag,attrs,shiftKey,metaKey,ctrlKey}) {
    const svg=root();
    if (!active || !svg || svg.id!==active.id || id!==key(svg) || active.page!==layerPage().id) return;
    if (phase==='stop') return stop();
    if (phase==='cancel') {
      clearPreview();
      sync();
      return;
    }
    const entry=target==null ? null : layerNodes.find(n=>key(n)===target && root(n)===svg);
    if (phase==='select') {
      if (entry) {
        if (shiftKey || metaKey || ctrlKey) return builderSelection.pickLayer(entry,{shiftKey,metaKey,ctrlKey});
        activateLayer(entry);
        renderProps();
        showLayerSelection();
      }
      return;
    }
    // Accept geometry only, never markup from the preview.
    if (!['draw','end'].includes(phase) || !attrs || !Object.hasOwn(geometry,tag) ||
        (target==null ? tag!==tool : !entry || entry.node.tag!==tag || !['move','direct'].includes(tool))) return;
    const pairs=Object.entries(attrs);
    const names=[...geometry[tag],...paint,'stroke-linejoin','stroke-linecap'];
    if (pairs.some(([k,v])=>!names.includes(k) || !['number','string'].includes(typeof v))) return;
    const {source}=svg;
    let html,offset;
    if (entry) {
      const changes=pairs.map(([k,v])=>attributeChange(source,entry.node,k,String(v)));
      html=patchSource(source,changes);
      offset=entry.node.loc.startOffset;
      const end=entry.node.loc.startTag.endOffset+html.length-source.length;
      output.textContent=html.slice(offset,end);
    } else {
      const markup='<'+tag+pairs.map(([k,v])=>' '+k+'="'+escAttr(v)+'"').join('')+' />';
      const change=insert(svg,markup);
      html=patchSource(source,[change]);
      offset=change.offset;
      output.textContent=markup;
    }
    // The changing numbers should stay in sight even in the phone preview.
    output.scrollTop=0;
    if (tag==='path' && attrs.d?.length>40) {
      const points=attrs.d.split(' ');
      output.textContent='<path d="'+points.slice(0,4).join(' ')+' … '+points.slice(-2).join(' ')+'" />';
    }
    if (phase==='draw') {
      if (entry && entry.id===activeLayer) {
        for (const [name,value] of pairs) {
          const input=document.querySelector('#props-panel [data-attribute="'+name+'"]');
          if (!input) continue;
          const slider=input.closest('.visual-value')?.querySelector('input[type=range]');
          for (const control of [input,slider].filter(Boolean)) {
            if (!changedFields.has(control)) changedFields.set(control,control.value);
            control.value=value;
          }
        }
      }
      if (liveSource.enabled) {
        previewing=true;
        liveSource.previewHTML(html,svg);
      }
      return;
    }
    clearPreview();
    if (html===source) return;
    const node=htmlTree(html,!svg.block).nodes.find(n=>n.loc.startOffset===offset);
    if (node?.tag!==tag) return;
    _undoPending=false;
    commitLayer(svg,html,node.index,false,{});
    showLayerSelection();
    document.getElementById('props-panel').scrollTop=0;
  }
  function restore() {
    if (!active) return;
    const svg=layerNodes.find(n=>n.id===active.id && n.node.tag==='svg');
    if (svg && active.page===layerPage().id) activateLayer(svg);
  }
  document.addEventListener('keydown',e=>{
    if (!active || builderSelection.layerGroup || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey ||
        isEditableShortcutTarget(e.target) || !(e.target===document.body || bar.contains(e.target)) ||
        document.querySelector('dialog[open]')) return;
    if (e.key==='Escape') {
      e.preventDefault();
      return done.click();
    }
    const svg=root();
    if (tool==='direct' && svg && ['[',']'].includes(e.key)) {
      e.preventDefault();
      return configure(svg,{pointKey:e.key});
    }
    if (!['move','direct'].includes(tool) || !/^Arrow/.test(e.key)) return;
    if (!svg || svg===currentLayer()) return;
    e.preventDefault();
    const step=e.shiftKey ? 10 : 1;
    configure(svg,{nudge:[e.key==='ArrowLeft' ? -step : e.key==='ArrowRight' ? step : 0,
      e.key==='ArrowUp' ? -step : e.key==='ArrowDown' ? step : 0]});
  });
  for (const button of bar.querySelectorAll('[data-tool]')) {
    picker.add(new Option(button.textContent,button.dataset.tool));
    button.onclick=()=>{tool=button.dataset.tool;sync();};
  }
  picker.onchange=()=>{tool=picker.value;sync();};
  add.onclick=()=>{if (root()) configure(root(),{add:true});};
  ink.oninput=weight.oninput=()=>sync();
  done.onclick=()=>{
    stop();
    if (isMobile()) document.querySelector('[data-mob=canvas]').focus();
    else document.querySelector('.svg-start')?.focus({preventScroll:true});
  };
  return {start,stop,bind,receive,sync,fields,root,restore,clearPreview,download};
})();

function safeVisualAttribute(key) {
  return /^(?:width|height|viewBox|preserveAspectRatio|role|aria-label|x[12]?|y[12]?|cx|cy|r[xy]?|points|d|fill|stroke|stroke-width|opacity|transform|value|min|max|step|low|high|optimum)$/.test(key);
}

// The text field remains authoritative so CSS colors, percentages and other
// valid authored values always survive even when a slider can't express them.
function addVisualControl(input,node,form) {
  const key=input.dataset.attribute;
  const paint=['fill','stroke'].includes(key);
  const range=node.tag==='input' && node.attrs.type==='range';
  const gauge=key==='value' && (range || ['progress','meter'].includes(node.tag));
  if (!paint && !gauge && !/^(?:x[12]?|y[12]?|cx|cy|r[xy]?|width|height|opacity|stroke-width)$/.test(key)) return;
  if (node.tag==='svg' && ['width','height'].includes(key)) return;
  const control=document.createElement('input');
  control.type=paint ? 'color' : 'range';
  control.setAttribute('aria-label',key+(paint?' color':' slider'));
  const row=document.createElement('div');
  row.className='visual-value';
  const label=input.parentElement;
  label.before(row);
  row.append(label,control);
  function update() {
    if (paint) {
      control.value=/^#[0-9a-f]{6}$/i.test(input.value) ? input.value : '#000000';
      return;
    }
    const svg=svgDrawing.root();
    const [x,y,w,h]=svg?.node.attrs.viewBox?.trim().split(/[\s,]+/).map(Number) || [];
    const horizontal=/^(?:x[12]?|cx)$/.test(key),vertical=/^(?:y[12]?|cy)$/.test(key);
    const span=(vertical || ['height','ry'].includes(key) ? h : w) || 300;
    let min=(horizontal ? x : vertical ? y : 0) || 0;
    let max=key==='opacity' ? 1 : key==='stroke-width' ? span/10 : min+span;
    if (gauge) {
      const attrs=currentLayer().node.attrs;
      min=Number(attrs.min || 0);
      max=Number(attrs.max || (range?100:1));
      if (range) control.step=attrs.step || '1';
    }
    if (range) {
      control.min=min;
      control.max=max;
      control.value=input.value;
      control.disabled=min>=max;
      return;
    }
    const number=Number(input.value);
    control.disabled=!Number.isFinite(number) || !Number.isFinite(min+max) || min>=max;
    control.min=gauge ? min : Math.min(min,number);
    control.max=gauge ? max : Math.max(max,number);
    control.step=(max-min)<=2 ? '.01' : max-min<=30 ? '.1' : '1';
    control.value=input.value || (key==='opacity' || key==='stroke-width' ? 1 : 0);
  }
  update();
  if (gauge) form.addEventListener('input',update);
  else input.addEventListener('input',update);
  control.oninput=()=>{
    input.value=control.value;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  };
}
