// Local packaged builder, disposable projects. Also exercise this with WEBKIT=1.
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
  const code=codeInput(page,page.locator('#code-editor .cm-content'));
  const dialog=page.locator('#css-move');
  const move=()=>page.click('#move-css');
  const apply=()=>dialog.locator('[type=submit]').click();
  const snapshot=()=>page.evaluate(()=>Object.fromEntries([...publicSiteFiles(_projectData)].map(([path,file])=>[path,file.content])));
  const preview=page.frameLocator('#site-preview iframe');
  const cssPreview=dialog.locator('#move-css-path + pre');
  const heading=preview.getByRole('heading',{name:'Hello'});
  await page.evaluate(()=>{
    sourceState().added['css/theme.css']='/* Keep */\n.hero { padding: 2rem; }\n.title { font-weight: bold; }';
    openSiteFile('index.html');
  });
  assert.equal(await page.isVisible('#move-css'),false);
  const link='<link rel="stylesheet" href="css/theme.css?v=1">';
  const sheet='<style>.hero { color: teal; } @media print { .title { display:none; } }</style>';
  const script='<script type="application/json">{"text":"<b style=\'padding:0\'>text</b>"}</script>';
  await code.fill('<!doctype html>\n<head>\n  '+link+'\n  '+sheet+'\n</head>\n<body>\n'+
    '<h1 class="hero" style="font-weight: 700; color: purple !important">Hello</h1>\n'+
    '<img id="logo" style="background: url(&quot;images/logo.png?v=1#top&quot;)">\n'+script+'\n</body>');
  const before=await snapshot();
  await move();
  assert.match(await dialog.innerText(),/2 duplicate selectors merged/);
  await dialog.getByLabel('Move <style> blocks').uncheck();
  assert.match(await dialog.locator('#move-html-path + pre').textContent(),/<style>/);
  await dialog.getByRole('button',{name:'Cancel'}).click();
  assert.deepEqual(await snapshot(),before);
  await move();
  const reviewed=await cssPreview.textContent();
  await apply();
  const after=await snapshot(),css=after['css/theme.css'];
  assert.equal(css,reviewed);
  assert.equal(await code.inputValue(),css);
  assert.equal(css.match(/\.hero\s*\{/g).length,1);
  assert.ok(css.includes('@media print { .title { display:none; } }'));
  assert.match(css,/padding: 2rem;[\s\S]*color: teal;[\s\S]*font-weight: 700;[\s\S]*color: purple !important;/);
  assert.ok(css.includes('/* Keep */') && css.includes('url("../images/logo.png?v=1#top")'));
  assert.ok(after['index.html'].includes(script));
  assert.match(after['index.html'],/<h1 class="hero">Hello/);
  assert.doesNotMatch(after['index.html'],/<style>/);
  await heading.waitFor();
  assert.deepEqual(await heading.evaluate(el=>[getComputedStyle(el).color,getComputedStyle(el).paddingTop]),['rgb(128, 0, 128)','32px']);
  await page.click('#btn-undo');
  assert.deepEqual(await snapshot(),before);
  await page.click('#btn-redo');
  assert.deepEqual(await snapshot(),after);
  console.log('PASS preview, cancel, duplicate selectors, relative URLs, comments, script data, undo and redo');

  await page.click('#scope-page');
  await code.fill('<title>Home</title><p class="same" style="color:red">One</p><p class="same" style="color:blue">Two</p>');
  await page.click('[data-mode=visual]');
  await page.frameLocator('#source-visual iframe').getByText('One').click();
  await page.click('.move-element-css');
  assert.equal(await dialog.locator('select').inputValue(),'style.css');
  await apply();
  const isolated=await snapshot();
  assert.match(isolated['index.html'],/<link rel="stylesheet" href="style.css">/);
  assert.match(isolated['index.html'],/class="same p-style">One/);
  assert.match(isolated['index.html'],/class="same" style="color:blue">Two/);
  assert.match(isolated['style.css'],/^\.p-style \{/);
  assert.match(await page.getByLabel('Style source',{exact:true}).inputValue(),/^style.css#0:\.p-style$/);
  await page.click('#btn-undo');
  assert.ok(!('style.css' in await snapshot()));
  console.log('PASS selected element only, new CSS file and link, Properties follows the rule, undo file creation');

  await page.click('[data-mode=code]');
  await page.evaluate(()=>{
    const shared=newSitePage(_projectData,'Team','team');
    shared.codeHTML='<link rel="stylesheet" href="css/theme.css"><div class="card">Shared</div>';
    _projectData.pages.push(shared);
    openSiteFile('index.html');
  });
  const media='@media (max-width: 600px) { .card { color: green; } }';
  const competing='.one { color: green; }\n.two { color: red; }\n.one { padding: 1rem; }\n'+
    '.demo { margin-left: 1em; }\n@media print { .demo { margin: 0; } }\n.demo { color: black; }';
  await code.fill(link+'<style>'+competing+'\n'+media+'</style><p class="card" style="color: blue;">A</p>'+
    '<p class="card" style="color: blue;">B</p><p class="one two">C</p>');
  await move();
  assert.match(await dialog.innerText(),/team\.html/);
  const dest=dialog.getByLabel('Stylesheet');
  await dest.selectOption('style.css');
  assert.match(await cssPreview.textContent(),/\.card \{/);
  await dest.selectOption('css/theme.css');
  await apply();
  const shared=await snapshot();
  assert.equal(shared['index.html'].match(/card p-style/g).length,2);
  assert.ok(shared['css/theme.css'].includes(media) && shared['css/theme.css'].includes(competing));
  assert.equal(shared['css/theme.css'].match(/\.p-style\s*\{/g).length,1);
  assert.doesNotMatch(shared['team.html'],/p-style/);
  await page.click('#scope-page');
  await code.fill(link+'<style id="runtime">.status { color: red; }</style><style>@import "extra.css";</style><p style="color:red; broken">Safe</p>');
  await move();
  assert.ok(await dialog.locator('[type=submit]').isDisabled());
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  console.log('PASS shared stylesheets, alternate destination, reuse, cascade boundaries and unsupported input');

  await page.setViewportSize({width:320,height:700});
  await page.click('[data-mob=props]');
  await code.fill(link+'<style media="print">p { text-wrap: balance; }</style><p style="color: green;">Phone</p>');
  await page.click('#scope-css');
  await page.selectOption('#code-source','#style1');
  await move();
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth && document.documentElement.scrollWidth===innerWidth));
  await apply();
  assert.match(await code.inputValue(),/@media print \{\np \{ text-wrap: balance; \}\n\}/);
  await page.evaluate(()=>saveProject(true));
  const saved=await snapshot();
  await page.reload();
  await page.waitForFunction(()=>typeof _projectData!=='undefined' && _projectData?.pages?.length===2);
  assert.deepEqual(await snapshot(),saved);
  assert.deepEqual(errors,[]);
  console.log('PASS mobile, media attributes, inline tab, save and reload');
} finally {
  await browser.close();
}
