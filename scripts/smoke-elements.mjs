// Run against the local package with Chrome or WEBKIT=1. No real projects.
import assert from 'node:assert/strict';
import {codeInput} from './section-editor-test.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
const errors=[];
async function setup({fw=false,phone=false}={}) {
  const p=await browser.newPage({viewport:phone ? {width:320,height:640} : {width:1440,height:900},
    reducedMotion:'reduce',hasTouch:phone,isMobile:phone});
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  p.setDefaultTimeout(5000);
  await p.goto('http://127.0.0.1:8873/build/');
  await p.getByRole('button',{name:'Create New Website'}).click();
  if (fw) {
    await p.getByText('FW starter',{exact:true}).click();
    await p.getByText('Start from scratch',{exact:true}).click();
  } else await p.click('#setup-create-button');
  const box=p.locator('#props-panel .css-browser');
  const open=()=>box.locator('summary').click();
  const choose=key=>box.locator('[data-property="'+key+'"]').click();
  const action=name=>box.getByRole('button',{name,exact:true}).click();
  const add=async (key,position='page')=>{
    if (position) await p.selectOption('#element-position',position);
    await p.click('#element-list [data-tag="'+key+'"]');
  };
  const field=box.locator('.css-experiment').getByRole('textbox');
  const html=()=>p.evaluate(()=>publicSiteFiles(_projectData).get('index.html').content);
  const live=codeInput(p,p.locator('#live-editor .cm-content'));
  return {p,box,open,add,choose,action,field,html,live};
}
try {
  {
    const {p,add,html}=await setup();
    const stats=await p.evaluate(()=>{
      const keys=Object.keys(elementNames);
      const missing=keys.filter(key=>!htmlTree(paletteMarkup(key,elementNames[key])).nodes.some(n=>n.tag===paletteTag(key)));
      return [keys.length,new Set(keys.map(paletteTag)).size,cssExamples.size,propertyNames().length,missing];
    });
    assert.deepEqual(stats[4],[]);
    assert.ok(stats[1]>=99 && stats[2]>=90 && stats[3]>250);
    console.log('PASS '+stats[0]+' examples, '+stats[1]+' distinct tags, '+stats[2]+' CSS lessons, '+stats[3]+' searchable properties');
    await p.fill('#element-search','autocomplete');
    assert.ok(await p.isVisible('[data-tag=datalist]'));
    await p.press('#element-search','ArrowDown');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.tag),'datalist');
    await p.keyboard.press('Enter');
    await p.selectOption('#element-category','Interactive');
    assert.ok(!await p.isVisible('[data-tag=datalist]'));
    await add('popover');
    await add('popover');
    await add('dialog');
    await p.selectOption('#element-category','');
    await add('td');
    assert.equal(await p.evaluate(()=>currentLayer().node.tag),'td');
    await add('th','before');
    await add('table');
    await add('caption','inside');
    await add('summary');
    await add('math');
    await add('area');
    await add('map');
    const source=(await html()).replace(/>\s+</g,'><');
    assert.match(source,/<table><tbody><tr><th scope="col">Heading<\/th><td>Cell/);
    assert.match(source,/<table><caption>Opening hours<\/caption><thead>/);
    assert.match(source,/<details><summary>Show details/);
    assert.match(source,/<math><msup>/);
    await p.click('[onclick="previewProject()"]:visible');
    const frame=p.frameLocator('#full-site-preview iframe');
    assert.deepEqual(await frame.locator('input[list]').evaluate(e=>Array.from(e.list.options,o=>o.value)),['Huntington Beach','Long Beach']);
    const ids=await frame.locator('[id]').evaluateAll(nodes=>nodes.map(n=>n.id));
    assert.equal(ids.length,new Set(ids).size);
    assert.equal(await frame.locator('img[usemap]').evaluateAll(list=>list.every(img=>img.ownerDocument.querySelector(img.useMap)?.name===img.useMap.slice(1))),true);
    await frame.getByRole('button',{name:'Show hint'}).last().click();
    await frame.locator('[popover]:popover-open').waitFor();
    await p.keyboard.press('Escape');
    await frame.locator('[popover]:popover-open').waitFor({state:'hidden'});
    await frame.getByRole('button',{name:'Close'}).click();
    await frame.locator('dialog').waitFor({state:'hidden'});
    await p.close();
    console.log('PASS filtered search, nesting and companion markup, interactive HTML and independent targets in Preview');
  }
  {
    const {p,box,open,add,choose,action,field,html,live}=await setup();
    const frame=p.frameLocator('#source-visual iframe');
    await add('h1');
    const initial=await html();
    await open();
    await choose('letter-spacing');
    assert.equal(await html(),initial);
    await action('See CSS live');
    await live.fill('letter-spacing: 2px /* keep */ !important; color: navy;');
    assert.equal(await field.inputValue(),'2px');
    await field.fill('18px; color: red');
    await field.press('Enter');
    assert.equal(await field.getAttribute('aria-invalid'),'true');
    assert.doesNotMatch(await live.inputValue(),/red/);
    await field.fill('4px');
    await field.press('Enter');
    assert.match(await live.inputValue(),/4px \/\* keep \*\/ !important; color: navy;/);
    await frame.locator('h1').evaluate(e=>new Promise(resolve=>{
      function check() { if (getComputedStyle(e).letterSpacing==='4px') resolve(); else requestAnimationFrame(check); }
      check();
    }),null,{timeout:3000});
    await action('Remove declaration');
    assert.doesNotMatch(await live.inputValue(),/letter-spacing/);
    await p.click('#btn-undo');
    assert.match(await html(),/letter-spacing: 4px/);
    await box.locator('input[type=search]').fill('overscroll-behavior');
    await choose('overscroll-behavior');
    await field.fill('contain');
    await action('Apply');
    assert.match(await html(),/overscroll-behavior: contain/);
    await box.getByLabel('Browse CSS groups').selectOption('used');
    await choose('color');
    assert.equal(await field.inputValue(),'navy');
    await p.click('#live-html');
    await live.fill('<style>h2 {color: navy;}</style><h2>One</h2><h2>Two</h2>');
    await frame.locator('h2').last().click();
    await open();
    await choose('text-shadow');
    assert.match(await box.innerText(),/Shared rule/);
    await action('2px 2px #80cdff');
    assert.match(await html(),/h2 \{color: navy;\s*text-shadow:/);
    assert.doesNotMatch(await html(),/<h2 style=/);
    await p.close();
    console.log('PASS browsing without edits, CSS input, validation, canvas, comments, importance, removal, Undo, search and shared rules');
  }
  for (const fw of [false,true]) {
    const {p,add,open,choose,action,html}=await setup({fw});
    await add('input-checkbox');
    assert.equal(await p.evaluate(()=>currentLayer().node.attrs.type),'checkbox');
    await open();
    await choose('accent-color');
    await action('#0c7546');
    assert.match(await html(),/type="checkbox"[^>]+accent-color: #0c7546/);
    await add('input-radio',null);
    assert.doesNotMatch(await html(),/<label>[^<]*<input[^>]+>\s*<label>/);
    await add('flex');
    await open();
    await choose('flex-direction');
    await action('column');
    assert.match(await html(),/flex-direction: column/);
    await action('All results');
    await choose('gap');
    await action('1rem');
    assert.match(await html(),/gap: 1rem/);
    await p.close();
    console.log('PASS contextual form and flex properties with '+(fw?'FW starter':'Plain HTML'));
  }
  {
    const {p,add,open,choose,action,box,html}=await setup({phone:true});
    await p.click('[data-mob=add]');
    await p.selectOption('#element-category','HTML + CSS');
    await add('grid');
    await p.click('[data-mob=props]');
    await open();
    await choose('grid-template-columns');
    await action('1fr 2fr');
    assert.match(await html(),/grid-template-columns: 1fr 2fr/);
    assert.ok(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await action('All results');
    await box.getByLabel('Browse CSS groups').selectOption('all');
    await action('Show more');
    assert.equal(await box.locator('[data-property]').count(),18);
    await p.close();
    console.log('PASS phone group navigation, grid, CSS values and Show more');
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
