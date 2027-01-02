// Lessons are local UI state. Reading a hint never inserts or rewrites project code.
const learning = (() => {
  const toggle=document.getElementById('learn-toggle');
  const tips=document.getElementById('learn-tips');
  const term=document.getElementById('learn-term');
  const meaning=document.getElementById('learn-meaning');
  const action=document.getElementById('learn-action');
  const props=document.getElementById('props-panel');
  const search=document.getElementById('element-search');
  const elements={
    html:'The root of your document. Set lang so screen readers can pronounce the words correctly.',
    head:'The page’s settings live here. Give the browser tab a title and link your stylesheets.',
    title:'Give the browser tab a name you’d recognize among twenty open tabs.',
    meta:'Describe this page to the browser. The viewport setting helps it fit a phone.',
    body:'Everything visitors see on the page starts here. Try a heading and a paragraph.',
    main:'Put the main content here so visitors can skip repeated navigation.',
    link:'Connect another file, like a CSS stylesheet, to this page with href.',
    style:'CSS here applies to this page. A linked stylesheet can style many pages.',
    script:'JavaScript adds behavior. A script can respond to clicks and change the page.',
    h1:'What is this page about? Give it a main heading. Change the size with CSS.',
    h2:'Name a major section of the page. A list of these headings should read like an outline.',
    p:'One paragraph, one idea. Use CSS margin to change the space between paragraphs.',
    a:'Take someone somewhere. The text says where, and href holds the address.',
    button:'Do something here, like opening a menu. Use a link to go to another page.',
    span:'Pick out a few words to style without starting a new line.',
    strong:'Mark important words. Browsers usually show them in bold.',
    em:'Stress a word, like changing your voice when reading aloud.',
    blockquote:'Set apart a quotation from another source. Credit the author outside the quote.',
    pre:'Keep spaces and line breaks exactly where you put them. Perfect for ASCII art.',
    code:'Mark a piece of computer code. Pair it with <pre> to keep indentation.',
    br:'Start a new line in a poem or address. Use paragraphs for separate ideas.',
    hr:'Mark a change of topic. Browsers usually draw a horizontal line.',
    grid:'A grid is a regular div with display: grid. Drag the lines in Preview to change the CSS.',
    div:'Group elements so you can style or arrange them together. Try Display → flex.',
    section:'Group related content under a heading. Put a heading and a paragraph inside.',
    article:'A story, review or post that makes sense on its own, even outside this page.',
    header:'Introduce a page or article. A site logo and navigation often go here.',
    nav:'Group important links into a menu people can find with a screen reader.',
    aside:'Add related information, like a side note that can stand on its own.',
    footer:'Finish a page or article with credits, contact details or related links.',
    details:'Make a question that opens to show an answer. The browser handles the click.',
    summary:'Give a disclosure a label that tells people what they’ll find inside.',
    ul:'Group items when their order doesn’t matter, like a shopping list.',
    ol:'Number items when order matters, like the steps in a recipe.',
    li:'One item in a list. Nest it inside <ul> or <ol>.',
    table:'Compare data in rows and columns. Use CSS grid for page layout.',
    th:'Name a row or column so readers know what the cells refer to.',
    td:'One data cell inside a table row.',
    tr:'One row of heading or data cells in a table.',
    img:'Show a picture. Set src to its address and alt to its meaning. Use empty alt for decoration.',
    svg:'Draw with coordinates. The viewBox sets the drawing space. Change aria-label to describe what your picture means.',
    circle:'Start at (cx, cy). Try doubling r. The center stays put as the circle grows.',
    rect:'x and y place the top left corner. Raise rx to round the corners.',
    ellipse:'Try setting rx and ry to the same number. What shape do you get?',
    line:'Join two points. Set y1 and y2 to the same number to make a horizontal line.',
    path:'Read d like directions. M moves your pen, L connects the next points and Z closes the shape.',
    g:'Group shapes to move or style them together. Try transform="translate(10 5)".',
    meter:'Show a measurement. Change value and watch the browser compare it with low, high and optimum.',
    progress:'Show how much of a task is done. Clear value to see what happens when the finish time is unknown.',
    figure:'Keep an illustration or photo with its caption.',
    figcaption:'Give the figure a visible caption. The image still needs its own alt attribute.',
    video:'Play a movie. Add controls and captions so more people can use it.',
    audio:'Play a recording. Include a transcript for people who can’t hear it.',
    form:'Collect answers. Each field needs a name, and action says where to send the answers.',
    label:'Tell people what to enter. Match for to the input’s id so the label is clickable.',
    range:'Drag the slider in Preview to set its starting value. Min and max set the bounds. Step sets the size of each jump.',
    input:'Ask for one value. Try type="email" to bring up an email keyboard on phones.',
    textarea:'Give people room to write a message across several lines.',
    select:'Offer a dropdown of choices. Put an <option> inside for each choice.',
    option:'One choice in a dropdown. Its value is what the form sends.',
    fieldset:'Keep related form fields together. A <legend> names the group.'
  };
  for (let i=3;i<=6;i++) elements['h'+i]='A subheading inside an h'+(i-1)+' topic. Choose the level for the outline, then style it with CSS.';
  for (const [key,[,,lesson]] of Object.entries(elementExamples)) elements[key]=lesson;
  const aliases={
    dialog:'popup window modal',popover:'popup hint tooltip',math:'equation mathml',kbd:'key keystroke shortcut',datalist:'autocomplete suggestions',flex:'responsive layout flexbox',columns:'layout newspaper magazine',ruby:'language pronunciation',
    h1:'title main headline big text',h2:'subtitle subheading',p:'body copy writing',a:'url hyperlink visit',
    img:'photo picture logo',svg:'draw drawing vector pen pencil path circle ellipse rectangle line shape icon logo',
    grid:'columns rows tracks layout container',progress:'loading completion bar',meter:'gauge level battery',nav:'menu links',div:'box wrapper group layout',button:'click action',
    details:'accordion faq show hide',input:'field checkbox radio',textarea:'message long answer',
    select:'dropdown drop down choices',ul:'bullets',ol:'steps',hr:'line separator',pre:'ascii art',
    form:'contact signup',header:'top banner',footer:'bottom credits',strong:'bold',em:'italic'
  };
  const attributes={
    viewBox:'Four numbers set the left edge, top edge, width and height in SVG units. Try halving the last two to zoom in.',
    cx:'The horizontal center. Increase cx to move right.',
    cy:'The vertical center. Increase cy to move down.',
    r:'Radius is the distance from the center to the edge. A circle is twice as wide as its radius.',
    d:'M starts at a point. L draws straight lines through pairs of x and y coordinates. Try adding Z to close the path.',
    fill:'Paint the inside. Try a color name, a hex value or none.',
    stroke:'Paint the outline. Try currentColor to match the surrounding text.',
    'stroke-width':'Set the thickness of the outline in SVG units.',
    href:'Where the link goes. Try #about to jump to an element with id="about".',
    src:'Where to find this file. A relative path starts from the current document.',
    alt:'What would someone miss if the image disappeared? Put that meaning here.',
    id:'A unique name on this page. CSS can find it with # and links can jump to it.',
    class:'Give several elements a shared name. A dot before that name selects them in CSS.',
    'aria-label':'Give a control an accessible name when a visible label isn’t available.',
    style:'These CSS declarations apply to this one element. A class can share them.'
  };
  const css={
    color:'Change the text color. Check it against the background so the words stay readable.',
    'background-color':'Paint the space behind the content, including its padding.',
    'font-size':'Set the size of the letters. Try 1.5rem for one and a half times the root font size.',
    'font-weight':'Change how heavy the letters look. Try 400 for regular and 700 for bold.',
    'text-align':'Line up text inside its box. The box itself stays put.',
    'line-height':'Set the distance between lines. Try 1.5 to follow the text size.',
    width:'How wide can this be? Try 50% and resize Preview to see it follow its container.',
    height:'Fixing the height can squeeze longer text. Try min-height to leave room to grow.',
    'min-height':'Give the box a starting height. More content can still make it taller.',
    'max-width':'Limit how wide a box grows. Try 60ch to keep long lines readable.',
    padding:'Space inside a box. Add a background color to see where the padding ends.',
    margin:'Space outside a box. Try changing the gap between two paragraphs.',
    display:'Try flex to arrange children along one axis or grid to work in rows and columns.',
    gap:'Set the space between items inside a flex or grid layout.',
    'flex-direction':'Choose row for side by side or column for a vertical stack.',
    'justify-content':'In flex layouts this distributes extra space along the main axis.',
    'align-items':'In flex layouts this aligns the children across the main axis.',
    'grid-template-rows':'Each value sizes one row. Try 80px 120px or let auto fit the contents.',
    'grid-column':'Try 1 / -1 to stretch from the first column line to the last.',
    'grid-row':'Try span 2 to take up two rows.',
    'grid-template-columns':'Try 1fr 2fr. The second column gets twice the share of free space.',
    'border-radius':'Round the corners. Try 50% on a square to make a circle.',
    translate:'First comes the horizontal distance, then the vertical. Positive numbers move right and down.',
    rotate:'A full turn is 360deg. Try a negative angle to turn the other way.',
    scale:'1 is the original size. Try 0.5 to shrink it by half.',
    'animation-name':'This connects an element to an @keyframes rule of the same name.',
    'animation-duration':'How long one pass takes. Try 2s or 500ms.',
    'animation-timing-function':'Choose how the speed changes between frames. Linear keeps it constant.',
    filter:'Change how the element looks. Try invert(1) to flip the colors.',
    opacity:'Fade the whole element, including its children. At 0 it can still receive clicks.'
  };
  const js={
    querySelector:'Find the first element that matches a CSS selector. A missing match gives you null.',
    getElementById:'Look up one element by its unique id. Leave off the # here.',
    addEventListener:'Listen for an event like a click. The browser calls your function when it happens.',
    textContent:'Read or replace the words inside an element. Setting this also replaces any child elements.',
    classList:'Add, remove or toggle a class. Let CSS decide what changes on screen.',
    const:'Name a value you won’t reassign. You can still change properties of an object it points to.',
    let:'Name a value you plan to change, like a click count.',
    function:'Give a set of instructions a name, then call it whenever you need them.'
  };
  function matches(button,term) {
    const tag=button.dataset.tag;
    const words=[button.textContent,button.parentElement.dataset.category,tag,aliases[tag],elements[tag]].join(' ').toLowerCase();
    return term.split(/\s+/).every(word=>words.includes(word));
  }
  function show(subject,label,description,link,go) {
    term.dataset.subject=subject;
    if (term.textContent!==label) term.textContent=label;
    if (meaning.textContent!==description) {
      meaning.textContent=description;
      tips.scrollTop=0;
    }
    action.hidden=!go;
    action.textContent=link || '';
    action.onclick=go || null;
  }
  function openLayers() {
    setWorkspacePanels('layers',STATE.currentMode);
    if (isMobile()) switchMobileTab('add');
    else if (workspace.classList.contains('panel-left-collapsed')) toggleBuilderPanel('left',false);
  }
  function findElement(tag,placement) {
    browseElements(placement);
    const button=palette.querySelector('[data-tag="'+tag+'"]');
    button.closest('details').open=true;
    button.focus();
    button.scrollIntoView({block:'nearest'});
  }
  function findHeading() { findElement('h1','page'); }
  function layers() {
    openLayers();
    const target=currentLayer() || layerNodes.find(row=>row.block?.id===STATE.selectedBlockId) || layerNodes[0];
    if (!target) return document.getElementById('left-tab-layout').focus();
    for (let node=target.parent;node;node=node.parent) foldedLayers.delete(node.id);
    renderHTMLLayers();
    focusLayer(target.id);
  }
  function explainTag(tag,selected=false) {
    if (tag==='grid' || tag==='flex') return show('css','display: '+tag,elements[tag]);
    if (tag==='variables') return explainCSS('--accent');
    if (tag==='columns') return show('css','columns',elements.columns);
    if (tag==='popover') return show('html','popover',elements.popover);
    if (tag.includes('-') && !Object.hasOwn(elementExamples,tag)) {
      return show('html','<'+tag+'>','A custom tag can hold HTML and take styles. JavaScript registers its behavior with customElements.define().','Try a counter',()=>document.getElementById('learn-lab').openLesson('custom'));
    }
    if (tag.startsWith('input-') && Object.hasOwn(elementExamples,tag)) return show('html','<input type="'+tag.slice(6)+'">',elements[tag]);
    const tip=Object.hasOwn(elements,tag) ? elements[tag] : 'An HTML element. Its opening tag can hold attributes that describe it.';
    const label='<'+tag+'>';
    if (!selected) return show('html',label,tip);
    const entry=currentLayer();
    if (entry && ['section','div','main'].includes(tag) && !entry.children.length && !layerText(entry.node)) {
      return show('html',label,tip,'Find a heading',()=>findElement('h1','inside'));
    }
    if (entry && tag==='h1') {
      const text=props.querySelector('[data-layer-text]');
      if (text && (!text.value.trim() || text.value==='Heading 1')) {
        return show('html',label,tip,'Name this heading',()=>{ text.focus(); text.select(); });
      }
      if (!layerNodes.some(row=>row.node.tag==='p')) return show('html',label,tip,'Find a paragraph',()=>findElement('p','after'));
    }
    show('html',label,tip,'Find in Layers',layers);
  }
  function explainCSS(key,value) {
    const label=value && value.length<=16 ? key+': '+value : key;
    if (key?.startsWith('--') || value?.includes('var(')) {
      return show('css',label,'Define a value with --accent. Read it with var(--accent, navy). Navy is the fallback if the variable is missing.','Try variables',()=>document.getElementById('learn-lab').openLesson('variables'));
    }
    show('css',label || 'CSS',Object.hasOwn(css,key) ? css[key] : cssExamples.get(key)?.tip ||
      'A selector picks what to style. Inside the braces, each declaration pairs a property with a value.');
  }
  // Parse only when the source changes. Use offsets, including embedded CSS
  // and JavaScript, so a word in a comment is never mistaken for a tag.
  const languages={html:EditorKit.html(),css:EditorKit.css(),js:EditorKit.js()};
  let parsed,documentKey;
  function codeTip(live) {
    const file=currentFile;
    if (!file && !live) return;
    const ext=live?.language || codeSlice?.language || file.path.split('.').pop().toLowerCase();
    const state=live?.state || sourceEditor.state;
    if (!Object.hasOwn(languages,ext) || !state) return show('',file.path,'This file travels with your website. Its path is how your pages find it.');
    const {doc,selection}=state;
    if (live?.property) return explainCSS(live.property);
    if (!live && !document.getElementById('link-page-file').hidden) return show('',file.path,'Choose “Link to page” so this page can use the file. Each page decides which files to load.');
    let syntax;
    if (doc.length<120000) {
      if (documentKey!==doc) {
        parsed=languages[ext].language.parser.parse(doc.toString());
        documentKey=doc;
      }
      const at=selection.main.from;
      syntax=parsed.resolveInner(at,at===doc.length?-1:1);
    }
    const read=n=>doc.sliceString(n.from,n.to);
    for (let n=syntax;n;n=n.parent) {
      if (/Comment/.test(n.name)) return show('','Comment','A note to yourself or another person reading this file. The browser skips it.');
      if (n.name==='Declaration') return explainCSS(read(n.firstChild));
      if (n.name==='KeyframesStatement') return explainFrames();
      if (n.name==='StyleSheet') return explainCSS();
      if (n.name==='Script') {
        const word=syntax.to-syntax.from<32 ? read(syntax) : '';
        return show('js',Object.hasOwn(js,word) ? word : 'JavaScript',Object.hasOwn(js,word) ? js[word] : 'Make the page respond to people. Choose Run JS to test a script you trust in Preview.');
      }
      if (n.name==='Attribute') {
        const key=read(n.firstChild);
        return show('html',key,Object.hasOwn(attributes,key) ? attributes[key] : 'An attribute gives the browser another detail about this element.');
      }
      if (n.name==='Element') {
        const name=n.firstChild?.getChild('TagName');
        if (name) return explainTag(read(name).toLowerCase());
      }
    }
    if (ext==='css') return explainCSS();
    if (ext==='js') return show('js','JavaScript','Respond to a click or change the page. Use Properties to set up a click action.');
    show('html','HTML','Give the page structure. Put a heading inside <body> or choose one in Elements.','Find a heading',findHeading);
  }
  function explainFrames() {
    show('css','@keyframes','From is 0% and to is 100%. Try adding a stop at 50% and dragging the element there.');
  }
  function visualTip() {
    if (builderSelection.layerGroup) return show('html','Layers','Deleting a parent removes its children too. Undo restores the whole selection in one step.');
    if (builderSelection.fileGroup) return show('','Files','Deleting a file can break links to it. Check your links in Preview after making a change.');
    const focused=document.activeElement;
    if (props.contains(focused)) {
      const browsing=focused.dataset.property || focused.closest('.css-browser')?.currentProperty;
      if (browsing) return explainCSS(browsing);
      const row=focused.closest('[data-css-property]');
      if (row) return explainCSS(row.dataset.cssProperty,row.dataset.cssProperty==='translate' ? '' : row.querySelector('.input')?.value);
      const attr=focused.closest('label')?.firstChild?.textContent.trim();
      if (attr && Object.hasOwn(attributes,attr)) return show('html',attr,attributes[attr]);
    }
    if (animationEditor.active) return explainFrames();
    if (gridEditor.active) return show('css','display: grid','Each child gets a cell. One fr is one share of the free space. Try 1fr 2fr in Columns.','Find in Layers',layers);
    if (props.querySelector('.grid-item')) return show('css','Grid item','Use Column and Row to place this item. Try span 2 to take up two columns.');
    const entry=currentLayer();
    if (entry?.node.attrs.style?.includes('--')) {
      for (const [key,decl] of authoredDeclarations(entry.node.attrs.style)) {
        if (key.startsWith('--') || decl.value.includes('var(')) return explainCSS(key,decl.value);
      }
    }
    if (entry?.node.tag==='input' && elements['input-'+entry.node.attrs.type]) return explainTag('input-'+entry.node.attrs.type);
    if (entry?.node.tag==='input' && entry.node.attrs.type==='range') return show('html','<input type="range">',elements.range);
    if (entry) return explainTag(entry.node.tag,true);
    const file=siteFiles?.get(propertyPath);
    if (file?.path.endsWith('.css')) return explainCSS();
    if (file?.path.endsWith('.js')) return show('js','JavaScript','Make a button do something. Link this file to your page and open “Add a click action”.');
    const block=findBlockById(STATE.selectedBlockId);
    if (block) {
      const root=layerNodes.find(row=>row.block===block);
      if (root) return explainTag(root.node.tag,true);
    }
    if (!layerNodes.length) return show('','Start small.','Give your page a main heading, then add a paragraph underneath.','Find a heading',findHeading);
    show('html','DOM','Layers shows the tree the browser builds from HTML. Inside a section, headings and paragraphs are its children.','Explore Layers',layers);
  }
  let timer;
  function refresh() {
    if (tips.hidden) return;
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if (tips.hidden || !STATE.currentProjectId) return;
      const live=liveSource.focused();
      if (live || STATE.currentMode==='code') codeTip(live);
      else visualTip();
    },60);
  }
  function start(enabled) {
    if (enabled!=null) {
      try { LS.set('learning',enabled); } catch { toast('Learning preference changed for this session.'); }
    }
    toggle.checked=enabled ?? LS.get('learning')===true;
    tips.hidden=!toggle.checked || isComponentEditor();
    workspace.classList.toggle('learning',!tips.hidden);
    search.placeholder=tips.hidden?'Find an element':'Try “photo” or “menu”';
    for (const button of palette.querySelectorAll('[data-tag]')) {
      if (tips.hidden) button.removeAttribute('title');
      else button.title=elements[button.dataset.tag] || '';
    }
    parsed=documentKey=null;
    refresh();
  }
  toggle.onchange=()=>start(toggle.checked);
  props.addEventListener('focusin',refresh);
  const palette=document.getElementById('element-list');
  props.addEventListener('input',refresh);
  props.addEventListener('focusout',refresh);
  palette.addEventListener('focusin',event=>{
    const tag=event.target.closest('[data-tag]')?.dataset.tag;
    if (tag && !tips.hidden) { clearTimeout(timer); explainTag(tag); }
  });
  palette.addEventListener('focusout',refresh);
  return {start,refresh,matches};
})();


