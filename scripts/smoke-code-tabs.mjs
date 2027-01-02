// Disposable projects on the local packaged builder. Also run with WEBKIT=1.
import assert from 'node:assert/strict';
import {codeInput} from './section-editor-test.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const page=await browser.newPage({viewport:{width:1440,height:880},reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  await page.goto('http://127.0.0.1:8873/build/');
  await page.getByRole('button',{name:'Create New Website'}).click();
  await page.click('#setup-create-button');
  await page.click('[data-mode=code]');
  const bar=page.locator('#code-scope');
  const lang=name=>bar.getByRole('button',{name,exact:true});
  const buttons=()=>bar.locator('[data-lang]:visible').allTextContents();
  const picker=bar.locator('select');
  const editor=page.locator('#code-editor .cm-content');
  const code=codeInput(page,editor);
  const frame=page.frameLocator('#site-preview iframe');
  async function file(name,action='#new-file') {
    await page.click(action);
    await page.fill('#file-dialog input',name);
    await page.click('#file-dialog [type=submit]');
  }
  assert.deepEqual(await buttons(),['HTML']);
  await code.fill('<title>Home</title><h1>Heading</h1><script type="application/ld+json">{}</script>'+
    '<!-- <style></style> --><template><script></script></template><script src="missing.js"></script>'+
    '<link rel="stylesheet" href="https://outside.invalid/style.css">');
  assert.deepEqual(await buttons(),['HTML']);
  const home='<!doctype html>\n<html><head><title>Home</title></head><body><h1>Heading</h1></body></html>';
  await code.fill(home);
  await file('style.css');
  await code.fill('h1 { color: teal; }');
  assert.deepEqual(await buttons(),['HTML']);
  await page.click('#link-page-file');
  assert.deepEqual(await buttons(),['HTML','CSS']);
  assert.equal(await lang('CSS').getAttribute('aria-pressed'),'true');
  assert.ok(await picker.isHidden());
  await file('scripts.js');
  await code.fill('document.querySelector("h1").textContent = "Running";');
  await page.click('#link-page-file');
  await lang('HTML').press('Enter');
  assert.deepEqual(await buttons(),['HTML','CSS','JS']);
  const linked=await code.inputValue();
  assert.match(linked,/href="style.css"/);
  assert.match(linked,/src="scripts.js"/);
  await lang('CSS').press('Space');
  assert.equal(await code.inputValue(),'h1 { color: teal; }');
  await code.fill('h1 { color: purple; }');
  await lang('JS').click();
  assert.match(await code.inputValue(),/Running/);
  await lang('CSS').click();
  assert.equal(await code.inputValue(),'h1 { color: purple; }');
  assert.equal(await page.evaluate(()=>sourceEditor.position.caret),'h1 { color: purple; }'.length);
  await frame.getByRole('heading',{name:'Heading'}).waitFor();
  assert.equal(await frame.locator('h1').evaluate(el=>getComputedStyle(el).color),'rgb(128, 0, 128)');
  await frame.locator('h1').click();
  await page.click('#scope-element');
  assert.equal(await code.inputValue(),'<h1>Heading</h1>');
  await code.fill('<h1>New heading</h1>');
  await lang('JS').click();
  await lang('HTML').click();
  assert.equal(await code.inputValue(),linked.replace('Heading','New heading'));
  console.log('PASS attached files, keyboard, preview, element scope and unsaved drafts');

  await file('pages/about.html');
  const about='<title>About</title>\n<style></style>\n<link rel="stylesheet" href="../style.css?v=2">\n'+
    '<link rel="stylesheet" href="/style.css">\n<style media="print">p { margin: 0; }</style>\n'+
    '<p>About us</p>\n<script type="module">let answer = 1;</script>';
  await code.fill(about);
  await lang('CSS').click();
  assert.equal(await page.innerText('#file-path'),'style.css');
  assert.deepEqual(await picker.locator('option').allTextContents(),['style.css','Inline CSS 1','Inline CSS 2']);
  await picker.selectOption({index:1});
  assert.equal(await code.inputValue(),'');
  await editor.press('End');
  await page.keyboard.insertText('p { color: blue; }');
  await picker.selectOption({index:2});
  assert.equal(await code.inputValue(),'p { margin: 0; }');
  await code.fill('p { margin: 1cm; }');
  await lang('JS').click();
  assert.equal(await code.inputValue(),'let answer = 1;');
  assert.ok(await picker.isHidden());
  await code.fill('let answer = 42;');
  await lang('CSS').click();
  assert.equal(await code.inputValue(),'p { margin: 1cm; }');
  assert.equal(await page.evaluate(()=>sourceEditor.position.caret),'p { margin: 1cm; }'.length);
  await lang('HTML').click();
  assert.equal(await code.inputValue(),about.replace('<style></style>','<style>p { color: blue; }</style>')
    .replace('margin: 0','margin: 1cm').replace('answer = 1','answer = 42'));
  await code.fill('<title>About</title><p>About us</p>');
  assert.deepEqual(await buttons(),['HTML']);
  await page.getByRole('tab',{name:'Home',exact:true}).click();
  await lang('JS').click();
  await page.getByRole('tab',{name:'About',exact:true}).click();
  assert.deepEqual(await buttons(),['HTML']);
  await lang('HTML').click();
  assert.equal(await page.innerText('#file-path'),'pages/about.html');
  console.log('PASS nested pages, duplicate references, inline CSS and modules, switching preview pages');

  await page.getByRole('tab',{name:'Home',exact:true}).click();
  await lang('CSS').click();
  await file('assets/theme.css','#rename-file');
  await lang('HTML').click();
  assert.match(await code.inputValue(),/href="assets\/theme.css"/);
  await lang('CSS').click();
  assert.equal(await page.innerText('#file-path'),'assets/theme.css');
  await page.click('#delete-file');
  await page.click('#file-dialog [type=submit]');
  assert.deepEqual(await buttons(),['HTML','JS']);
  await lang('HTML').click();
  await code.fill('<style>body { margin: 0; }</style><style>p { color: navy; }</style><script>let i;</script>');
  await page.evaluate(()=>{FWColors.select('background','black');FWColors.select('text','white');});
  await page.setViewportSize({width:320,height:700});
  await page.click('[data-mob=props]');
  await lang('CSS').click();
  assert.ok(await picker.isVisible());
  assert.ok(await bar.evaluate(el=>el.scrollWidth<=el.clientWidth && document.documentElement.scrollWidth===innerWidth));
  assert.ok(Math.abs((await picker.boundingBox()).y-(await lang('HTML').boundingBox()).y)<4);
  const darkColors={HTML:'rgb(255, 89, 89)',CSS:'rgb(116, 158, 255)',JS:'rgb(71, 246, 71)'};
  for (const [name,color] of Object.entries(darkColors)) {
    await lang(name).click();
    const colors=await lang(name).evaluate(b=>{
      const css=getComputedStyle(b);
      return [css.color,css.backgroundColor];
    });
    assert.equal(await lang(name).getAttribute('aria-pressed'),'true');
    assert.deepEqual(colors,['rgb(0, 0, 0)',color]);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS rename, delete, small viewport and dark theme');
} finally {
  await browser.close();
}
