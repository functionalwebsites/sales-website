// Serve the packaged product on port 8873. Isolated profiles, no uploads or OS shares.
import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
const base='http://127.0.0.1:8873/build/';
const errors=[];
const button=(p,name)=>p.getByRole('button',{name,exact:true});
async function device(mobile) {
  const profile=await browser.newContext({viewport:mobile ? {width:390,height:844} : {width:1366,height:800},hasTouch:mobile,isMobile:mobile});
  const page=await profile.newPage();
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(6500);
  await page.goto(base);
  await page.locator('#projects-empty').waitFor();
  return page;
}
async function upload(p,buffer) {
  await p.setInputFiles('#existing-site-upload',{name:'project.zip',mimeType:'application/zip',buffer});
  await p.waitForSelector('dialog.transfer-dialog[open]');
}
async function shot(p,name) {
  if (process.env.CAPTURE_DIR) await p.screenshot({path:process.env.CAPTURE_DIR+'/'+name+'.png'});
}
try {
  const desk=await device(false), phone=await device(true);
  await button(desk,'Create New Website').click();
  await desk.fill('#new-project-name','Pencil & Paper');
  await desk.click('#setup-create-button');
  await desk.click('#canvas-width input[type=number]');
  await desk.fill('#canvas-width input[type=number]','305');
  await desk.evaluate(async()=>{
    _projectData.pages[0].codeHTML=plainDocument('Pencil & Paper').replace('</body>','<h1>Field notes</h1><button onclick="this.textContent=42">Test</button></body>');
    sourceState().added={'style.css':'h1 { color: navy }','site.js':'let a=1','obsolete.txt':'old'};
    await saveProject(true);
    showDashboard();
  });
  assert.ok(await desk.locator('.project-name[data-icon=folder]').isVisible());
  await desk.click('.project-actions button[aria-label^="Edit"]');
  await desk.evaluate(()=>canvasWidth.setWidth(305));
  for (const width of [320,390,428]) {
    await desk.setViewportSize({width,height:800});
    await desk.waitForFunction(()=>document.querySelector('#source-visual iframe').clientWidth===innerWidth);
    assert.ok(await desk.locator('#canvas-width').isHidden());
    assert.ok(await desk.evaluate(()=>[...document.querySelectorAll('.editor-header button,.mob-tab')].filter(e=>e.getClientRects().length).every(e=>{
      const box=e.getBoundingClientRect();
      return box.height>=44 && box.left>=0 && Math.round(box.right)<=innerWidth && parseFloat(getComputedStyle(e).fontSize)>=14;
    })));
  }
  await desk.click('#phone-test');
  const frame=desk.frameLocator('#full-site-preview iframe');
  await frame.getByText('Test',{exact:true}).click();
  await frame.getByText('42',{exact:true}).waitFor();
  assert.ok(await desk.locator('#full-width').isHidden());
  await desk.click('#full-site-preview button');
  await desk.setViewportSize({width:1366,height:800});
  await desk.waitForFunction(()=>document.querySelector('#source-visual iframe').clientWidth===305);
  await desk.click('#editor-back-btn');
  assert.ok(await phone.locator('#btn-unlock-pro').isHidden());
  await phone.click('.menu-toggle');
  assert.ok(await phone.locator('#site-nav button').isVisible());
  await phone.click('.menu-toggle');
  console.log('PASS mobile controls, interactive test and desktop width restoration');

  await desk.click('.project-actions button[aria-label^="Send"]');
  const qr=desk.locator('.transfer-scan svg');
  await qr.waitFor();
  await desk.addScriptTag({path:'funweb/qrweb/vendor/jsQR.js'});
  const link=await qr.evaluate(async svg=>{
    const img=new Image();
    img.src='data:image/svg+xml,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await img.decode();
    const canvas=document.createElement('canvas');
    const n=canvas.width=canvas.height=img.naturalWidth;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(img,0,0);
    return jsQR(ctx.getImageData(0,0,n,n).data,n,n)?.data;
  });
  assert.ok(link.startsWith(base+'#fw1='));
  await desk.keyboard.press('Escape');
  await phone.goto(link);
  await button(phone,'Add website').waitFor();
  assert.equal(phone.url(),base);
  assert.equal(await phone.evaluate(()=>STATE.projects.length),0);
  await button(phone,'Cancel').click();
  await phone.goto(link);
  await button(phone,'Add website').click();
  await phone.waitForSelector('#view-editor.active');
  await phone.reload();
  await phone.waitForSelector('#view-editor.active');
  assert.equal(await phone.evaluate(()=>_projectData.sourceFiles.added['site.js']),'let a=1');
  console.log('PASS QR decode, link cleanup, cancel, explicit accept, persistence');

  await phone.evaluate(()=>{
    _projectData.pages[0].codeHTML=_projectData.pages[0].codeHTML.replace('Field notes','Phone edit');
    sourceState().added['style.css']='h1 { color: red }';
    delete sourceState().added['obsolete.txt'];
    sourceState().added['readme.txt']='new file';
    Object.defineProperties(navigator,{
      canShare:{value:()=>true},
      share:{value:async({files})=>{window.testFile=files[0];}}
    });
  });
  await phone.click('.builder-menu-toggle');
  await phone.click('#mob-overflow-menu .send-site');
  await button(phone,'Share ZIP').click();
  const zip=Buffer.from(await phone.evaluate(async()=>Array.from(new Uint8Array(await window.testFile.arrayBuffer()))));
  await desk.click('.project-actions button[aria-label^="Edit"]');
  await desk.evaluate(async()=>{
    _projectData.pages[0].codeHTML=_projectData.pages[0].codeHTML.replace('Field notes','Desktop edit');
    sourceState().added['site.js']='let a=2';
    await saveProject(true);
    showDashboard();
  });
  const local=()=>desk.evaluate(()=>getProjectData(STATE.projects[0].id));
  const before=await local();
  const stale=await desk.context().newPage();
  await stale.goto(base);
  await stale.click('.project-actions button[aria-label^="Edit"]');
  await upload(desk,zip);
  await button(desk,'Cancel').click();
  assert.deepEqual(await local(),before);
  await upload(desk,zip);
  const row=name=>desk.locator('.transfer-files li').filter({has:desk.getByText(name,{exact:true})});
  await button(desk,'Select newer files').click();
  await shot(desk,'review');
  assert.equal(await row('site.js').locator('select').inputValue(),'local');
  assert.equal(await row('style.css').locator('select').inputValue(),'incoming');
  assert.equal(await row('readme.txt').locator('select').inputValue(),'incoming');
  assert.equal(await row('obsolete.txt').locator('select').inputValue(),'local');
  assert.equal(await row('index.html').locator('select').inputValue(),'');
  assert.ok(await button(desk,'Apply changes').isDisabled());
  await row('index.html').locator('summary').click();
  await row('index.html').getByText(/Phone edit/).waitFor();
  await row('index.html').locator('select').selectOption('incoming');
  await button(desk,'Apply changes').click();
  await desk.waitForSelector('#view-editor.active');
  const merged=await local();
  assert.match(merged.pages[0].codeHTML,/Phone edit/);
  assert.deepEqual(merged.sourceFiles.added,{'style.css':'h1 { color: red }','site.js':'let a=2','obsolete.txt':'old','readme.txt':'new file'});
  assert.deepEqual(await desk.evaluate(async()=>(await ProjectStorage.revisions(STATE.currentProjectId))[0].data),before);
  assert.equal(await stale.evaluate(async()=>{
    _projectData.pages[0].codeHTML='Stale tab';
    return saveProject(true);
  }),false);
  await stale.close();
  await desk.reload();
  await desk.waitForSelector('#view-editor.active');
  assert.deepEqual(await local(),merged);
  console.log('PASS share-sheet file, ZIP return, mixed edits, conflict excerpts, guarded deletion and restore point');

  await desk.click('#editor-back-btn');
  await upload(desk,zip);
  await button(desk,'Save as copy').click();
  await desk.waitForSelector('#view-editor.active');
  assert.equal(await desk.evaluate(()=>STATE.projects.length),2);
  assert.deepEqual(await local(),merged);
  await desk.evaluate(async()=>{
    sourceState().added['large.txt']='x'.repeat(300000);
    await saveProject(true);
    showDashboard();
  });
  await desk.locator('.project-actions button[aria-label^="Send"]').first().click();
  await desk.locator('.transfer-scan').getByText(/Use the ZIP/).waitFor();
  assert.equal(await desk.locator('.transfer-scan svg').count(),0);
  await desk.keyboard.press('Escape');
  await desk.goto(base+'#fw1=broken');
  await desk.getByText(/Could not read the transfer/).waitFor();
  assert.equal(await desk.evaluate(()=>STATE.projects.length),2);
  console.log('PASS independent copy, ZIP fallback and malformed link rejection');

  // A generated site must preserve its visual block tree and embedded media.
  const archive=await desk.evaluate(async()=>{
    const data=createBlankProjectData('Sketchbook');
    const image={id:uid(),name:'cover.gif',type:'image/gif',dataURL:'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='};
    data.images.push(image);
    data.favicons=[{name:'favicon.gif',rel:'icon',type:image.type,dataURL:image.dataURL}];
    data.pages[0].blocks=[mkBlock('heading',{text:'Cover'})];
    await saveWebsite(uid(),data);
    renderDashboard();
    const meta=STATE.projects.at(-1);
    const {zip}=createProjectArchive(meta.id,getProjectData(meta.id));
    return Array.from(await zip.generateAsync({type:'uint8array'}));
  });
  await upload(desk,Buffer.from(archive));
  await button(desk,'Open local site').click();
  await desk.waitForSelector('#view-editor.active');
  const result=await desk.evaluate(()=>{
    const original=getProjectData(STATE.currentProjectId);
    const meta=STATE.projects.at(-1);
    const remote=structuredClone(original);
    remote.pages[0].blocks[0].props.text='New heading';
    remote.globalCSS='body { color: purple }';
    remote.sourceFiles={paths:{'js/main.js':null},edits:{},added:{}};
    const transfer=projectVersions.savedMeta(meta,remote).transfer;
    const {changes,merge}=projectVersions.compare(meta,original,remote,transfer);
    const merged=merge(changes.filter(row=>row.suggest).map(row=>row.key));
    return [merged.data.pages[0].blocks[0].props.text,merged.data.globalCSS,
      publicSiteFiles(merged.data).has('js/main.js'),merged.data.images[0].dataURL===original.images[0].dataURL];
  });
  assert.deepEqual(result,['New heading','body { color: purple }',true,true]);
  assert.deepEqual(errors,[]);
  console.log('PASS identical ZIP with media, visual blocks, generated CSS and protected script deletion');
} finally { await browser.close(); }
