// Preview-only actions must leave the project and editor history alone.
import assert from 'node:assert/strict';
import {codeInput} from './section-editor-test.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
const errors=[];
async function start(fw=false,phone=false) {
  const p=await browser.newPage({viewport:phone?{width:320,height:654}:{width:1440,height:880},
    hasTouch:phone,isMobile:phone,reducedMotion:'reduce'});
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  p.setDefaultTimeout(5500);
  await p.goto('http://127.0.0.1:8873/build/');
  await p.getByRole('button',{name:'Create New Website'}).click();
  if (fw) {
    await p.getByText('FW starter',{exact:true}).click();
    await p.getByText('Start from scratch',{exact:true}).click();
  } else await p.click('#setup-create-button');
  const frame=p.frameLocator(fw?'#canvas-iframe':'#source-visual iframe');
  const props=p.locator('#props-panel');
  const play=name=>props.getByRole('button',{name:'Play once · '+name,exact:true});
  const reload=p.getByRole('button',{name:'Reload preview',exact:true});
  const source=()=>p.evaluate(()=>[JSON.stringify(_projectData),_undoStack.length,_redoStack.length,activeLayer]);
  const capture=async name=>{
    if (process.env.CAPTURE_DIR) await p.screenshot({path:process.env.CAPTURE_DIR+'/'+name+'.png'});
  };
  return {p,frame,play,source,reload,capture};
}
const waitForReplay=el=>el.evaluate(node=>new Promise((resolve,reject)=>{
  const start=performance.now();
  function check() {
    const active=node.getAnimations().find(a=>!a.animationName);
    if (active && active.currentTime>0) {
      const {duration,iterations,delay,direction}=active.effect.getTiming();
      return resolve({duration,iterations,delay,direction});
    }
    if (performance.now()-start>2500) return reject(Error('No replay animation'));
    requestAnimationFrame(check);
  }
  check();
}));
try {
  const {p,frame,play,source,reload,capture}=await start();
  await p.click('[data-editor=both]');
  const live=codeInput(p,p.locator('#live-editor .cm-content'));
  const html='<style>@keyframes bounce {from {translate:0 20px} to {translate:0 0}} '+
    '@keyframes fade {from {opacity:.2} to {opacity:1}} '+
    'p{animation:bounce 5s linear infinite,fade 2s ease-in 8s infinite reverse}</style>'+
    '<p>First</p><p>Second</p><script>document.querySelector("p").textContent="JS ran"</script>';
  await live.fill(html);
  const first=frame.getByText('First',{exact:true}),second=frame.getByText('Second',{exact:true});
  await first.click({force:true}); // This paragraph never stops moving.
  await play('fade').waitFor();
  await capture('actions');
  const initial=await source();
  const selectedCSS=await live.inputValue();
  const clocks=()=>second.evaluate(el=>el.getAnimations().map(a=>a.startTime));
  const unchanged=await clocks();
  await play('fade').click();
  assert.deepEqual(await waitForReplay(first),{duration:2000,iterations:1,delay:0,direction:'reverse'});
  assert.equal(await first.evaluate(el=>el.getAnimations().length),3);
  assert.deepEqual(await clocks(),unchanged);
  assert.ok(await p.locator('#motion-tools').isHidden());
  await p.getByRole('button',{name:'Stop preview · fade'}).click();
  await play('fade').waitFor();
  await play('bounce').click();
  assert.equal((await waitForReplay(first)).duration,5000);
  assert.deepEqual(await clocks(),unchanged);
  assert.deepEqual(await source(),initial);
  await first.evaluate(el=>el.dataset.test='before');
  await reload.click();
  await frame.locator('p:not([data-test])').first().waitFor();
  await play('bounce').waitFor();
  assert.deepEqual(await source(),initial);
  assert.equal(await first.evaluate(el=>el.getAnimations().length),2);
  assert.equal(await live.inputValue(),selectedCSS);
  assert.equal(await p.evaluate(()=>layerPage().codeHTML),html);
  console.log('PASS independent playback and stop, multiple animations, shared rules, reload, selection and history');
  await p.click('[data-mode=code]');
  const editor=codeInput(p,p.locator('#code-editor .cm-content'));
  const preview=p.frameLocator('#site-preview iframe');
  await preview.getByText('First').waitFor();
  await reload.click();
  await preview.getByText('First').waitFor();
  await p.click('#preview-run');
  await preview.getByText('JS ran').waitFor();
  await preview.getByText('JS ran').evaluate(el=>el.textContent='Changed by script');
  await reload.click();
  await preview.getByText('JS ran').waitFor();
  const changed=html.replace('First','Draft');
  await editor.fill(changed);
  await reload.click();
  await preview.getByText('Draft').waitFor();
  assert.equal(await editor.inputValue(),changed);
  console.log('PASS reload in Code, script permission and latest unsaved draft');
  await p.close();

  for (const fw of [false,true]) {
    const t=await start(fw,!fw);
    const q=t.p;
    if (!fw) await q.tap('[data-mob=add]');
    await q.click('#element-list [data-tag=h1]');
    if (!fw) await q.tap('[data-mob=props]');
    await q.click('.motion-open button');
    await q.click('#motion-frames button[value="100"]');
    if (!fw) await q.tap('[data-mob=props]');
    await q.locator('#props-panel').getByLabel('Rotate',{exact:true}).fill('20deg');
    if (!fw) await q.tap('[data-mob=canvas]');
    const before=await t.source();
    await t.reload.click();
    await t.frame.locator('h1:not([data-motion-editing])').waitFor();
    assert.deepEqual(await t.source(),before);
    if (!fw) await q.tap('[data-mob=props]');
    const quick=t.play('move-h1');
    await quick.scrollIntoViewIfNeeded();
    await t.capture(fw?'fw':'phone-properties');
    await quick.click();
    const heading=t.frame.locator('h1');
    assert.equal((await waitForReplay(heading)).duration,1000);
    assert.ok(await heading.isVisible());
    await t.capture(fw?'fw-playing':'phone-playing');
    if (!fw) {
      const box=await t.reload.boundingBox();
      assert.ok(box.width>=40 && box.height>=40 && box.x>=0 && box.x+box.width<=320);
    }
    await q.waitForFunction(()=>!document.querySelector('.motion-quick.playing'));
    assert.equal(await heading.evaluate(el=>el.getAnimations().length),0);
    assert.deepEqual(await t.source(),before);
    console.log('PASS explicit playback under reduced motion, natural completion and timeline reload',fw?'FW':'phone');
    await q.close();
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
