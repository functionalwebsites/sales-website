// Read media conditions from the page source, even for opaque sandbox frames.
// Don't inspect the editor window's styles or fetch external stylesheets.
function widthBreakpoints(styles) {
  const points = new Map();
  function condition(query) {
    for (const feature of query.matchAll(/\(([^()]*\b(?:min-|max-)?width\b[^()]*)\)/gi)) {
      for (const match of feature[1].matchAll(/(\d*\.?\d+)(px|r?em)\b/gi)) {
        const width = Math.round(Number(match[1]) * (match[2].toLowerCase()==='px' ? 1 : 16));
        if (width>0 && width<=10000) points.set(width,match[0]);
      }
    }
  }
  function visit(rules) {
    for (const rule of rules) {
      if (rule.media) condition(rule.media.mediaText);
      if (rule.cssRules) visit(rule.cssRules);
    }
  }
  const sheet = new CSSStyleSheet();
  for (const css of styles) {
    if (!/@media\b/i.test(css)) continue;
    sheet.replaceSync(css);
    visit(sheet.cssRules);
  }
  return [...points].sort(([a],[b])=>a-b);
}

function previewWidth(id,stage,frame,canvas=false) {
  const bar=document.getElementById(id);
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label','Preview size');
  bar.innerHTML=`<input type="range" aria-label="Preview width slider" min="160" max="1920">
    <label><input type="number" min="1" max="10000" aria-label="Preview width in pixels"> px</label>
    <button class="btn btn-sm" type="button" title="Fit preview to panel">Fit</button>
    <select aria-label="Jump to CSS breakpoint" hidden></select><small></small>`;
  const [slider,number]=bar.querySelectorAll('input');
  const fit=bar.querySelector('button');
  const list=bar.querySelector('select');
  const scaleLabel=bar.querySelector('small');
  const phone=matchMedia('(max-width:767px)');
  const autoFit=canvas || id==='full-width';
  if (autoFit) phone.addEventListener('change',()=>draw(true));
  let fixed, width;
  function draw(force=false) {
    const style=getComputedStyle(stage);
    const available=Math.round(stage.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight));
    if (available<=0 || !stage.clientHeight) return;
    const requested=autoFit && phone.matches ? null : fixed;
    width=requested || available;
    if (force || document.activeElement!==number) number.value=width;
    const responsive=bar.closest('#section-code')?.querySelector('#style-at-width');
    if (responsive) responsive.textContent='Style up to '+width+'px';
    slider.min=Math.min(160,width);
    slider.max=Math.max(1920,available,width);
    slider.value=width;
    slider.setAttribute('aria-valuetext',width+' pixels');
    list.value=String(width);
    if (list.selectedIndex<0) list.selectedIndex=0;
    fit.setAttribute('aria-pressed',String(!requested));
    if (canvas) {
      // The interactive canvas uses unscaled coordinates for drag handles.
      frame.style.width=requested ? width+'px' : '100%';
    } else {
      const scale=Math.min(1,available/width);
      frame.style.width=width+'px';
      frame.style.height=stage.clientHeight/scale+'px';
      frame.style.transform='scale('+scale+')';
      frame.style.left=Math.max(0,(available-width)/2)+'px';
      scaleLabel.textContent=scale<1 ? Math.round(scale*100)+'%' : '';
    }
  }
  function resize(value) {
    fixed=value;
    draw(true);
  }
  slider.oninput=()=>resize(+slider.value);
  number.oninput=()=>{ if (number.value && number.validity.valid) resize(+number.value); };
  number.onblur=()=>draw(true);
  number.onkeydown=e=>{if (e.key==='Enter') { e.preventDefault(); number.blur(); }};
  list.onchange=()=>{if (list.value) resize(+list.value);};
  fit.onclick=()=>resize(null);
  new ResizeObserver(()=>draw()).observe(stage);
  return {
    fit:()=>resize(null),
    setWidth:resize,
    get width(){ return width || stage.clientWidth; },
    scan(source,linked=[]) {
      let doc=source;
      if (typeof source==='string') {
        const template=document.createElement('template');
        template.innerHTML=source;
        doc=template.content;
      }
      const points=widthBreakpoints([...linked,...[...doc.querySelectorAll('style')].map(el=>el.textContent),
        ...[...doc.querySelectorAll('style[media],link[media]')].map(el=>'@media '+el.media+' {}')]);
      list.replaceChildren(new Option('Breakpoints',''),...points.map(([w,label])=>
        new Option(label===w+'px'?label:label+' (~'+w+'px)',w)));
      list.hidden=!points.length;
      draw();
    }
  };
}
const canvasWidth=previewWidth('canvas-width',workspace.querySelector('.canvas-wrap'),document.getElementById('canvas-frame'),true);
const sectionWidth=previewWidth('section-width',codeFrame.parentElement,codeFrame);
const fullWidth=previewWidth('full-width',fullPreview.querySelector('.width-stage'),fullPreview.querySelector('iframe'));
const setupWidth=previewWidth('setup-width',document.getElementById('setup-preview-stage'),document.getElementById('setup-preview-frame'));