// Runs inside an opaque sandbox. Only text snapshots come back to the editor.
function runLearningExample(source,run,nonce) {
  const send=message=>parent.postMessage({run,...message},'*');
  addEventListener('error',event=>send({error:event.message}));
  const style=document.createElement('style');
  style.textContent=source.css;
  document.head.append(style);
  document.body.innerHTML=source.html;
  let queued=false,trigger,lastTrigger;
  // Associate synchronous DOM changes with the event that preceded them.
  // Don't evaluate a learner's script or read the iframe from the host.
  for (const type of ['click','focus','pointerenter','keydown']) {
    document.addEventListener(type,event=>{
      if (!event.isTrusted || event.target.localName!=='button') return;
      trigger=type;
      setTimeout(()=>{ if (trigger===type) trigger=null; },0);
    },true);
  }
  function snapshot() {
    if (trigger) lastTrigger=trigger;
    if (queued) return;
    queued=true;
    requestAnimationFrame(()=>{
      queued=false;
      send({event:lastTrigger,html:document.body.innerHTML.slice(0,16000)});
      lastTrigger=null;
    });
  }
  new MutationObserver(snapshot).observe(document.body,{subtree:true,attributes:true,childList:true,characterData:true});
  snapshot();
  const script=document.createElement('script');
  script.nonce=nonce;
  script.textContent=source.js;
  document.head.append(script);
}

