// Exercise the two independent panel switches on a disposable local project.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const page = await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:8873/build/');
  await page.getByRole('button',{name:'Create New Website'}).click();
  await page.getByText('FW starter',{exact:true}).click();
  await page.getByText('Start from scratch',{exact:true}).click();
  const canvas = page.frameLocator('#canvas-iframe');
  const preview = page.frameLocator('#site-preview iframe');
  const left = name=>page.click('button[data-browser="'+name+'"]');
  const middle = name=>page.click('button[data-editor="'+name+'"]');
  const preset = name=>page.click('button[data-mode="'+name+'"]');
  const mobile = name=>page.click('button[data-mob="'+name+'"]');
  const file = path=>page.click('#file-tree [title="'+path+'"]');
  const previewBox = ()=>page.locator('.editor-preview').boundingBox();
  const editor = page.locator('#code-editor .cm-content');
  const selectedCode = ()=>page.evaluate(()=>{
    const {from,to}=sourceEditor.state.selection.main;
    return sourceEditor.value.slice(from,to);
  });
  async function addInCode(tag,markup) {
    await page.click('#element-list [data-tag='+tag+']');
    await editor.waitFor();
    assert.equal(await selectedCode(),markup);
    assert.ok(await editor.evaluate(el=>el===document.activeElement));
    // A visible CodeMirror selection rectangle can still sit behind white-on-white text.
    assert.ok(await editor.evaluate(el=>{
      const theme=getComputedStyle(el.closest('.cm-editor'));
      const line=el.querySelector('.cm-activeLine');
      return [line,...line.querySelectorAll('span')].every(node=>{
        const selection=getComputedStyle(node,'::selection');
        return selection.backgroundColor===theme.color && selection.color===theme.backgroundColor;
      });
    }),'Selected code and syntax tokens should invert the editor colors');
    await page.waitForFunction(()=>{
      const box=document.querySelector('#code-editor .cm-scroller').getBoundingClientRect();
      return [...document.querySelectorAll('#code-editor .cm-selectionBackground')].some(el=>{
        const rect=el.getBoundingClientRect();
        return rect.width>0 && rect.top>=box.top && rect.bottom<=box.bottom && rect.right>box.left && rect.left<box.right;
      });
    });
  }
  const layer = page.locator('#layout-list .layer-line').filter({hasText:'Heading 1'});
  const check = async (browser,mode)=>{
    const panels = {files:'#file-system',elements:'#left-add-panel',layers:'#left-layout-panel'};
    for (const [view,selector] of Object.entries(panels)) {
      assert.equal(await page.locator(selector).isVisible(),view===browser,view);
    }
    assert.equal(await page.locator('button[data-browser][aria-pressed=true]').getAttribute('data-browser'),browser);
    for (const selector of [mode==='code'?'#current-file':'#props-panel','.editor-preview']) {
      assert.ok(await page.locator(selector).isVisible(),selector);
    }
    assert.equal(await page.locator('.panel-switch button[aria-pressed=true]').count(),2);
    assert.deepEqual(await previewBox(),bounds);
  };
  await canvas.locator('.fw-empty').waitFor();
  await page.click('#element-list [data-tag=h1]');
  await canvas.getByText('Heading 1').waitFor();
  const bounds = await previewBox();
  await check('elements','visual');
  for (const view of ['files','layers','elements']) {
    await left(view);
    await check(view,'visual');
  }
  await left('files');
  await page.click('#file-system button[onclick="addPage()"]');
  await page.fill('#new-page-name','About');
  await page.click('button[onclick="confirmAddPage()"]');
  await canvas.locator('.fw-empty').waitFor();
  await left('files');
  await page.locator('#file-tree [title="about.html"][aria-current=true]').waitFor();
  await file('index.html');
  await canvas.getByText('Heading 1').waitFor();
  await left('files');
  await check('files','visual');
  await file('css/pages.css');
  await check('files','visual');
  await middle('code');
  await check('files','code');
  await editor.press('ControlOrMeta+a');
  await page.keyboard.insertText('h1 { color: rgb(11, 12, 13); }');
  await page.waitForFunction(()=>document.querySelector('#preview-status').textContent.length>0);
  await middle('visual');
  await check('files','visual');
  await middle('code');
  assert.equal(await page.textContent('#file-path'),'css/pages.css');
  assert.match(await editor.innerText(),/rgb\(11, 12, 13\)/);
  await page.click('#left-tab-layout');
  await layer.click();
  assert.equal(await page.textContent('#file-path'),'index.html');
  assert.equal(await selectedCode(),'<h1>');
  await check('layers','code');
  await page.click('#left-tab-add');
  await check('elements','code');
  await addInCode('p','<p>Paragraph</p>');
  await preview.locator('p').waitFor();
  await addInCode('section','<section></section>');
  await addInCode('p','<p>Paragraph</p>');
  assert.ok(await page.evaluate(()=>sourceEditor.state.selection.main.from===sourceEditor.value.lastIndexOf('<p>')));
  await preview.locator('section > p').waitFor();
  await page.click('#left-tab-layout');
  await layer.click();
  await editor.press('ArrowRight');
  await page.keyboard.insertText('New ');
  await preview.getByText('New Heading 1').waitFor();
  await page.locator('#layout-list .layer-line').filter({hasText:'New Heading 1'}).waitFor();
  await middle('visual');
  await check('layers','visual');
  await canvas.getByText('New Heading 1').waitFor();
  assert.equal(await page.locator('#props-panel').getByLabel('Heading text',{exact:true}).inputValue(),'New Heading 1');
  await preset('code');
  await check('files','code');
  await preset('visual');
  await check('elements','visual');
  const sharing = page.locator('#props-panel').getByRole('button',{name:'Sharing',exact:true});
  const widths = ()=>page.locator('#mode-visual > div').evaluateAll(nodes=>nodes.map(n=>n.offsetWidth));
  const drag = async (side,dx)=>{
    const box = await page.getByRole('separator',{name:'Resize '+side+' panel'}).boundingBox();
    const x = box.x+box.width/2, y = box.y+box.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y,{steps:6});
    await page.mouse.up();
  };
  for (const mode of ['visual','code']) {
    await preset(mode);
    assert.equal(await page.locator('.editor-header').getByText('Site & Sharing').count(),0);
    const [leftWidth,previewWidth,rightWidth] = await widths();
    await drag('left',30);
    assert.deepEqual(await widths(),[leftWidth+30,previewWidth-30,rightWidth]);
    await drag('right',50);
    assert.deepEqual(await widths(),[leftWidth+30,previewWidth+20,rightWidth-50]);
    await drag('right',-50);
    await drag('left',-30);
    assert.deepEqual(await widths(),[leftWidth,previewWidth,rightWidth]);
  }
  await file('css/pages.css');
  await middle('visual');
  await middle('code');
  assert.equal(await page.textContent('#file-path'),'css/pages.css');
  await file('index.html');
  await middle('visual');
  await sharing.click();
  await check('files','visual');
  await page.locator('#meta-site-siteUrl').waitFor();
  await file('css/pages.css');
  await middle('code');
  assert.equal(await page.textContent('#file-path'),'css/pages.css');
  await preset('visual');
  console.log('PASS drag both dividers in both layouts, Site & Sharing and return to CSS');
  const resize = page.getByRole('separator',{name:'Resize right panel'});
  await resize.press('ArrowRight');
  assert.equal((await previewBox()).width,bounds.width+10);
  await page.click('.editor-middle .panel-collapse-btn');
  await page.click('.panel-restore-btn[data-panel=right]');
  assert.ok(await page.locator('#props-panel').isVisible());
  console.log('PASS six panel combinations, file retention, layer selection, Add, sync, shortcuts and resizing');
  await page.setViewportSize({width:320,height:700});
  await mobile('add');
  const tops = await page.locator('button[data-browser]').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().top));
  assert.equal(new Set(tops).size,1);
  await page.setViewportSize({width:375,height:800});
  await mobile('add');
  await left('files');
  await mobile('props');
  await middle('code');
  await editor.waitFor();
  await mobile('add');
  await page.click('#left-tab-layout');
  await page.locator('#layout-list .layer-line').filter({hasText:'New Heading 1'}).click();
  await editor.waitFor();
  await mobile('canvas');
  await preview.getByText('New Heading 1').waitFor();
  await mobile('props');
  await middle('visual');
  await mobile('add');
  await left('files');
  await file('index.html');
  await sharing.click();
  await page.locator('#meta-site-siteUrl').waitFor();
  await page.locator('#props-panel').waitFor();
  await mobile('canvas');
  await canvas.getByText('New Heading 1').waitFor();
  await mobile('props');
  await middle('code');
  await mobile('add');
  await left('files');
  await file('css/pages.css');
  await mobile('add');
  await left('elements');
  await addInCode('br','<br>');
  assert.equal(await page.textContent('#file-path'),'index.html');
  await editor.press('ControlOrMeta+a');
  await page.keyboard.insertText('<main>\n'+'<p>Paragraph</p>\n'.repeat(100)+'</main>');
  await page.evaluate(()=>sourceEditor.select(0));
  await page.waitForFunction(()=>sourceEditor.position.y<10);
  await mobile('add');
  await page.selectOption('#element-position','page');
  await addInCode('p','<p>Paragraph</p>');
  assert.ok(await page.evaluate(()=>sourceEditor.position.y>0 && sourceEditor.state.selection.main.from===sourceEditor.value.lastIndexOf('<p>')));
  console.log('PASS inserted markup focused and visible for nested duplicates, CSS to HTML and long mobile source');
  assert.deepEqual(errors,[]);
  console.log('PASS mobile panel switches, Layers to Code and return to Preview');
} finally { await browser.close(); }
