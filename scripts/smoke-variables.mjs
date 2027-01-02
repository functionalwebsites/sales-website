// Disposable project, local packaged builder. Repeat with WEBKIT=1.
import assert from 'node:assert/strict';
import {codeInput} from './section-editor-test.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const errors=[];
  const page=await browser.newPage({viewport:{width:1366,height:800},reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  await page.goto('http://127.0.0.1:8873/build/');
  await page.getByRole('button',{name:'Create New Website'}).click();
  await page.click('#setup-create-button');
  const source=()=>page.evaluate(()=>layerPage().codeHTML);
  const before=await source();
  const lab=page.locator('#learn-lab');
  const picker=lab.getByLabel('Playground lesson');
  const frame=page.frameLocator('#learn-lab iframe');
  const practice=codeInput(page,lab.locator('.cm-content:visible'));
  const run=()=>page.click('#lab-run');
  const readColor=async (element,expected,prop='color')=>element.evaluate((el,[expected,prop])=>new Promise(resolve=>{
    function check() {
      if (getComputedStyle(el)[prop]===expected) resolve();
      else requestAnimationFrame(check);
    }
    check();
  }),[expected,prop],{timeout:3000});
  const setColor=(locator,newColor)=>locator.evaluate((el,value)=>{
    el.value=value;
    el.dispatchEvent(new Event('input',{bubbles:true}));
  },newColor);
  await page.click('#learn-play');
  for (const key of ['variables','custom']) {
    await picker.selectOption(key);
    await frame.locator(key==='variables'?'mark':'tap-count button').first().waitFor();
    for (const [width,height] of [[1366,768],[375,667],[320,568],[844,390]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.ok(await lab.evaluate(el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1),key+' overflow at '+width);
    }
    await page.setViewportSize({width:1366,height:800});
    if (key==='variables') {
      await setColor(lab.getByLabel('Practice accent color'),'#aa2266');
      assert.match(await practice.inputValue(),/--accent: #aa2266/);
      await frame.locator('mark').waitFor();
      assert.equal(await frame.locator('mark').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(170, 34, 102)');
      await page.click('#lab-accent button');
      await frame.locator('h2').waitFor();
      assert.equal(await frame.locator('h2').evaluate(el=>getComputedStyle(el).color),'rgb(128, 0, 128)');
      assert.doesNotMatch(await practice.inputValue(),/--accent:/);
      await page.click('#lab-accent button');
      assert.match(await practice.inputValue(),/--accent: #aa2266/);
    }
  }
  await frame.getByRole('button',{name:'Home 0'}).click();
  await frame.getByRole('button',{name:'Home 1'}).waitFor();
  await frame.getByRole('button',{name:'Away 0'}).waitFor();
  assert.doesNotMatch(await practice.inputValue(),/<button/);
  // Capture only this page's write, leaving the system clipboard untouched.
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText(text){window.copied=text;}}}));
  await page.click('#lab-copy');
  const script=await page.evaluate(()=>window.copied);
  assert.match(script,/customElements.define/);
  await page.click('#lab-plain');
  await frame.getByText('Home',{exact:true}).waitFor();
  assert.equal(await frame.locator('button').count(),0);
  await page.click('#learn-lab [data-lang=js]');
  await practice.fill((await practice.inputValue()).replace('count += 1','count += 5'));
  await run();
  await frame.getByRole('button',{name:'Away 0'}).click();
  await frame.getByRole('button',{name:'Away 5'}).waitFor();
  await picker.selectOption('variables');
  assert.match(await practice.inputValue(),/--accent: #aa2266/);
  await picker.selectOption('custom');
  assert.match(await practice.inputValue(),/count \+= 5/);
  assert.equal(await lab.locator('iframe').getAttribute('srcdoc'),null);
  await page.click('#lab-close');
  assert.equal(await source(),before);
  console.log('PASS lesson drafts, fallback, two independent instances, optional script, local sandbox, desktop and phone');

  await page.click('[data-editor=both]');
  await page.click('#element-list [data-tag=variables]');
  const canvas=page.frameLocator('#source-visual iframe');
  const box=page.locator('#props-panel .css-browser');
  const groups=box.getByLabel('Browse CSS groups');
  const code=codeInput(page,page.locator('#live-editor .cm-content'));
  const variable=box.getByLabel('CSS variable name');
  await page.click('#live-css');
  await box.locator('summary').click();
  await groups.selectOption('variables');
  await box.locator('[data-property="--accent"]').click();
  await setColor(box.getByLabel('Pick a color for --accent'),'#552288');
  await readColor(canvas.locator('mark'),'rgb(85, 34, 136)','backgroundColor');
  await readColor(canvas.locator('h2'),'rgb(85, 34, 136)');
  assert.match(await code.inputValue(),/--accent: #552288/);
  await code.fill('--accent: #aabbcc; --Accent: red;');
  assert.equal(await box.getByLabel('Pick a color for --accent').inputValue(),'#aabbcc');
  await box.getByRole('button',{name:'All results'}).click();
  await variable.fill('invalid');
  await variable.press('Enter');
  assert.equal(await variable.getAttribute('aria-invalid'),'true');
  await variable.fill('--reading-size');
  await variable.press('Enter');
  const value=box.getByLabel('Value for --reading-size');
  await value.fill('30px');
  await value.press('Enter');
  await canvas.locator('h2').click();
  await box.locator('summary').click();
  await box.locator('[data-property="font-size"]').click();
  const use=box.getByLabel('Use a CSS variable');
  assert.ok(await use.locator('option[value="--Accent"]').count());
  await use.selectOption('--reading-size');
  await box.getByRole('button',{name:'Apply',exact:true}).click();
  await readColor(canvas.locator('h2'),'30px','fontSize');
  assert.match(await source(),/font-size: var\(--reading-size\)/);
  await page.click('#btn-undo');
  assert.doesNotMatch(await source(),/font-size: var/);
  console.log('PASS CSS variables in both directions, case-sensitive names, inherited values, swatches, and Undo');

  await page.selectOption('#element-category','Custom elements');
  await page.selectOption('#element-position','page');
  const name=page.getByLabel('Custom tag name');
  for (const text of ['button','x-foo onclick="oops"','font-face']) {
    await name.fill(text);
    await name.press('Enter');
    assert.equal(await name.getAttribute('aria-invalid'),'true');
  }
  await name.fill('tap-count');
  await name.press('Enter');
  await canvas.locator('tap-count').waitFor();
  await page.locator('#props-panel [data-layer-text]').fill('Home');
  assert.match(await source(),/<tap-count>Home<\/tap-count>/);
  assert.doesNotMatch(await source(),/<script/);
  await page.click('#live-html');
  await code.fill((await code.inputValue()).replace('</head>','<style>:root {--Example: navy;}</style></head>'));
  await canvas.locator('tap-count').click();
  await box.locator('summary').click();
  await groups.selectOption('variables');
  assert.ok(await box.locator('[data-property="--Example"]').count());
  const exported=await page.evaluate(()=>publicSiteFiles(_projectData).get('index.html').content);
  assert.match(exported,/<tap-count>Home<\/tap-count>/);
  assert.doesNotMatch(exported,/customElements.define/);
  await page.click('[data-mode=code]');
  await page.click('#new-file');
  await page.fill('#file-dialog input','counter.js');
  await page.click('#file-dialog [type=submit]');
  await codeInput(page,page.locator('#code-editor .cm-content')).fill(script);
  await page.click('#link-page-file');
  await page.click('[onclick="previewProject()"]:visible');
  const preview=page.frameLocator('#full-site-preview iframe');
  await preview.getByRole('button',{name:'Home 0'}).press('Space');
  await preview.getByRole('button',{name:'Home 1'}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS copied JavaScript linked to a new file and tested using Space in full Preview');
  console.log('PASS custom element naming, text editing, :root discovery and plain HTML export');
} finally {
  await browser.close();
}
