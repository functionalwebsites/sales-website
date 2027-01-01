// Disposable local websites only. Test both the source and generated page paths.
import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const page=await browser.newPage({viewport:{width:1440,height:850},reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const active=page.locator('#preview-tabs [aria-selected=true]');
  const tab=name=>page.getByRole('tab',{name,exact:true});
  const file=path=>page.locator('#file-tree [data-file="'+path+'"]').click();
  const editor=page.locator('#code-editor .cm-content');
  const menu=page.locator('#preview-page');
  const input=page.locator('#props-panel').getByLabel('Page title',{exact:true});
  const write=async text=>{
    await editor.press('ControlOrMeta+a');
    await page.keyboard.insertText(text);
  };
  async function start(starter=false) {
    await page.goto('http://127.0.0.1:8873/build/');
    await page.getByRole('button',{name:'Create New Website'}).click();
    if (starter) {
      await page.getByText('FW starter',{exact:true}).click();
      await page.getByText('Start from scratch',{exact:true}).click();
    } else await page.click('#setup-create-button');
    await page.click('[data-browser=files]');
  }
  async function add(name) {
    await page.click('#new-file');
    await page.fill('#file-dialog input',name);
    await page.click('#file-dialog [type=submit]');
  }
  await start();
  assert.ok(await page.locator('#preview-pages').isHidden());
  assert.ok(await page.locator('#preview-title img').isHidden());
  await file('index.html');
  await input.fill('Home & garden');
  assert.equal(await page.innerText('#preview-title'),'Home & garden');
  await add('pages/team.html');
  await input.fill('People');
  assert.equal(await active.innerText(),'People');
  await tab('Home & garden').click();
  assert.equal(await input.inputValue(),'Home & garden');
  assert.equal(await page.getAttribute('#file-tree [aria-current]','data-file'),'index.html');
  await active.press('ArrowRight');
  assert.equal(await input.inputValue(),'People');
  assert.ok(await active.evaluate(n=>n===document.activeElement));
  await page.click('[data-editor=code]');
  const icon='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="blue"/></svg>');
  await write('<title>Team &amp; friends</title><link rel="shortcut icon" href="'+icon+'"><h1>Team</h1>');
  await tab('Team & friends').waitFor();
  await page.waitForFunction(()=>document.querySelector('#preview-tabs [aria-selected=true] img').naturalWidth>0);
  await tab('Home & garden').click();
  assert.equal(await page.innerText('#file-path'),'index.html');
  await active.press('End');
  assert.equal(await page.innerText('#file-path'),'pages/team.html');
  assert.match(await page.evaluate(()=>sourceEditor.value),/Team &amp; friends/);
  await page.evaluate(()=>{
    sourceState().added['mark.svg']='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
    openSiteFile('pages/team.html');
  });
  await write('<title>Home &amp; garden</title><link rel="icon" href="../mark.svg?v=1"><h1>Team</h1>');
  await tab('pages/team.html — Home & garden').waitFor();
  assert.ok(await tab('index.html — Home & garden').isVisible());
  await page.waitForFunction(()=>document.querySelector('#preview-tabs [aria-selected=true] img').naturalWidth>0);
  assert.match(await active.locator('img').getAttribute('src'),/data:image\/svg\+xml;charset/);
  await write('<title>'+('Long title '.repeat(50))+'</title>');
  await page.waitForFunction(()=>document.querySelector('#preview-tabs [aria-selected=true]').title.startsWith('Long title'));
  assert.ok(await active.locator('span').evaluate(el=>el.scrollWidth>el.clientWidth && document.documentElement.scrollWidth===innerWidth));
  await write('<link rel="icon" href="https://outside.invalid/icon.png"><p>Team</p>');
  await tab('pages/team.html').waitFor();
  assert.ok(await active.locator('img').isHidden());
  await add('common.css');
  await write('body { color: blue; }');
  await active.press('Home');
  assert.equal(await page.innerText('#file-path'),'common.css');
  assert.equal(await page.evaluate(()=>sourceEditor.value),'body { color: blue; }');
  await page.click('[data-editor=both]');
  await tab('pages/team.html').click();
  assert.equal(await page.innerText('#live-path'),'common.css');
  assert.equal(await page.innerText('.file-properties h2'),'common.css');
  console.log('PASS page titles, embedded favicons, Files, keyboard focus and shared CSS in Code and Both');
  await page.click('[data-editor=code]');
  for (const slug of ['news','contact','hello','about','gallery']) await add(slug+'.html');
  await page.setViewportSize({width:320,height:740});
  await page.click('[data-mob=canvas]');
  await menu.waitFor();
  await menu.selectOption('index.html');
  assert.equal(await active.innerText(),'Home & garden');
  await active.press('ArrowLeft');
  assert.equal(await page.textContent('#file-path'),'gallery.html');
  assert.ok(await active.evaluate(el=>{
    const tab=el.getBoundingClientRect(), list=el.parentNode.getBoundingClientRect();
    return tab.right<=list.right+1 && tab.left>=list.left-1 && document.documentElement.scrollWidth===innerWidth;
  }));
  await page.setViewportSize({width:1440,height:850});
  await page.click('#rename-file');
  await page.fill('#file-dialog input','work.html');
  await page.click('#file-dialog [type=submit]');
  assert.match(await active.getAttribute('title'),/work\.html$/);
  await page.click('#delete-file');
  await page.click('#file-dialog [type=submit]');
  assert.equal(await page.locator('#preview-tabs button').count(),6);
  await page.click('#btn-undo');
  assert.equal(await page.locator('#preview-tabs button').count(),7);
  console.log('PASS phone overflow, wraparound navigation, rename, delete and undo');
  await start(true);
  await file('index.html');
  await input.fill('First');
  assert.equal(await page.innerText('#preview-title'),'First');
  await page.evaluate(()=>{
    _projectData.favicons=[{name:'favicon-32x32.png',rel:'icon',type:'image/png',dataURL:document.createElement('canvas').toDataURL()}];
    renderCanvas();
  });
  await page.locator('#preview-title img').waitFor();
  await add('second.html');
  await input.fill('Second');
  assert.equal(await page.locator('#preview-tabs img:visible').count(),2);
  await tab('First').click();
  assert.equal(await input.inputValue(),'First');
  await file('js/main.js');
  await tab('Second').click();
  assert.equal(await page.innerText('.file-properties h2'),'js/main.js');
  assert.equal(await page.evaluate(()=>selectedPagePath()),'second.html');
  assert.deepEqual(errors,[]);
  console.log('PASS generated page metadata and JavaScript properties');
} finally { await browser.close(); }