(() => {
  const lab=document.getElementById('learn-lab');
  const frame=lab.querySelector('iframe');
  const output=document.getElementById('lab-dom');
  const status=document.getElementById('lab-status');
  const tabs=[...lab.querySelectorAll('[data-lang]')];
  const example={
    html:`<p aria-live="polite">What is the DOM?</p>
<button>Show Answer</button>`,
    css:`body {
  margin: 0;
  font: 1rem/1.4 monospace;
}

p {
  color: blue;
  margin: 0 0 0.5rem;
}

button {
  font: inherit;
  cursor: pointer;
}`,
    js:`const message = document.querySelector("p");
const button = document.querySelector("button");
const question = message.textContent;
const answer = "The Document Object Model is a tree of objects the browser builds from HTML.";

button.addEventListener("click", () => {
  const showAnswer = message.textContent === question;
  message.textContent = showAnswer ? answer : question;
  button.textContent = showAnswer ? "Show Question" : "Show Answer";
});`
  };
  const instructions={
    html:'Edit the question, then hit Run.',
    css:'Change blue to purple, then choose Run.',
    js:'Edit the answer. Choose Run, then Show Answer.'
  };
  const lessons={
    dom:{example,instructions,first:'html',title:frame.title},
    variables:{
      title:'One variable, two styles',first:'css',
      intro:'Change one color. Watch the heading and highlight change together.',
      instructions:{
        html:'Two elements share a value in CSS. They can still use it in different ways.',
        css:'Children inherit --accent. Remove it to see the fallback.',
        js:'CSS handles this by itself. Try changing the fallback color in CSS.'
      },
      example:{
        html:'<h2>One color, two jobs.</h2>\n<mark>Same color.</mark>',
        css:`:root {
  --accent: #184bc4;
}

h2 {
  color: var(--accent, purple);
  margin: 0 0 0.5rem;
}

mark {
  background: var(--accent, purple);
  color: white;
  padding: 0.25rem;
}`,
        js:''
      }
    },
    custom:{
      title:'Independent tap counters',first:'html',
      intro:'Try both counters. Each copy of <tap-count> keeps its own score.',
      instructions:{
        html:'A custom tag needs a hyphen. Compare Skip JavaScript with Run.',
        css:'Style the buttons inside each <tap-count>. Change --ink, then Run.',
        js:'define() connects the tag to a class. Try count += 5 and Run. Copy JS for a linked script file.'
      },
      example:{
        html:'<tap-count>Home</tap-count>\n<tap-count>Away</tap-count>',
        css:`tap-count {
  --ink: navy;
}

tap-count button {
  color: var(--ink);
  font: bold 1rem monospace;
  padding: 0.6rem;
}`,
        js:`class TapCount extends HTMLElement {
  connectedCallback() {
    if (this.querySelector("button")) return;

    const label = this.textContent;
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-live", "polite");
    let count = 0;

    function render() {
      button.textContent = label + " " + count;
    }

    button.addEventListener("click", () => {
      count += 1;
      render();
    });

    render();
    this.replaceChildren(button);
  }
}

customElements.define("tap-count", TapCount);`
      }
    }
  };
  const picker=document.getElementById('lab-lesson');
  const intro=document.getElementById('lab-intro');
  const originalIntro=[...intro.childNodes];
  const plain=document.getElementById('lab-plain');
  const copy=document.getElementById('lab-copy');
  copy.onclick=()=>copyBuilderText(drafts.js,'JavaScript');
  const accent=document.getElementById('lab-accent');
  const color=accent.querySelector('input');
  const fallback=accent.querySelector('button');
  let lesson=lessons.dom;
  let drafts=lesson.drafts={...example};
  const editors=new Map();
  let active='html', run=0;
  const controls=document.getElementById('lab-interaction');
  const listen=document.getElementById('lab-event');
  const answer=document.getElementById('lab-answer');
  const trace=document.getElementById('lab-trace');
  const tips={
    click:'Run, then click the button or press Enter on it.',
    focus:'Run, then Tab to the button to focus it.',
    pointerenter:'Run, then move the pointer onto the button.',
    keydown:'Run, then press a key while the button has focus.'
  };
  function interaction() {
    controls.hidden=true;
    accent.hidden=true;
    if (active==='css' && lesson===lessons.variables) {
      const rule=styleRuleRanges(drafts.css).find(r=>r.selector===':root');
      if (!rule) return;
      const body=drafts.css.slice(rule.from,rule.to);
      const decl=authoredDeclarations(body).get('--accent');
      const hex=swatchValue(decl?.value);
      accent.hidden=false;
      if (hex) color.value=hex;
      color.disabled=!!decl && !hex;
      fallback.textContent=decl?'Try the fallback':'Restore --accent';
      const change=value=>{
        drafts.css=patchSource(drafts.css,[{...rule,value:rewriteDeclaration(body,'--accent',value)}]);
        editors.get('css').editor.reflect(drafts.css);
        interaction();
        preview(false);
        if (drafts.js.trim()) status.textContent='CSS preview. Choose Run to include JavaScript.';
      };
      color.oninput=()=>change(color.value);
      fallback.onclick=()=>change(decl?'':color.value);
      return;
    }
    if (active!=='js' || lesson!==lessons.dom) return;
    const values=scriptValues(drafts.js);
    const events=values.filter(setting=>setting.event);
    const answers=values.filter(setting=>setting.label==='answer' && typeof setting.value==='string');
    const event=events.length===1 && Object.hasOwn(tips,events[0].value) && events[0];
    const text=answers.length===1 && answers[0];
    if (!event && !text) return;
    controls.hidden=false;
    document.getElementById('lab-tip').textContent=event ? tips[event.value] : instructions.js;
    for (const [input,setting] of [[listen,event],[answer,text]]) {
      input.parentElement.hidden=!setting;
      if (!setting) continue;
      if (input!==document.activeElement) input.value=setting.value;
      input.oninput=()=>{
        const value=JSON.stringify(input.value).replaceAll('<','\\u003c');
        drafts.js=patchSource(drafts.js,[{...setting,value}]);
        editors.get('js').editor.reflect(drafts.js);
        status.textContent='Choose Run to preview your changes.';
        interaction();
      };
    }
  }
  function choose(key) {
    active=key;
    for (const tab of tabs) {
      const name=tab.dataset.lang;
      tab.setAttribute('aria-pressed',String(name===key));
      if (!editors.has(name)) {
        const pane=document.createElement('div');
        document.getElementById('lab-code').append(pane);
        const editor=compactCodeEditor(pane,name,drafts[name],{
          'aria-label':'Practice '+tab.textContent,'aria-describedby':'lab-tip','data-view-only':''
        },value=>{
          drafts[name]=value;
          if (name===active) interaction();
          status.textContent='Choose Run to preview your changes.';
        });
        editors.set(name,{pane,editor});
      }
      editors.get(name).pane.hidden=name!==key;
    }
    document.getElementById('lab-tip').textContent=lesson.instructions[key];
    interaction();
  }
  const edited=()=>tabs.some(tab=>drafts[tab.dataset.lang]!==lesson.example[tab.dataset.lang]);
  let previous;
  function showDOM(html) {
    if (previous===html) return;
    if (previous===undefined) output.textContent=html;
    else {
      // Highlight text changes separately so unchanged tags stay legible.
      // Never parse the frame's markup in the parent document.
      const before=previous.split('\n'),after=html.split('\n');
      const fragment=document.createDocumentFragment();
      after.forEach((line,i)=>{
        if (i) fragment.append('\n');
        const old=before[i] || '';
        if (old===line) return fragment.append(line);
        let start=0,end=0;
        const limit=Math.min(old.length,line.length);
        while (start<limit && old[start]===line[start]) start++;
        while (end<limit-start && old.at(-1-end)===line.at(-1-end)) end++;
        const mark=document.createElement('mark');
        mark.textContent=line.slice(start,line.length-end);
        fragment.append(line.slice(0,start),mark,line.slice(line.length-end));
      });
      output.replaceChildren(fragment);
      if (!status.textContent) status.textContent='DOM updated. Source unchanged.';
    }
    previous=html;
  }
  function preview(withScript=true) {
    previous=undefined;
    trace.textContent='';
    status.textContent='';
    const nonce=crypto.getRandomValues(new Uint32Array(4)).join('');
    const policy="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; script-src 'nonce-"+nonce+"'";
    const data=JSON.stringify(withScript ? drafts : {...drafts,js:''}).replaceAll('<','\\u003c');
    frame.srcdoc='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'"></head>'+
      '<body><script nonce="'+nonce+'">('+runLearningExample.toString()+')('+data+','+(++run)+',"'+nonce+'")<\/script></body></html>';
    output.textContent='';
  }
  window.addEventListener('message',event=>{
    if (!lab.open || event.source!==frame.contentWindow || event.data?.run!==run) return;
    if (typeof event.data.html==='string') {
      const type=event.data.event;
      if (typeof type==='string' && Object.hasOwn(tips,type)) {
        trace.textContent='· button · '+type;
        if (active==='js' && !controls.hidden && !listen.parentElement.hidden && listen.value===type &&
            !status.textContent.startsWith('Choose Run')) {
          const listener=scriptValues(drafts.js).find(setting=>setting.event);
          if (listener) editors.get('js').editor.select(listener.from,listener.to);
        }
      }
      showDOM(event.data.html.slice(0,16000));
    }
    if (typeof event.data.error==='string') status.textContent='Check your JavaScript. '+event.data.error.slice(0,300);
  });
  function clearEditors() {
    for (const {pane,editor} of editors.values()) { editor.destroy(); pane.remove(); }
    editors.clear();
  }
  function switchLesson() {
    lesson.active=active;
    lab.dataset.lesson=picker.value;
    lesson=lessons[picker.value];
    drafts=lesson.drafts ??= {...lesson.example};
    clearEditors();
    frame.title=lesson.title;
    copy.hidden=plain.hidden=lesson!==lessons.custom;
    intro.replaceChildren(...(lesson===lessons.dom ? originalIntro : [lesson.intro]));
    choose(lesson.active || lesson.first);
    if (edited()) {
      // Switching lessons must never run a saved user script.
      run++;
      frame.removeAttribute('srcdoc');
      output.textContent=trace.textContent='';
      status.textContent='Choose Run to preview your changes.';
    } else preview();
  }
  picker.onchange=switchLesson;
  plain.onclick=()=>{
    preview(false);
    status.textContent='Original tags. Choose Run to register the element.';
  };
  function openPlayground(name) {
    document.querySelectorAll('#toasts .success').forEach(toast=>toast.remove());
    if (name) picker.value=name;
    openModal(lab.id);
    switchLesson();
    picker.focus();
  }
  document.getElementById('learn-play').onclick=()=>openPlayground();
  lab.openLesson=openPlayground;
  for (const tab of tabs) tab.onclick=()=>choose(tab.dataset.lang);
  document.getElementById('lab-run').onclick=()=>{
    preview();
    if (isMobile()) frame.scrollIntoView({block:'center'});
  };
  document.getElementById('lab-close').onclick=()=>lab.close();
  document.getElementById('lab-reset').onclick=()=>{
    if (edited() &&
        !confirm('Reset HTML, CSS and JavaScript in the playground? Your website will stay as it is.')) return;
    Object.assign(drafts,lesson.example);
    interaction();
    for (const [name,{editor}] of editors) editor.value=drafts[name];
    preview();
  };
  lab.addEventListener('close',()=>{
    run++;
    trace.textContent='';
    frame.removeAttribute('srcdoc');
    clearEditors();
  });
})();
