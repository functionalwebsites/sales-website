// Run against the packaged local builder. No credentials or production projects needed.
import assert from 'node:assert/strict';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const page = await browser.newPage({viewport:{width:1440,height:880},reducedMotion:'reduce'});
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:8873/build/');
  await page.locator('#projects-empty').waitFor();
  await page.getByRole('button',{name:'Create New Website'}).click();
  await page.getByText('FW starter',{exact:true}).click();
  await page.getByText('Start from scratch',{exact:true}).click();
  const canvas = page.frameLocator('#canvas-iframe');
  const preview = page.frameLocator('#site-preview iframe');
  const editor = page.locator('#code-editor .cm-content');
  const source = {
    inputValue:()=>page.evaluate(()=>sourceEditor.value),
    isVisible:()=>editor.isVisible(),
    fill:async value=>{
      await editor.focus();
      await editor.press('ControlOrMeta+a');
      await page.keyboard.insertText(value);
    }
  };
  const code = () => page.click('[data-mode=code]');
  const visual = () => page.click('[data-mode=visual]');
  const pick = name => page.locator('#file-tree').getByRole('button',{name,exact:true}).click();
  async function action(name,path) {
    await page.click('#'+name+'-file');
    if (path) await page.fill('#file-dialog input',path);
    await page.click('#file-dialog [type=submit]');
  }
  await canvas.locator('.fw-empty').waitFor();
  assert.equal(await page.locator('#view-dashboard [data-developer-mode]').count(),1);
  assert.equal(await page.locator('.editor-header [data-developer-mode]').count(),0);
  assert.equal(await page.locator('#file-system').isVisible(),false);
  await page.locator('.section-presets summary').click();
  await page.getByRole('button',{name:'Bento Grid',exact:true}).click();
  await canvas.getByText('Your big idea').waitFor();
  await code();
  const panes = await page.locator('#mode-visual > div').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().x));
  assert.ok(panes[0]<panes[1] && panes[1]<panes[2]);
  const first = await source.inputValue();
  assert.match(first,/Your big idea/);
  assert.doesNotMatch(first,/<h2[^>]* style=/);
  assert.match(first,/\.fw-heading-1 \{\n\s+font-family:/);
  await preview.getByText('Your big idea').waitFor();
  await page.click('#preview-text');
  await preview.locator('h2[contenteditable]').first().fill('Fish & chips');
  await page.waitForFunction(()=>sourceEditor.value.includes('Fish &amp; chips'));
  await source.fill((await source.inputValue()).replace('Fish &amp; chips','Second draft'));
  await preview.getByText('Second draft').waitFor();
  await pick('pages.css');
  await source.fill('h2 {color: rgb(45, 0, 150) !important}');
  await preview.locator('h2.fw-heading').first().waitFor();
  const headingColor = async () => preview.locator('h2').first().evaluate(el=>getComputedStyle(el).color);
  await page.waitForTimeout(400);
  assert.equal(await headingColor(),'rgb(45, 0, 150)');
  await pick('index.html');
  await editor.press('ControlOrMeta+z');
  assert.match(await source.inputValue(),/Fish &amp; chips|Your big idea/);
  await editor.press('ControlOrMeta+Shift+z');
  assert.match(await source.inputValue(),/Second draft/);
  await pick('main.js');
  await source.fill("document.querySelector('h2').textContent = 'Script worked';");
  await page.click('#preview-run');
  await preview.getByText('Script worked').waitFor();
  await action('rename','js/demo.js');
  await pick('index.html');
  assert.match(await source.inputValue(), /src="js\/demo.js"/);
  await action('new','../bad.js');
  assert.ok(await page.locator('#file-dialog [role=alert]').textContent());
  await page.keyboard.press('Escape');
  await action('new','css/test.css');
  await source.fill('h2 { color: rgb(0, 100, 100) !important; }');
  const linkButton = page.getByRole('button',{name:'Link to page'});
  await linkButton.click();
  assert.equal(await linkButton.isVisible(),false);
  await page.waitForTimeout(350);
  assert.equal(await headingColor(),'rgb(0, 100, 100)');
  await action('rename','css/last.css');
  await pick('index.html');
  assert.match(await source.inputValue(),/css\/last.css/);
  await action('new','pages/about.html');
  assert.equal(await page.getByRole('button',{name:'Try example',includeHidden:true}).count(),0);
  await source.fill((await source.inputValue()).replace('</main>','<h1>Hello, world!</h1></main>'));
  await preview.getByText('Hello, world!').waitFor();
  assert.match(await source.inputValue(),/\.\.\/js\/demo.js/);
  await action('rename','pages/team.html');
  await action('delete');
  assert.equal(await page.locator('[title="pages/team.html"]').count(),0);
  await page.click('#btn-undo');
  await pick('team.html');
  assert.match(await source.inputValue(),/Hello, world!/);
  await pick('index.html');
  await visual();
  await page.click('#markup-warning [data-cancel]');
  assert.ok(await source.isVisible());
  await visual();
  await page.click('#markup-warning [data-continue]');
  await page.frameLocator('#source-visual iframe').getByText('Second draft').waitFor();
  assert.equal(await page.locator('#file-tree').isVisible(),false);
  await page.getByRole('button',{name:'Edit in Code',exact:true}).click();
  await page.evaluate(()=>saveProject(true));
  await page.reload();
  await page.locator('#source-visual:visible').waitFor();
  await code();
  const zip = await page.evaluate(async () => {
    const {zip} = createProjectArchive(STATE.currentProjectId,_projectData);
    const html = await zip.file(/\/index.html$/)[0].async('string');
    const names = Object.keys(zip.files);
    await importProjectZip(new File([await zip.generateAsync({type:'blob'})],'roundtrip.zip'));
    return {html,names};
  });
  assert.match(zip.html,/Second draft/);
  assert.ok(zip.names.some(n=>n.endsWith('/js/demo.js')));
  assert.ok(zip.names.some(n=>n.endsWith('/css/last.css')));
  assert.ok(!zip.names.some(n=>n.endsWith('/js/main.js')));
  await code();
  assert.match(await source.inputValue(),/Second draft/);
  await action('reset');
  assert.match(await source.inputValue(),/Your big idea/);
  await visual();
  await canvas.getByText('Your big idea').waitFor();
  console.log('PASS live HTML, CSS, JS, preview text, file actions, undo, reload, ZIP round trip and visual recovery');
  await code();
  const longPage = '<main style="height:3000px"><p>Long example</p></main>';
  await source.fill(longPage);
  await preview.getByText('Long example').waitFor();
  await preview.locator('body').evaluate(() => window.scrollTo(0,1050));
  await page.waitForFunction(()=>previewScroll===1050);
  await source.fill(longPage.replace('Long example','Scrolled example'));
  await preview.getByText('Scrolled example').waitFor();
  assert.equal(await preview.locator('body').evaluate(()=>window.scrollY),1050);
  await action('reset');
  await visual();
  console.log('PASS live preview preserves scroll while typing');
  for (const width of [1280,1060,980,768,390,320]) {
    await page.setViewportSize({width,height:800});
    await code();
    assert.ok(await page.locator('.editor-header').evaluate(el=>el.scrollWidth<=el.clientWidth));
    if (width<=767) {
      await page.click('button[data-pane=files]');
      await pick('demo.js');
      assert.ok(await source.isVisible());
      await page.click('button[data-pane=preview]');
      await page.click('#preview-run');
      await preview.getByText('Script worked').waitFor();
    }
    await visual();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS desktop and narrow header, file selection, script preview, mode switching');
} finally { await browser.close(); }
