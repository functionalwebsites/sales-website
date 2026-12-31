// Uses an isolated local builder and the files from its generated ZIP.
import assert from 'node:assert/strict';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const page = await browser.newPage({viewport:{width:1440,height:890}});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8873/build/');
  await page.locator('#projects-empty').waitFor();
  await page.getByRole('button',{name:'Create New Website'}).click();
  await page.getByText('FW starter',{exact:true}).click();
  await page.getByText('Start from scratch',{exact:true}).click();
  const canvas = page.frameLocator('#canvas-iframe');
  await canvas.locator('.fw-empty').waitFor();
  await page.locator('.classic-blocks summary').click();
  await page.locator('[data-design="layout-nav"] .block-btn').click();
  await page.getByLabel('Brand Name',{exact:true}).fill('My Studio');
  const width = page.locator('#canvas-width input[type=number]');
  await width.fill('390');
  await width.press('Enter');
  const menu = canvas.getByRole('button',{name:'Menu',exact:true});
  const links = canvas.locator('.nav-links');
  await menu.waitFor();
  const metrics=el=>({
    size:getComputedStyle(el,'::before').width,
    width:el.offsetWidth, height:el.offsetHeight, radius:getComputedStyle(el).borderRadius
  });
  assert.deepEqual(await menu.evaluate(metrics),{size:'24px',width:44,height:44,radius:'0px'});
  if (process.env.CAPTURE_DIR) await page.screenshot({path:process.env.CAPTURE_DIR+'/hamburger-default.png'});
  await menu.click();
  await links.waitFor();
  assert.equal(await links.evaluate(el=>getComputedStyle(el).borderRadius),'0px');
  assert.equal(await links.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  const closeMenu = canvas.getByRole('button',{name:'Close menu'});
  await closeMenu.press('Escape');
  await links.waitFor({state:'hidden'});
  const layout=page.getByLabel('Mobile Layout',{exact:true});
  const size=page.getByLabel('Hamburger size (px)');
  const direction=page.getByLabel('Open menu from');
  const fullScreen=page.getByLabel('Full screen menu');
  const animation=page.getByLabel('Animate menu');
  const show=page.getByLabel('Show mobile menu open in builder preview');
  await layout.selectOption('stack');
  assert.equal(await size.isVisible(),false);
  await canvas.locator('.nav-toggle').waitFor({state:'detached'});
  await layout.selectOption('hamburger');
  await size.fill('36');
  await direction.selectOption('right');
  await animation.check();
  await show.check();
  await canvas.locator('nav[data-open=true]').waitFor();
  assert.equal((await closeMenu.evaluate(metrics)).size,'36px');
  const canvasHeight=await page.locator('.canvas-wrap').evaluate(el=>{
    const css=getComputedStyle(el);
    return el.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom);
  });
  assert.ok(Math.abs((await canvas.locator('.nav-drawer').boundingBox()).height-canvasHeight)<2);
  if (process.env.CAPTURE_DIR) await page.screenshot({path:process.env.CAPTURE_DIR+'/hamburger-builder.png'});
  await page.evaluate(()=>saveProject(true));
  await page.reload();
  await width.fill('390');
  await width.press('Enter');
  await canvas.locator('nav[data-open=true]').waitFor();
  await closeMenu.click();
  await links.waitFor({state:'hidden'});
  // The canvas normally grows with its page. Even a header further down
  // should open into the visible preview and restore that scroll position.
  await canvas.locator('nav').evaluate(el=>{
    const wrapper=el.closest('[data-block-id]');
    wrapper.style.marginTop='1000px';
    wrapper.style.marginBottom='1000px';
  });
  await page.waitForFunction(()=>document.getElementById('canvas-iframe').offsetHeight>1600);
  const wrap=page.locator('.canvas-wrap');
  await wrap.evaluate(el=>el.scrollTop=920);
  await menu.click();
  await closeMenu.waitFor();
  assert.ok(Math.abs((await canvas.locator('.nav-drawer').boundingBox()).height-canvasHeight)<2);
  await closeMenu.click();
  await links.waitFor({state:'hidden'});
  assert.equal(await wrap.evaluate(el=>el.scrollTop),920);
  await canvas.locator('.nav-brand').click();
  assert.equal(await size.inputValue(),'36');
  assert.equal(await direction.inputValue(),'right');
  assert.equal(await animation.isChecked(),true);
  console.log('PASS square icon, minimum touch size, open, Escape, layout switches, preview and save/reload');
  const site = await browser.newPage({viewport:{width:410,height:782}});
  site.setDefaultTimeout(3000);
  site.on('pageerror', e=>errors.push(e.message));
  let files;
  await site.route('**/*',route=>{
    const path = new URL(route.request().url()).pathname.slice(1);
    if (files[path]==null) return route.abort();
    const type = path.endsWith('css') ? 'text/css' : path.endsWith('js') ? 'text/javascript' : 'text/html';
    return route.fulfill({contentType:type,body:files[path]});
  });
  const toggle=site.getByRole('button',{name:'Menu',exact:true});
  const panel=site.locator('.nav-drawer');
  const siteLinks=site.locator('.nav-links');
  const close=site.getByRole('button',{name:'Close menu'});
  const settled=()=>panel.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  const exportSite=async()=>{
    files=await page.evaluate(async()=>{
      const {zip,name}=createProjectArchive(STATE.currentProjectId,_projectData);
      const result={};
      for (const item of zip.file(/\.(html|js|css)$/)) result[item.name.slice(name.length+1)]=await item.async('string');
      return result;
    });
    await site.goto('http://website.test/index.html');
    await toggle.waitFor();
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    assert.equal(await panel.isVisible(),false);
  };
  for (const edge of ['right','left','top']) {
    await direction.selectOption(edge);
    await exportSite();
    await toggle.press('Enter');
    await panel.waitFor();
    const pos=await panel.evaluate(el=>{
      const slide=el.getAnimations().find(a=>a.transitionProperty==='transform');
      slide.currentTime=110;
      const {m41:x,m42:y}=new DOMMatrix(getComputedStyle(el).transform);
      return [Math.sign(x),Math.sign(y),getComputedStyle(el).transitionDuration];
    });
    assert.deepEqual(pos,[edge==='right'?1:edge==='left'?-1:0,edge==='top'?-1:0,'0.22s']);
    await settled();
    assert.equal(await site.locator('.nav-toggle').getAttribute('aria-expanded'),'true');
    const rect = await panel.boundingBox();
    assert.equal(rect.x,edge==='right'?90:0);
    assert.equal(rect.y,0);
    assert.equal(rect.width,edge==='top'?410:320);
    if (edge==='top') assert.ok(rect.height<782);
    else assert.equal(rect.height,782);
    assert.ok(await close.evaluate(el=>el===document.activeElement));
    for (const selector of ['nav','.nav-panel','.nav-drawer']) {
      assert.deepEqual(await site.locator(selector).evaluate(el=>[getComputedStyle(el).filter,getComputedStyle(el).boxShadow]),['none','none']);
    }
    assert.ok(await site.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if (process.env.CAPTURE_DIR) await site.screenshot({path:process.env.CAPTURE_DIR+'/hamburger-'+edge+'.png'});
    await site.keyboard.press('Tab');
    assert.equal(await site.evaluate(()=>document.activeElement.tagName),'A');
    await site.keyboard.press('Escape');
    await panel.waitFor({state:'hidden'});
    assert.ok(await toggle.evaluate(el=>el===document.activeElement));
  }
  await fullScreen.check();
  await page.evaluate(()=>saveProject(true));
  for (const edge of ['top','left','right']) {
    await direction.selectOption(edge);
    await exportSite();
    await toggle.click();
    await settled();
    assert.deepEqual(await panel.boundingBox(),{x:0,y:0,width:410,height:782});
    await close.click();
    await panel.waitFor({state:'hidden'});
    assert.ok(await toggle.evaluate(el=>el===document.activeElement));
  }
  await site.evaluate(()=>{
    document.querySelector('main').style.height='3000px';
    document.querySelector('nav').style.position='sticky';
    document.querySelector('nav').style.top='0';
    window.scrollTo({top:600,behavior:'instant'});
    const links=document.querySelector('.nav-links');
    for (let i=0;i<40;++i) links.append(links.firstElementChild.cloneNode(true));
  });
  assert.equal(await site.evaluate(()=>window.scrollY),600);
  assert.ok(await toggle.evaluate(el=>el.getBoundingClientRect().top>=0));
  await toggle.click();
  await settled();
  assert.equal(await site.evaluate(()=>window.scrollY),600);
  assert.deepEqual(await panel.boundingBox(),{x:0,y:0,width:410,height:782});
  assert.equal(await site.evaluate(()=>getComputedStyle(document.documentElement).overflow),'hidden');
  const start=await close.boundingBox();
  assert.ok(await siteLinks.evaluate(el=>{el.scrollTop=1000;return el.scrollTop>0;}));
  assert.deepEqual(await close.boundingBox(),start);
  await close.click();
  await panel.waitFor({state:'hidden'});
  assert.equal(await site.evaluate(()=>window.scrollY),600);
  console.log('PASS full screen from each edge, internal close, scroll lock and long menus');
  await fullScreen.uncheck();
  await direction.selectOption('top');
  await exportSite();
  await site.emulateMedia({reducedMotion:'reduce'});
  // The exported base stylesheet caps transitions at 0.01ms for reduced motion.
  assert.ok(await panel.evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration)<0.001));
  await toggle.click();
  await site.mouse.click(12,500);
  await panel.waitFor({state:'hidden'});
  await toggle.click();
  await close.waitFor();
  await site.setViewportSize({width:1024,height:780});
  await panel.waitFor({state:'hidden'});
  await siteLinks.waitFor();
  await site.waitForFunction(()=>!document.querySelector('.nav-links').inert);
  assert.equal(await toggle.count(),0);
  await site.setViewportSize({width:320,height:560});
  await site.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>updateProp(STATE.selectedBlockId,'anchor','main-menu'));
  await animation.uncheck();
  await size.fill('16');
  await direction.selectOption('left');
  await exportSite();
  assert.equal(await site.locator('nav').getAttribute('id'),'main-menu');
  assert.deepEqual(await toggle.evaluate(metrics),{size:'16px',width:44,height:44,radius:'0px'});
  await toggle.click();
  await panel.waitFor();
  assert.equal(await panel.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  assert.ok(await site.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS ZIP output, all directions, keyboard, reduced motion, outside click, desktop and 320px layouts');
} finally {
  await browser.close();
}
