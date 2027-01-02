// Short experiments with CSS values. Each button writes just one declaration
// in the style source selected in Properties. Browsing writes nothing.
const cssLessons={
  'Page layout':[
    ['display','Arrange the direct children. Try grid, then set grid-template-columns.','grid','flex','block','inline-block'],
    ['gap','Leave space between grid cells or flex items.','0','1rem','2rem 1rem'],
    ['align-items','Line up children on the cross axis.','center','stretch','start','end','baseline'],
    ['justify-content','Distribute extra space along the main axis.','center','space-between','end','space-evenly'],
    ['place-items','Align each item in its grid cell on both axes.','center','start','stretch'],
    ['columns','Flow paragraphs like a newspaper.','2','3','16rem'],
    ['column-gap','Change the space between columns.','2em','0'],
    ['column-rule','Draw a line between newspaper columns.','1px solid','none'],
    ['position','Change how a box is positioned. Sticky also needs an offset such as top.','relative','sticky','static'],
    ['top','Set a vertical offset on a positioned box.','0','1rem','auto'],
    ['z-index','Move a positioned, flex or grid item forward or back.','1','2','auto'],
    ['overflow','Choose what happens when content outgrows its box.','auto','hidden','visible'],
    ['float','Let text flow around one side of the box.','left','right','none']
  ],
  'Grid and flex':[
    ['grid-template-columns','Set column widths. The unit fr divides the free space into shares.','1fr 1fr','1fr 2fr','repeat(auto-fit, minmax(12rem, 1fr))'],
    ['grid-template-rows','Give each row a size.','auto 1fr','80px 120px','auto'],
    ['grid-auto-rows','Size extra rows as the browser creates them.','minmax(5rem, auto)','auto'],
    ['grid-auto-flow','Choose the direction for filling cells.','column','row'],
    ['grid-column','Place this child across grid columns.','1 / -1','span 2','auto'],
    ['grid-row','Place this child across rows.','span 2','1 / 3','auto'],
    ['justify-items','Align children across their grid cells.','start','center','end'],
    ['justify-self','Move just this item across its cell.','start','center','end','stretch'],
    ['flex-direction','Stack flex children or put them in a row.','column','row'],
    ['flex-wrap','Let items move to a new line when space runs out.','wrap','nowrap'],
    ['flex','Change how much space this child takes.','1','2','0 0 auto'],
    ['flex-basis','Set the starting size of a flex item.','12rem','50%','auto'],
    ['align-self','Override the alignment of just this item.','center','start','end','auto']
  ],
  'Space and size':[
    ['padding','Make room inside the edge.','0','1rem','1rem 2rem'],
    ['margin','Make room outside the edge.','0','1rem','0 auto'],
    ['margin-inline','Set both side margins. Auto can center a box with a limited width.','auto','1rem','0'],
    ['width','Size the box relative to its parent or contents.','100%','50%','fit-content','auto'],
    ['max-width','Keep the box from getting too wide. Try ch for a reading width.','60ch','100%','30rem'],
    ['min-width','Allow a flex or grid child to shrink below its content width.','0','10rem'],
    ['height','Choose a height or let the content decide.','12rem','50vh','auto'],
    ['min-height','Reserve space while letting content grow.','8rem','50vh','100svh'],
    ['box-sizing','Decide whether the width includes padding and borders.','border-box','content-box'],
    ['aspect-ratio','Suggest a shape when width or height is automatic.','1 / 1','16 / 9','3 / 4']
  ],
  'Type and text':[
    ['font-size','Scale letters relative to the page. Try a size that grows with the window.','1rem','2rem','clamp(1.5rem, 5vw, 4rem)'],
    ['font-family','Try a different family of letter shapes.','serif','system-ui','monospace','cursive'],
    ['font-weight','Change the weight of the letters.','400','700','900'],
    ['font-style','Give text a slant.','italic','normal'],
    ['line-height','Set the distance between lines as a multiple of the font size.','1.2','1.6','2'],
    ['letter-spacing','Spread letters out or bring them closer together.','0.1em','-0.03em','normal'],
    ['word-spacing','Adjust space between words.','0.3em','normal'],
    ['text-align','Line up text inside the box.','start','center','end'],
    ['text-wrap','Balance a heading across lines. Resize Preview to see the difference.','balance','pretty','wrap'],
    ['text-transform','Change capitalization while keeping the original words.','uppercase','capitalize','none'],
    ['text-decoration','Draw a line through or under the words.','underline','underline wavy','line-through'],
    ['text-underline-offset','Move an underline away from the letters.','0.2em','4px','auto'],
    ['text-shadow','Repeat the outline of the letters at an offset.','2px 2px #80cdff','none'],
    ['white-space','Preserve line breaks and spaces in code or poetry.','pre-wrap','pre-line','normal'],
    ['overflow-wrap','Break very long words and links to fit.','anywhere','normal'],
    ['writing-mode','Change the direction in which lines run.','vertical-rl','horizontal-tb'],
    ['vertical-align','Align an inline item or table cell.','middle','top','bottom'],
    ['font-variant-numeric','Make digits line up in a column of numbers.','tabular-nums','normal']
  ],
  'Paint and effects':[
    ['color','Set the ink used for text and currentColor.','#133dc6','#981545','inherit'],
    ['background-color','Paint the box behind the contents.','#ffed82','#b2f2ee','transparent'],
    ['background-image','Layer a gradient behind the content.','linear-gradient(120deg, #fff, #aaf)','none'],
    ['border','Outline all four sides inside the box model.','2px solid','3px dashed','none'],
    ['border-radius','Round corners. Try 50% on a square.','50%','1rem','0'],
    ['box-shadow','Give a box a second silhouette.','4px 4px currentColor','none'],
    ['opacity','Fade the whole element, including its children.','0.5','0.8','1'],
    ['filter','Invert colors, soften edges or remove color.','invert(1)','grayscale(1)','blur(2px)','none'],
    ['clip-path','Crop the visible shape without moving nearby elements.','circle(45%)','polygon(50% 0, 100% 100%, 0 100%)','none'],
    ['mix-blend-mode','Mix this element with the colors behind it.','difference','multiply','normal'],
    ['isolation','Keep blending within this group.','isolate','auto']
  ],
  'Movement':[
    ['rotate','Turn the element around its origin.','12deg','-30deg','0deg'],
    ['scale','Zoom without changing the space in the layout.','1.2','0.8','1'],
    ['translate','Move the element relative to its current spot.','1rem 0','0 -10px','none'],
    ['transform','Combine skew, rotation or scaling. Order matters.','skewX(-12deg)','rotate(8deg) scale(.9)','none'],
    ['transform-origin','Move the pivot for rotation and scaling.','top left','bottom right','center'],
    ['transition','Change a value like rotate after applying this to see it move smoothly.','rotate 300ms ease','opacity 400ms linear','none'],
    ['animation-duration','Set the length of one pass through existing keyframes.','500ms','2s','5s'],
    ['animation-timing-function','Change the pace within each keyframe interval.','linear','ease-in-out','steps(6)'],
    ['animation-play-state','Freeze or continue an animation.','paused','running'],
    ['animation-direction','Change which end of the animation plays first.','reverse','alternate','normal']
  ],
  'Images and SVG':[
    ['object-fit','Fit an image or video into a sized box. Cover crops and contain keeps the whole image.','cover','contain','fill'],
    ['object-position','Choose which part of a cropped image stays visible.','left top','center','right bottom'],
    ['image-rendering','Keep pixel art crisp as it grows.','pixelated','auto'],
    ['fill','Paint the inside of an SVG shape.','currentColor','#315aff','none'],
    ['stroke','Trace the edge of an SVG shape.','#137045','currentColor','none'],
    ['stroke-width','Change the thickness of the SVG outline.','1','4','10'],
    ['stroke-dasharray','Alternate painted and empty lengths along an SVG stroke.','6 3','1 5','none'],
    ['stroke-linecap','Shape the ends of open paths.','round','square','butt']
  ],
  'Lists, forms and tables':[
    ['list-style-type','Change the markers beside list items.','square','decimal','lower-roman','disc'],
    ['list-style-position','Move markers inside or outside the text block.','inside','outside'],
    ['border-collapse','Merge adjacent table cell borders.','collapse','separate'],
    ['border-spacing','Space out cells when borders are separate.','8px','0'],
    ['table-layout','Use fixed column widths or let the data decide.','fixed','auto'],
    ['caption-side','Put a table caption above or below the data.','bottom','top'],
    ['accent-color','Tint native checkboxes, radio buttons, progress and range controls.','#0c7546','#b80052','auto'],
    ['caret-color','Change the blinking text insertion cursor.','#af0036','auto'],
    ['resize','Choose how visitors resize a text area.','vertical','both','horizontal'],
    ['cursor','Give a pointer a shape that matches the interaction.','pointer','help','grab','auto']
  ]
};
const cssExamples=new Map(Object.values(cssLessons).flat().map(([key,tip,...values])=>[key,{tip,values}]));
let browserProperties;
function propertyNames() {
  if (browserProperties) return browserProperties;
  const properties=new Set(cssExamples.keys());
  // Computed style lists longhands. The style object contributes shorthands.
  for (const property of getComputedStyle(document.documentElement)) properties.add(property);
  for (const name in document.documentElement.style) {
    if (/^[a-zA-Z]+$/.test(name)) properties.add(name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()));
  }
  browserProperties=[...properties].filter(name=>/^[a-z]/.test(name) && !/^(webkit|moz|ms)-/.test(name) && CSS.supports(name,'initial')).sort();
  return browserProperties;
}

