import {sectionEditor} from './section-editor-test.mjs';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
const page=await browser.newPage({viewport:{width:1350,height:850},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
page.setDefaultTimeout(5000);
const dialog=page.locator('#components-dialog');
const editor=page.locator('#section-code');
const source=sectionEditor(page);
const componentView=page.locator('#component-view');
const visual=async()=>{
  await editor.waitFor();
  await componentView.click();
  await editor.waitFor({state:'hidden'});
};
const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click();
const confirm=()=>page.click('#modal-builder-dialog [data-dialog-action=confirm]');
const capture=async name=>{
  if (process.env.CAPTURE_DIR) await page.screenshot({path:process.env.CAPTURE_DIR+'/components-'+name+'.png'});
};
const create=async(kind,name)=>{
  await click('+ '+kind,dialog);
  await page.getByLabel('Component name').fill(name);
  await confirm();
  await page.locator('body.component-mode').waitFor();
};
try {
  await page.goto(process.env.BUILDER_URL || 'http://127.0.0.1:8873/build/');
  await page.locator('#projects-empty').waitFor();
  await page.evaluate(async()=>{
    for(const name of ['Sample cafe','Sample bakery']){
      const data=createBlankProjectData(name),id=uid();
      data.pages.push({name:'About',id:uid(),slug:'about',meta:{},blocks:[mkBlock('heading')]});
      if(name==='Sample bakery') data.pages[1].codeHTML='<body><p>Keep me</p></body>';
      STATE.projects.push({id,name,created:Date.now(),modified:Date.now()});
      saveProjectData(id,data);
    }
    saveProjectsMeta();
    await ProjectStorage.flush();
    renderDashboard();
  });
  await click('Components');
  await create('Section','Feature intro');
  await editor.waitFor();
  assert.equal(await page.evaluate(()=>document.body.classList.contains('developer')),false);
  const introCode=await source.inputValue();
  assert.match(introCode,/Section Title/);
  await source.fill(introCode.replace('Section Title','Hello from a component'));
  const componentPreview=page.frameLocator('#section-code iframe');
  await componentPreview.getByText('Hello from a component').waitFor();
  await capture('source');
  await page.click('.editor-header [onclick="previewProject()"]');
  await page.frameLocator('#full-site-preview iframe').getByText('Hello from a component').waitFor();
  await page.click('#full-site-preview button');
  await click('CSS',editor);
  await source.fill((await source.inputValue())+'\n\nh2 { color: #334455 !important; }');
  await click('JavaScript',editor);
  await source.fill('section.dataset.ran = "true";');
  await click('Run JavaScript',editor);
  await componentPreview.locator('[data-ran=true]').waitFor();
  await click('Save component',editor);
  const intro=dialog.getByRole('group',{name:'Feature intro'});
  await click('Edit',intro);
  await editor.waitFor();
  assert.match(await source.inputValue(),/Hello from a component/);
  await click('CSS',editor);
  assert.match(await source.inputValue(),/#334455/);
  await click('JavaScript',editor);
  assert.match(await source.inputValue(),/dataset.ran/);
  await click('HTML',editor);
  await source.fill((await source.inputValue()).replace('Hello from a component','Draft only'));
  await page.keyboard.press('Escape');
  await page.click('#leave-draft [autofocus]');
  assert.match(await source.inputValue(),/Draft only/);
  await click('Cancel',editor);
  await click('Edit',intro);
  assert.match(await source.inputValue(),/Hello from a component/);
  await click('Cancel',editor);
  await click('Delete',intro);
  await confirm();
  await intro.waitFor({state:'hidden'});
  console.log('PASS standalone opens shared editor without Dev mode, draft preview, HTML, CSS, JS and reopen');
  await create('Header','Shop navigation');
  await editor.waitFor();
  assert.equal(await editor.locator('h2').innerText(),'Shop navigation');
  assert.match(await source.inputValue(),/<nav/);
  await capture('header-code');
  await visual();
  const brand=page.getByLabel('Brand Name',{exact:true});
  await brand.fill('Bakery');
  await capture('editor');
  const save = async()=>{
    await page.click('button[onclick="saveProject()"]');
    await page.waitForFunction(()=>_saveState==='saved');
  };
  const sites=()=>page.evaluate(()=>STATE.projects.map(p=>getProjectData(p.id)));
  const openSite=async i=>{
    await page.locator('#view-dashboard.active').waitFor();
    await page.evaluate(i=>openEditor(STATE.projects[i].id),i);
    await page.click('#left-tab-add');
    if (!await page.locator('.classic-blocks').evaluate(el=>el.open)) await page.click('.classic-blocks summary');
  };
  const layouts=page.locator('.classic-blocks');
  const insert=async name=>{
    await page.click('#left-tab-add');
    await page.selectOption('#element-position','page');
    await click(name,layouts);
  };
  assert.equal(await page.locator('[onclick*="saveAndPlace"],#view-editor [onclick*="openComponents"]').count(),0);
  await save();
  await page.click('#editor-back-btn');
  await click('Close',dialog);
  for (const [i,site] of (await sites()).entries()) {
    assert.equal(site.pages[0].blocks.length,0);
    await openSite(i);
    await insert('Shop navigation');
    await page.evaluate(()=>switchPage(1));
    await insert('Shop navigation');
    await insert('Shop navigation');
    await save();
    await page.click('#editor-back-btn');
  }
  const [first,second]=await sites();
  assert.equal(first.pages[0].blocks[0].type,'nav');
  assert.equal(first.pages[1].blocks[0].type,'heading');
  assert.match(second.pages[1].codeHTML,/Bakery/);
  await click('Components');
  await click('Edit',dialog.getByRole('group',{name:'Shop navigation'}));
  await visual();
  await brand.fill('Cafe');
  await componentView.click();
  await editor.waitFor();
  assert.match(await source.inputValue(),/Cafe/);
  assert.match((await sites())[1].pages[1].codeHTML,/Bakery/);
  await page.click('.editor-header button[onclick="saveProject()"]');
  await dialog.waitFor();
  const updated=await sites();
  for (const site of updated) {
    for(const part of site.pages.flatMap(p=>p.blocks).filter(b=>b.type==='nav')) {
      assert.equal(site.navbars[part.props.navbarId].brand,'Cafe');
    }
  }
  assert.match(updated[1].pages[1].codeHTML,/Keep me/);
  assert.equal(updated[1].pages[1].codeHTML.match(/<!--fw-component:/g).length,2);
  assert.match(updated[1].pages[1].codeHTML,/Cafe/);
  assert.doesNotMatch(updated[1].pages[1].codeHTML,/Bakery/);
  console.log('PASS Save only, direct insert, multiple copies, authored HTML and cross-site header edits');
  await create('Contact form','Requests');
  await visual();
  await page.getByLabel('Recipient Email',{exact:true}).fill('test@example.org');
  await save();
  await page.click('#editor-back-btn');
  const requests=dialog.getByRole('group',{name:'Requests'});
  const download=page.waitForEvent('download');
  await click('Download ZIP',requests);
  const path=await (await download).path();
  await capture('library');
  await click('Import ZIP',dialog);
  await page.setInputFiles('#existing-site-upload',{name:'requests.zip',mimeType:'application/zip',buffer:await (await import('node:fs/promises')).readFile(path)});
  await page.locator('body.component-mode').waitFor();
  await visual();
  assert.equal(await page.getByLabel('Recipient Email',{exact:true}).inputValue(),'test@example.org');
  await page.click('#editor-back-btn');
  await page.setViewportSize({width:375,height:740});
  await dialog.waitFor();
  await capture('mobile');
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await click('Close',dialog);
  await capture('dashboard');
  await page.setViewportSize({width:1350,height:850});
  await page.getByLabel('Developer mode').check();
  await openSite(1);
  await page.fill('#element-search','requests');
  await capture('search');
  await page.locator('.classic-blocks .block-btn:visible').first().click();
  await page.fill('#element-search','');
  assert.equal(await page.evaluate(()=>layerPage().blocks.at(-1).props.mailtoEmail),'test@example.org');
  await page.evaluate(()=>selectBlock(layerPage().blocks.at(-1).id));
  await click('Save as component');
  await page.getByLabel('Component name').fill('Copied form');
  await confirm();
  await page.click('#btn-undo');
  assert.equal(await page.evaluate(()=>layerPage().blocks.length),1);
  assert.equal(await page.evaluate(()=>LS.keys().filter(k=>k.startsWith('proj_component-')).length),4);
  // Check the original copy and the independent image and child IDs on other pages.
  await page.evaluate(()=>{
    const image={id:uid(),name:'mark.png',dataURL:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRz0AAAAASUVORK5CYII='};
    _projectData.images.push(image);
    const section=mkBlock('section',{blocks:[mkBlock('heading'),mkBlock('image',{src:imageRef(image.id)})]});
    layerPage().blocks.push(section);
    refreshDesignEditor();
    selectBlock(section.id);
  });
  await click('Save as component');
  await page.getByLabel('Component name').fill('Nested section');
  await confirm();
  await page.getByRole('button',{name:'Unlink component'}).waitFor();
  await save();
  await page.click('#editor-back-btn');
  await openSite(0);
  for (let i=0;i<2;i++) {
    await page.evaluate(i=>switchPage(i),i);
    await insert('Nested section');
  }
  await capture('elements');
  await save();
  const [cafe,bakery]=await sites();
  assert.equal(cafe.images.length,1);
  assert.notEqual(cafe.images[0].id,bakery.images[0].id);
  for (const p of cafe.pages) {
    const section=p.blocks.at(-1);
    assert.equal(section.type,'section');
    assert.equal(section.props.blocks[1].props.src,'fw-image:'+cafe.images[0].id);
  }
  assert.notEqual(cafe.pages[0].blocks.at(-1).props.blocks[0].id,cafe.pages[1].blocks.at(-1).props.blocks[0].id);
  await click('Edit Nested section component code',layouts);
  const html=await source.inputValue();
  assert.match(html,/Section Title/);
  await source.fill(html.replace('Section Title','Across sites'));
  await page.frameLocator('#section-code iframe').getByText('Across sites').waitFor();
  await click('Save component',editor);
  await editor.waitFor({state:'hidden'});
  for (const site of await sites()) for (const p of site.pages.filter(p=>!p.codeHTML)) {
    assert.equal(p.blocks.at(-1).props.blocks[0].props.text,'Across sites');
  }
  await save();
  await page.click('#editor-back-btn');
  await click('Components');
  const nestedOriginal=dialog.getByRole('group',{name:'Nested section'});
  await click('Edit',nestedOriginal);
  await editor.waitFor();
  await source.fill((await source.inputValue()).replace('Across sites','From the dashboard'));
  await click('Save component',editor);
  await dialog.waitFor();
  for (const site of await sites()) for (const p of site.pages.filter(p=>!p.codeHTML)) {
    assert.equal(p.blocks.at(-1).props.blocks[0].props.text,'From the dashboard');
  }
  await page.setViewportSize({width:320,height:680});
  await click('+ Blank');
  await confirm();
  await page.locator('body.component-mode').waitFor();
  await editor.waitFor();
  await source.fill('<h1>Mobile component</h1>');
  await page.frameLocator('#section-code iframe').getByText('Mobile component').waitFor();
  await capture('mobile-code');
  assert.ok(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await visual();
  await page.click('[data-mob=add]');
  await page.click('#element-list [data-tag=h1]');
  await componentView.click();
  await editor.waitFor();
  assert.equal(await editor.locator('#preset-part option').count(),2);
  assert.match(await source.inputValue(),/Mobile component/);
  await visual();
  await save();
  await page.click('#editor-back-btn');
  await click('Close',dialog);
  await page.evaluate(()=>openEditor(STATE.projects[0].id));
  await page.click('[data-mob=add]');
  await page.fill('#element-search','Nested section');
  await capture('mobile-elements');
  assert.ok(await layouts.evaluate(el=>el.scrollWidth<=el.clientWidth));
  await click('Edit Nested section component code',layouts);
  await editor.waitFor();
  await click('Cancel',editor);
  // Verify a conflict in one tab cancels the entire multi-site write.
  assert.ok(await page.evaluate(async()=>{
    const [a,b]=STATE.projects.map(p=>'proj_'+p.id);
    const first=LS.get(a),second=LS.get(b);
    const changes=new Map([[a,{...first,name:'Overwrite'}],[b,{...second,name:'Overwrite'}]]);
    await ProjectStorage.transaction(['projects'],tx=>tx.objectStore('projects').put({...second,name:'Other tab'},b));
    try {await ProjectStorage.saveBatch(changes);return false;} catch {
      const after=new Map(await ProjectStorage.readProjects(ProjectStorage.db));
      return after.get(a).name===first.name && after.get(b).name==='Other tab' && LS.get(a).name===first.name;
    }
  }));
  assert.deepEqual(errors,[]);
  console.log('Components passed. Header, linked copies, code, HTML, updates, contact form, ZIP, mobile library, site insert, capture and undo.');
} catch(error) {
  await capture('failure');
  throw error;
} finally {
  await browser.close();
}
