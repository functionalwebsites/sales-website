// Use a disposable project. Run on the locally packaged builder with WEBKIT=1 or Chrome.
import assert from 'node:assert/strict';
import {codeInput} from './section-editor-test.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const errors=[];
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  page.on('pageerror',error=>{errors.push(error.message);console.error(error.stack);});
  const props=page.locator('#props-panel');
  const field=name=>props.getByLabel(name,{exact:true});
  const input=page.locator('#live-editor .cm-content');
  const code=codeInput(page,input);
  const source=code.inputValue;
  const selection=()=>input.evaluate(el=>{
    const {doc,selection}=EditorKit.EditorView.findFromDOM(el).state;
    return doc.sliceString(selection.main.from,selection.main.to);
  });
  const frame=page.frameLocator('#source-visual iframe');
  const caret=(token,offset=1)=>input.evaluate((el,[token,offset])=>{
    const view=EditorKit.EditorView.findFromDOM(el);
    const at=view.state.doc.toString().lastIndexOf(token);
    if (at<0) throw Error('Missing token '+token);
    view.focus();
    view.dispatch({selection:{anchor:at+offset},scrollIntoView:true});
  },[token,offset]);
  const open=path=>page.click('#file-tree [title="'+path+'"]');
  const addFile=async path=>{
    await page.click('#new-file');
    await page.fill('#file-dialog input',path);
    await page.click('#file-dialog [type=submit]');
  };
  const start=async (starter=false)=>{
    await page.goto('http://127.0.0.1:8873/build/');
    await page.getByRole('button',{name:'Create New Website'}).click();
    if (starter) {
      await page.getByText('FW starter',{exact:true}).click();
      await page.getByText('Start from scratch',{exact:true}).click();
    } else await page.click('#setup-create-button');
    await page.click('[data-editor=both]');
  };
  await start();
  await page.click('#element-list [data-tag=section]');
  await page.click('#element-list [data-tag=h1]');
  await field('Heading text').fill('Hello & goodbye');
  assert.match(await source(),/Hello &amp; goodbye/);
  await code.fill((await source()).replace('Hello &amp; goodbye','Home'));
  assert.equal(await field('Heading text').inputValue(),'Home');
  await caret('Home',4);
  await page.keyboard.type(' sweet home');
  assert.equal(await field('Heading text').inputValue(),'Home sweet home');
  await frame.getByText('Home sweet home',{exact:true}).waitFor();
  await frame.locator('h1').dblclick();
  await page.keyboard.type('Canvas typing');
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>layerPage().codeHTML.includes('Canvas typing'));
  assert.match(await source(),/Canvas typing/);
  assert.equal(await field('Heading text').inputValue(),'Canvas typing');
  await page.click('#live-css');
  await code.fill('height: 40px /* keep */ !important; height: 4px; filter: invert(0.4); margin: -5px; font-size: 2.25rem;');
  assert.equal(await field('Height').inputValue(),'40px');
  await field('filter').fill('invert(0.7)');
  await caret('margin');
  assert.equal(await props.locator('[data-live-match]').getAttribute('data-css-property'),'margin');
  await page.locator('#learn-term').filter({hasText:'margin'}).waitFor();
  await field('Margin slider').press('ArrowRight');
  await field('Font size slider').press('ArrowRight');
  assert.match(await source(),/filter: invert\(0.7\); margin: -4px; font-size: 2.26rem/);
  await field('Height slider').evaluate(el=>{
    el.focus();
    for (let height=101;height<=200;height++) {
      el.value=height;
      el.dispatchEvent(new Event('input',{bubbles:true}));
    }
  });
  assert.equal(await field('Height').inputValue(),'200px');
  assert.match(await source(),/^height: 200px \/\* keep \*\/ !important; height: 4px;/);
  await frame.locator('h1').evaluate(el=>new Promise(resolve=>{
    const check=()=>getComputedStyle(el).height==='200px' ? resolve() : requestAnimationFrame(check);
    check();
  }),null,{timeout:3500});
  await page.click('#live-html');
  assert.equal(await source(),await page.evaluate(()=>layerPage().codeHTML));
  assert.match(await source(),/height: 200px/);
  await caret('200px');
  assert.equal(await props.locator('[data-live-match]').getAttribute('data-css-property'),'height');
  await field('Height').focus();
  assert.equal(await selection(),'200px');
  console.log('PASS typing, escaping, inline CSS, precision, 100 consecutive slider inputs and computed preview');

  await code.fill('<style>.tall { height: 180px; }</style><h2>One</h2><h2>Two</h2>');
  await page.click('[data-editor=code]');
  await page.evaluate(()=>sourceEditor.select(sourceEditor.value.indexOf('Two')+1));
  await page.click('[data-editor=both]');
  assert.equal(await field('Heading text').inputValue(),'Two');
  await field('class').fill('tall');
  assert.equal(await field('Height').inputValue(),'180px');
  await caret('tall"');
  assert.equal(await props.locator('[data-live-match] input').getAttribute('data-attribute'),'class');
  await caret('180px');
  assert.equal(await props.locator('[data-live-match]').getAttribute('data-css-property'),'height');
  await page.keyboard.type('5');
  assert.equal(await field('Height').inputValue(),'1580px');
  await code.fill('<p>Before <a href="/path">Middle</a> after.</p>');
  await caret('Middle');
  await field('Text').fill('A & B');
  assert.equal(await source(),'<p>Before <a href="/path">A &amp; B</a> after.</p>');
  // Simulate an imported Windows file. A position near EOF should still
  // resolve to the right tag and selecting its input should keep CRLF intact.
  await page.evaluate(()=>{
    layerPage().codeHTML='\r\n'.repeat(40)+'<p>End</p>';
    clearBuilderSelection();
    renderCanvas();
    renderLayoutList();
    renderProps();
  });
  await caret('End');
  await field('Text').focus();
  assert.equal(await selection(),'End');
  await field('Text').fill('New');
  assert.equal(await page.evaluate(()=>layerPage().codeHTML),'\r\n'.repeat(40)+'<p>New</p>');
  console.log('PASS full editor caret, attribute matching and CSS after a class change');

  const repeated='<style>.same {height:21px;} .same {height:31px;}</style><main>'+ '<p class="same">Repeat</p>'.repeat(100)+'</main>';
  await code.fill(repeated);
  await caret('Repeat');
  await field('Text').fill('Last one');
  const expected=repeated.slice(0,repeated.lastIndexOf('Repeat'))+'Last one</p></main>';
  assert.equal(await source(),expected);
  await page.click('#btn-undo');
  assert.equal(await source(),repeated);
  await page.click('#btn-redo');
  assert.equal(await source(),expected);
  assert.equal(await field('Text').inputValue(),'Last one');
  await field('Style source').selectOption({index:2});
  assert.equal(await source(),'height:31px;');
  await code.fill('height:38px;');
  assert.equal(await field('Height').inputValue(),'38px');
  await field('Height').fill('46px');
  await page.click('#live-html');
  assert.equal(await source(),expected.replace('31px','46px'));
  assert.equal(await frame.locator('p').first().evaluate(el=>getComputedStyle(el).height),'46px');
  console.log('PASS identical siblings, undo and redo, repeated selectors and shared styles');

  await page.click('[data-browser=files]');
  await addFile('screen.css');
  await code.fill('p {color:red;}\n@media screen { p { color: blue; height: 9px; } }');
  await caret('height');
  assert.equal(await props.locator('[data-live-match]').getAttribute('data-css-property'),'height');
  assert.equal(await field('Height').inputValue(),'9px');
  await field('Height').fill('88px');
  const sheet=await source();
  assert.equal(sheet,'p {color:red;}\n@media screen { p { color: blue; height: 88px; } }');
  await field('Style rule').selectOption({index:0});
  assert.equal((await selection()).trim(),'p');
  await addFile('app.js');
  await code.fill("const settings = {label:'Hi', count:2, ok:false};\nconst other = 2 * 4;");
  await field('settings.label').fill('Hi there');
  await field('settings.count').fill('75');
  await field('settings.ok').check();
  assert.equal(await source(),'const settings = {label:"Hi there", count:75, ok:true};\nconst other = 2 * 4;');
  await code.fill((await source()).replace('75','42'));
  assert.equal(await field('settings.count').inputValue(),'42');
  await caret('42');
  assert.equal(await props.locator('[data-live-match] label').textContent(),'settings.count');
  await field('settings.label').focus();
  assert.equal(await selection(),'"Hi there"');
  await open('screen.css');
  assert.equal(await source(),sheet);
  await open('index.html');
  await field('Page title').fill('Heading & title');
  assert.match(await source(),/<title>Heading &amp; title<\/title>/);
  await page.evaluate(()=>saveProject(true));
  await page.reload();
  await page.click('[data-browser=files]');
  await page.locator('[data-editor=code]').click({modifiers:['Shift']});
  await open('app.js');
  assert.equal(await field('settings.count').inputValue(),'42');
  assert.match(await source(),/count:42/);
  console.log('PASS CSS media rules, JS literals, file switching, HTML metadata, save and reload');

  const divider=page.locator('#live-divider');
  await divider.press('ArrowDown');
  assert.equal(await divider.getAttribute('aria-valuenow'),'45');
  await page.evaluate(()=>setBuilderPanelState({rightWidth:720}));
  await page.waitForSelector('#live-divider[aria-orientation=vertical]');
  await page.setViewportSize({width:320,height:655});
  await page.click('[data-mob=props]');
  await page.waitForSelector('#live-divider[aria-orientation=horizontal]');
  await field('settings.count').fill('333');
  assert.match(await source(),/count:333/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
    ['#live-editor','#props-panel'].every(id=>document.querySelector(id).clientHeight>90)));
  await page.evaluate(()=>saveProject(true));
  await page.setViewportSize({width:1440,height:900});
  await start(true);
  await page.click('#element-list [data-tag=h1]');
  await field('Heading text').fill('Original');
  assert.match(await source(),/Original/);
  assert.equal(await input.getAttribute('aria-readonly'),'true');
  assert.equal(await page.evaluate(()=>layerPage().codeHTML),undefined);
  assert.deepEqual(errors,[]);
  console.log('PASS keyboard resize, wide and phone layouts and protected FW starter markup');
} finally { await browser.close(); }