function suggestedProperties(entry,style,form) {
  const {tag,attrs}=entry.node;
  const keys=new Set();
  const add=list=>list.split(' ').forEach(key=>keys.add(key));
  if (style.display.includes('grid')) add('grid-template-columns grid-template-rows gap place-items grid-auto-flow grid-auto-rows');
  if (style.display.includes('flex')) add('flex-direction flex-wrap justify-content align-items gap');
  if (style.columns) add('columns column-gap column-rule');
  if (form.querySelector('.grid-item')) add('grid-column grid-row justify-self align-self');
  if (/\bflex\b/.test(entry.parent?.node.attrs.style || '')) add('flex flex-basis align-self');
  if (svgDrawing.root(entry)) add('fill stroke stroke-width stroke-dasharray stroke-linecap rotate');
  else if (['img','canvas','video'].includes(tag)) add('object-fit aspect-ratio object-position clip-path filter image-rendering');
  else if (['table','caption'].includes(tag)) add('caption-side border-collapse border-spacing table-layout width');
  else if (['td','th','tr','col','colgroup'].includes(tag)) add('background-color vertical-align text-align padding');
  else if (['ul','ol','menu','li','summary'].includes(tag)) add('list-style-type list-style-position padding');
  else if (['a','ins','del'].includes(tag)) add('text-decoration text-underline-offset color');
  else if (['button','dialog','details'].includes(tag) || attrs.popover!=null) add('padding background-color color border border-radius box-shadow');
  else if (tag==='progress' || tag==='input' && ['checkbox','range','radio'].includes(attrs.type)) add('accent-color width');
  else if (['input','textarea','select'].includes(tag)) add('font-size caret-color padding width'+(tag==='textarea'?' resize':''));
  else if (['div','main','header','footer','section','nav','form','aside','article','figure','fieldset'].includes(tag)) add('display padding max-width background-color columns');
  else add('font-size text-wrap letter-spacing line-height text-align text-shadow');
  if (style.animationName && style.animationName!=='none') add('animation-duration animation-timing-function animation-direction animation-play-state');
  add('color padding background-color display rotate');
  return [...keys];
}

