import assert from 'node:assert/strict';
import {codeInput} from './section-editor-test.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const page=await browser.newPage({viewport:{width:1680,height:920},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.setDefaultTimeout(6000);
  await page.goto('http://127.0.0.1:8873/build/');
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const dialog=page.locator('#section-code');
  const capture=async name=>{
    if (process.env.CAPTURE_DIR) await page.screenshot({path:process.env.CAPTURE_DIR+'/panes-'+name+'.png'});
  };
  const create=async kind=>{
    await click('+ '+kind);
    await page.click('#modal-builder-dialog [data-dialog-action=confirm]');
    await dialog.waitFor();
  };
  const view=page.frameLocator('#section-code iframe');
  const tab=(name,shift=false)=>dialog.locator('[data-lang='+name+']').click({modifiers:shift?['Shift']:[]});
  const source=name=>codeInput(page,dialog.locator('#section-source [data-pane='+name+'] .cm-content'));
  const html=source('html'),css=source('css'),js=source('js');
  const props=dialog.locator('#section-properties');
  const verifySize=async()=>{
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    for(const pane of await dialog.locator('.draft-pane:visible').all()) {
      const box=await pane.boundingBox();
      assert.ok(box.width>=210 && box.height>=120,JSON.stringify(box));
    }
  };
  await click('Components');
  await create('Header');
  const original=await html.inputValue();
  assert.match(original,/<nav /);
  assert.doesNotMatch(original,/<(?:style|script)\b| style=/);
  await tab('css',true);
  await tab('js',true);
  await tab('properties',true);
  await verifySize();
  await capture('all');
  const sheet=await css.inputValue(),script=await js.inputValue();
  assert.match(sheet,/@media/);
  assert.match(script,/openMenu/);
  assert.equal(await page.evaluate(()=>resolveCodeChanges().changes[0]),null);
  await props.getByLabel('Height',{exact:true}).fill('96px');
  assert.match(await css.inputValue(),/height: 96px/);
  await css.fill((await css.inputValue()).replace('height: 96px','height: 106px'));
  assert.equal(await props.getByLabel('Height',{exact:true}).inputValue(),'106px');
  await capture('props');
  await tab('html',true);
  assert.equal(await dialog.locator('.draft-pane:visible').count(),3);
  await tab('css');
  await tab('properties',true);
  await page.setViewportSize({width:1366,height:768});
  await verifySize();
  await capture('pair');
  await dialog.locator('[data-split]').click();
  await dialog.locator('[data-split]').click();
  await verifySize();
  assert.equal(await dialog.locator('.draft-pane:visible').count(),4);
  await js.fill(script.replace('function setupMobileMenu','function openSiteNavigation'));
  await css.fill((await css.inputValue()).replace(/font-size:\s*18px/,'font-size: 26px'));
  await dialog.locator('.width-tools input[type=number]').fill('385');
  await dialog.locator('[data-run]').click();
  await view.locator('.nav-toggle').click();
  await view.locator('dialog[open] .nav-close').click();
  await view.locator('dialog[open]').waitFor({state:'hidden'});
  assert.equal(await view.locator('.nav-brand').evaluate(el=>getComputedStyle(el).fontSize),'26px');
  await dialog.locator('[data-apply]').click();
  await page.locator('#components-dialog').getByRole('button',{name:'Edit',exact:true}).click();
  assert.equal(await html.inputValue(),original);
  await dialog.locator('[data-split]').click();
  assert.match(await js.inputValue(),/openSiteNavigation/);
  assert.doesNotMatch(await js.inputValue(),/setupMobileMenu/);
  assert.match(await css.inputValue(),/26px/);
  assert.equal(await props.getByLabel('Height',{exact:true}).inputValue(),'106px');
  for (const width of [1024,800,375]) {
    await page.setViewportSize({width,height:810});
    await verifySize();
    await capture(width);
  }
  await dialog.locator('[data-cancel]').click();
  await page.setViewportSize({width:1366,height:820});
  await create('Section');
  await dialog.locator('[data-lang=properties]').press('Shift+Enter');
  await props.getByLabel('Element',{exact:true}).selectOption('2');
  await props.getByLabel('Heading text').fill('A & B');
  assert.match(await html.inputValue(),/A &amp; B/);
  await html.fill((await html.inputValue()).replace('A &amp; B','A title'));
  assert.equal(await props.getByLabel('Heading text').inputValue(),'A title');
  await view.locator('h2').filter({hasText:'A title'}).waitFor();
  await dialog.locator('[data-apply]').click();
  await create('Contact form');
  assert.doesNotMatch(await html.inputValue(),/<(?:style|script)\b| style=/);
  await dialog.locator('[data-split]').click();
  assert.match(await js.inputValue(),/addEventListener\('submit'/);
  assert.match(await css.inputValue(),/\.fw-form/);
  assert.deepEqual(errors,[]);
  console.log('PASS Header and Contact form separation, split panes, live two-way edits, responsive menu, save and reopen');
} finally {await browser.close();}

