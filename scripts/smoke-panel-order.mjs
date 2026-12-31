// Run against the packaged Funweb builder in a disposable browser profile.
import assert from 'node:assert/strict';
const {chromium,webkit} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:8873/build/');
  await page.getByRole('button',{name:'Create New Website'}).click();
  await page.getByText('FW starter',{exact:true}).click();
  await page.getByText('Start from scratch',{exact:true}).click();
  const canvas = page.frameLocator('#canvas-iframe');
  await canvas.locator('.fw-empty').waitFor();
  const header = page.locator('.editor-header');
  const tools = page.locator('.builder-tools summary');
  const order = page.locator('#panel-order');
  const snapshot = async name=>{
    if (process.env.CAPTURE_DIR) await page.screenshot({path:process.env.CAPTURE_DIR+'/'+name+'.png'});
  };
  const currentOrder = ()=>page.locator('#mode-visual > div').evaluateAll(nodes=>nodes.map(el=>
    el.querySelector('[data-panel]')?.dataset.panel || 'preview').join(' '));
  const checkTabs = async ()=>{
    const colors = await page.locator('.panel-switch [aria-pressed=true],.editor-mode-tab.active').evaluateAll(nodes=>
      nodes.map(el=>[getComputedStyle(el).color,getComputedStyle(el).backgroundColor,getComputedStyle(el,'::before').content]));
    assert.equal(colors.length,3);
    for (const color of colors) assert.deepEqual(color,['rgb(255, 255, 255)','rgb(0, 0, 0)','none']);
  };
  await checkTabs();
  assert.equal(await currentOrder(),'left preview right');
  assert.equal(await order.locator('option:checked').textContent(),'Elements / Preview / Properties');
  const tabEdges = await page.locator('#editing-column .panel-switch [aria-pressed=true],.props-tabs .active').evaluateAll(tabs=>
    tabs.map(tab=>[tab.getBoundingClientRect().left, getComputedStyle(tab).paddingLeft]));
  assert.equal(tabEdges.length,2);
  assert.deepEqual(tabEdges[0],tabEdges[1]);
  assert.equal((await header.boundingBox()).height,44);
  assert.equal(await page.locator('#header-toggle').count(),0);
  await page.click('#element-list [data-tag=h1]');
  await canvas.locator('h1').waitFor();
  await header.getByRole('button',{name:'Undo'}).click();
  await canvas.locator('.fw-empty').waitFor();
  await header.getByRole('button',{name:'Redo'}).click();
  await canvas.locator('h1').waitFor();
  await page.click('[data-mode=code]');
  const editor = page.locator('#code-editor .cm-content');
  await editor.waitFor();
  await checkTabs();
  await editor.press('ControlOrMeta+End');
  await page.keyboard.insertText('<!-- panel test -->');
  await page.frameLocator('#site-preview iframe').locator('body').waitFor();
  await tools.click();
  const options = await order.locator('option').evaluateAll(nodes=>nodes.map(el=>el.value));
  assert.equal(new Set(options).size,6);
  assert.equal(await order.locator('option:checked').textContent(),'Files / Preview / Code');
  for (const value of options) {
    if (!await order.isVisible()) await tools.click();
    await order.selectOption(value);
    await page.keyboard.press('Escape');
    assert.equal(await currentOrder(),value);
    assert.match(await editor.textContent(),/panel test/);
    for (const side of ['left','right']) {
      const handle = page.locator('.panel-resize-handle[data-panel='+side+']');
      const {x,y,width,height} = await handle.boundingBox();
      await handle.press('ArrowRight');
      assert.equal((await handle.boundingBox()).x,x+10,value+' keyboard '+side);
      await page.mouse.move(x+10+width/2,y+height/2);
      await page.mouse.down();
      await page.mouse.move(x+width/2,y+height/2,{steps:4});
      await page.mouse.up();
      assert.equal((await handle.boundingBox()).x,x,value+' pointer '+side);
    }
    if (value==='left preview right') await snapshot('panels-center');
  }
  await page.click('[data-mode=visual]');
  await page.click('.editor-middle .panel-collapse-btn');
  const rail = page.locator('.panel-restore-btn[data-panel=right]');
  assert.ok(await rail.isVisible());
  await snapshot('panels-reversed');
  await page.evaluate(()=>saveProject(true));
  await page.reload();
  await rail.waitFor();
  assert.equal(await currentOrder(),options.at(-1));
  assert.equal((await header.boundingBox()).height,44);
  await tools.click();
  await page.getByRole('button',{name:'Reset panels'}).click();
  assert.equal(await currentOrder(),'left preview right');
  assert.ok(await rail.isHidden());
  for (const width of [1201,1041,768,390,320]) {
    await page.setViewportSize({width,height:750});
    if (width<768) await page.click('[data-mob=add]');
    assert.equal((await header.boundingBox()).height,44);
    for (const name of ['Undo','Redo']) assert.ok(await header.getByRole('button',{name}).isVisible());
    assert.ok(await header.evaluate(el=>{
      const buttons = [...el.querySelectorAll('button,summary')].filter(n=>n.getClientRects().length && !n.closest('.builder-tools-menu'));
      return buttons.every(n=>{
        const r = n.getBoundingClientRect();
        return r.left>=0 && r.right<=innerWidth && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button,summary')===n;
      });
    }),'Header controls '+width);
    if (width===320) await snapshot('panels-phone');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS highlighted tabs, header, six panel layouts, source retention, resizing, reload, reset and mobile controls');
} finally {
  await browser.close();
}