// Names are suggestions. Only the browser can resolve the cascade at the
// current viewport, including conditions, inheritance and @property rules.
function variableNames(entry,style) {
  const names=new Set();
  function read(css) {
    if (!css?.includes('--')) return;
    for (const key of authoredDeclarations(css).keys()) {
      if (key.startsWith('--')) names.add(key);
    }
  }
  read(style.value);
  for (let item=entry; item; item=item.parent) read(item.node.attrs.style);
  for (const sheet of style.sheets) {
    const css=sheet.read();
    if (!css.includes('--')) continue;
    for (const rule of styleRuleRanges(css)) read(css.slice(rule.from,rule.to));
  }
  return [...names];
}

function mountCSSBrowser(form,entry,style) {
  const el=inspectorControl;
  const box=el(form,'details',null,'css-browser');
  form.querySelector('nav').after(box);
  el(box,'summary','Explore CSS');
  const groups=el(box,'select',null,'input');
  groups.setAttribute('aria-label','Browse CSS groups');
  groups.add(new Option('Suggested for <'+entry.node.tag+'>','suggested'));
  groups.add(new Option('CSS variables','variables'));
  groups.add(new Option('In this style','used'));
  for (const name of Object.keys(cssLessons)) groups.add(new Option(name,name));
  groups.add(new Option('All properties','all'));
  const search=el(box,'input',null,'input');
  search.type='search';
  search.placeholder='Find a CSS property';
  search.setAttribute('aria-label','Search all CSS properties');
  search.spellcheck=false;
  const count=el(box,'small');
  count.setAttribute('role','status');
  const variables=el(box,'div',null,'css-variables');
  variables.hidden=true;
  el(variables,'small','Name a value with two dashes. Use it here or on children with var(--accent).');
  const name=el(variables,'input',null,'input');
  name.placeholder='--accent';
  name.spellcheck=false;
  name.autocapitalize='none';
  name.setAttribute('aria-label','CSS variable name');
  const links=el(variables,'div',null,'css-samples');
  const error=el(variables,'small');
  error.setAttribute('role','status');
  function define() {
    const key=name.value.trim();
    if (!/^--[a-zA-Z0-9_-]+$/.test(key)) {
      name.setAttribute('aria-invalid','true');
      error.textContent='Start with -- and use letters, numbers, underscores or hyphens. Try --accent.';
      name.focus();
      return;
    }
    name.removeAttribute('aria-invalid');
    error.textContent='';
    select(key,true);
  }
  button(links,'Set value',define);
  button(links,'Try in Playground',()=>document.getElementById('learn-lab').openLesson('variables'));
  name.onkeydown=event=>{
    if (event.key==='Enter' && !event.isComposing) {event.preventDefault(); define();}
  };
  const results=el(box,'div',null,'css-results');
  const panel=el(box,'div',null,'css-experiment');
  panel.hidden=true;
  function button(parent,text,onclick) {
    const b=el(parent,'button',text);
    b.type='button';
    b.onclick=onclick;
    return b;
  }
  button(panel,'All results',()=>{
    const key=box.currentProperty;
    list();
    ([...results.children].find(b=>b.dataset.property===key) || search).focus();
  });
  const title=el(panel,'strong');
  const tip=el(panel,'div');
  const reference=el(panel,'a');
  reference.target='_blank';
  reference.rel='noopener noreferrer';
  const source=el(panel,'small');
  const samples=el(panel,'div',null,'css-samples');
  const input=el(panel,'input',null,'input');
  input.spellcheck=false;
  input.autocomplete='off';
  const swatch=el(panel,'input',null,'variable-color');
  swatch.type='color';
  swatch.hidden=true;
  swatch.oninput=()=>apply(swatch.value,true);
  const use=el(panel,'select',null,'input');
  use.setAttribute('aria-label','Use a CSS variable');
  use.hidden=true;
  use.onchange=()=>{
    if (!use.value) return;
    input.value='var('+use.value+')';
    use.selectedIndex=0;
    input.removeAttribute('aria-invalid');
    status.textContent='Apply to use this value. Check that the variable is defined here or on a parent.';
    input.focus();
  };
  const actions=el(panel,'div',null,'css-samples');
  button(actions,'Apply',()=>apply(input.value.trim()));
  const remove=button(actions,'Remove declaration',()=>apply(''));
  if (!liveSource.enabled && !isComponentEditor()) button(actions,'See CSS live',()=>{
    setWorkspacePanels(workspace.dataset.browser,'both',{editorTab:'both'});
    // The first sync picks a default tab for the new selection.
    queueMicrotask(()=>{
      liveSource.showCSS();
      document.querySelector('#props-panel .css-experiment input')?.focus();
    });
  });
  const status=el(panel,'small');
  status.setAttribute('role','status');
  let parsed,limit=6;
  function list() {
    box.currentProperty='';
    panel.hidden=true;
    results.hidden=count.hidden=false;
    const term=search.value.trim().toLowerCase();
    const mode=groups.value;
    const naming=mode==='variables' || ['variable','variables','css variables','var(','var()'].includes(term) || term.startsWith('--');
    variables.hidden=!naming;
    if (naming && term.startsWith('--')) name.value=search.value.trim();
    const used=authoredDeclarations(style.value);
    let keys;
    if (naming) {
      keys=variableNames(currentLayer() || entry,style).filter(key=>!term.startsWith('--') || key.toLowerCase().includes(term));
    } else if (term) {
      const all=[...new Set([...propertyNames(),...used.keys()])];
      const slug=term.replace(/\s+/g,'-');
      keys=all.filter(k=>k.includes(slug)).sort((a,b)=>a.indexOf(slug)-b.indexOf(slug) || a.length-b.length);
      keys.push(...all.filter(k=>{
        const sample=cssExamples.get(k);
        return sample && !k.includes(slug) && [sample.tip,...sample.values].join(' ').toLowerCase().includes(term);
      }));
    } else if (mode==='used') keys=[...used.keys()];
    else if (mode==='all') keys=propertyNames();
    else {
      const choices=mode==='suggested' ? suggestedProperties(currentLayer() || entry,parsed,form) : cssLessons[mode].map(([key])=>key);
      keys=choices.filter(key=>CSS.supports(key,'initial'));
    }
    count.textContent=naming ? '' : keys.length ? (keys.length>limit ? 'Showing '+limit+' of '+keys.length : '') :
      (!term && mode==='used' ? 'No declarations in this style yet.' : 'No matches. Try color, wrap or grid.');
    results.replaceChildren();
    for (const key of keys.slice(0,limit)) {
      const b=button(results,key,()=>select(key,true));
      b.dataset.property=key;
      if (cssExamples.has(key)) b.title=cssExamples.get(key).tip;
      if (used.has(key)) el(b,'span',used.get(key).value);
      else if (naming) el(b,'span','Override here');
    }
    if (mode==='suggested' && !term) button(results,'CSS variables',()=>{
      groups.value='variables';
      groups.onchange();
      name.focus();
    });
    if (limit<keys.length) button(results,'Show more',()=>{
      const index=limit;
      limit+=12;
      list();
      results.children[index]?.focus();
    });
  }
  function select(key,focus) {
    input.removeAttribute('aria-invalid');
    box.currentProperty=key;
    results.hidden=count.hidden=variables.hidden=true;
    panel.hidden=false;
    title.textContent=key;
    const example=cssExamples.get(key);
    tip.textContent=example?.tip || (key.startsWith('--') ? 'Use var('+key+') in another property. Children usually inherit this value.' : 'Enter a CSS value for '+key+'.');
    reference.hidden=!!example || key.startsWith('--');
    if (!reference.hidden) {
      reference.textContent='Look up '+key+' on MDN';
      reference.href='https://developer.mozilla.org/en-US/search?q='+encodeURIComponent('CSS '+key);
    }
    input.setAttribute('aria-label','Value for '+key);
    input.placeholder=example?.values[0] || (key.startsWith('--')?'navy, 1rem, 50%…':'CSS value');
    samples.replaceChildren();
    const values=key==='--accent'?['#184bc4','#aa1548','purple'] : example?.values || [];
    for (const value of values) {
      if (CSS.supports(key,value)) button(samples,value,()=>apply(value));
    }
    status.textContent='';
    update();
    if (focus) {
      (samples.firstElementChild || input).focus({preventScroll:true});
      panel.scrollIntoView({block:'nearest'});
    }
  }
  function update() {
    const key=box.currentProperty;
    const decl=authoredDeclarations(style.value).get(key);
    source.textContent=style.key ? 'Shared rule · '+style.label+' · Changes affect all matches.' : 'Inline CSS · <'+entry.node.tag+'>';
    if (input!==document.activeElement && input.value!==(decl?.value || '')) {
      input.value=decl?.value || '';
      input.removeAttribute('aria-invalid');
      status.textContent='';
    }
    if (!key.startsWith('--')) {
      const names=variableNames(currentLayer() || entry,style);
      use.hidden=!names.length;
      use.replaceChildren(new Option('Use a variable…',''),...names.map(n=>new Option(n,n)));
    } else use.hidden=true;
    const color=key.startsWith('--') && swatchValue(decl?.value);
    swatch.hidden=!color;
    if (color) {
      swatch.setAttribute('aria-label','Pick a color for '+key);
      swatch.value=color;
    }
    remove.hidden=!decl;
    for (const b of samples.children) b.setAttribute('aria-pressed',String(decl?.value===b.textContent));
  }
  function apply(value,continuous=false) {
    const key=box.currentProperty;
    if (!key || currentLayer()?.id!==entry.id) return;
    if (!value && !authoredDeclarations(style.value).has(key)) {
      status.textContent='Enter a value first.';
      input.focus();
      return;
    }
    if (value && !CSS.supports(key,value)) {
      status.textContent='Check the value for '+key+'. Enter just the value, without a semicolon.';
      input.setAttribute('aria-invalid','true');
      return;
    }
    input.removeAttribute('aria-invalid');
    const next=rewriteDeclaration(style.value,key,value);
    if (next!==style.value) {
      if (!continuous) _undoPending=false;
      style.write(next);
    }
    status.textContent=value ? 'Applied '+key+'.' : 'Removed '+key+'.';
    if (!value) input.focus();
  }
  input.onkeydown=event=>{
    if (event.key==='Enter') {event.preventDefault(); apply(input.value.trim());}
  };
  input.oninput=()=>{status.textContent='';input.removeAttribute('aria-invalid');};
  search.onkeydown=event=>{
    if (event.key==='ArrowDown' && !event.altKey && !event.ctrlKey && !event.metaKey && !results.hidden && results.firstElementChild) {
      event.preventDefault();
      results.firstElementChild.focus();
    }
  };
  search.oninput=()=>{limit=6; groups.value=search.value?'all':'suggested'; list();};
  groups.onchange=()=>{limit=6; search.value=''; list();};
  box.ontoggle=()=>{if (box.open && !box.currentProperty) list();};
  box.snapshot=()=>({group:groups.value,term:search.value,property:box.currentProperty,limit,variable:name.value});
  box.restore=state=>{
    groups.value=state.group;
    name.value=state.variable;
    search.value=state.term;
    limit=state.limit;
    if (state.property) select(state.property,false);
  };
  return {sync(next) {
    parsed=next;
    if (box.currentProperty) update();
    else if (box.open) list();
  }};
}
