// Local, isolated projects. Only the sandbox runs practice JavaScript.
import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const errors=[];
  const page=await browser.newPage({viewport:{width:1366,height:800},reducedMotion:'reduce'});
  page.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
  page.setDefaultTimeout(5000);
  await page.goto('http://127.0.0.1:8873/build/');
  const create=()=>page.getByRole('button',{name:'Create New Website'}).click();
  await create();
  assert.ok(await page.isChecked('#setup-learn'));
  await page.fill('#new-project-name','Learning');
  await page.getByText('Plain HTML',{exact:true}).click();
  await page.click('#setup-create-button');
  const tip=text=>page.locator('#learn-term').filter({hasText:text}).waitFor();
  const action=text=>page.locator('#learn-action').filter({hasText:text}).click();
  await tip('Start small');
  for (const [query,tag] of [['photo','img'],['menu','nav']]) {
    await page.fill('#element-search',query);
    assert.ok(await page.isVisible('#element-list [data-tag='+tag+']'));
  }
  await action('Find a heading');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.tag),'h1');
  assert.doesNotMatch(await page.evaluate(()=>layerPage().codeHTML),/<h1/);
  await page.keyboard.press('Enter');
  await action('Name this heading');
  await page.keyboard.insertText('Cats at home');
  await action('Find a paragraph');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.tag),'p');
  await page.keyboard.press('Enter');
  await tip('<p>');
  await action('Find in Layers');
  assert.ok(await page.locator('#layout-list [role=treeitem]:focus').count());
  await page.fill('#style-height','82px');
  await tip('height: 82px');
  await page.click('[data-mode=code]');
  const source=()=>page.evaluate(()=>sourceEditor.value);
  const html=await source();
  assert.match(html,/<h1>Cats at home<\/h1>/);
  const place=async(text,expected)=>{
    await page.evaluate(text=>sourceEditor.select(sourceEditor.value.indexOf(text)+1),text);
    await tip(expected);
  };
  await place('<h1','<h1>');
  await page.locator('#code-editor .cm-content').press('ControlOrMeta+a');
  const authored=html.replace('</head>','<style>p { color: red; }</style></head>')
    .replace('</body>','<!--A note--><script>const message = document.querySelector("p");</script></body>');
  await page.keyboard.insertText(authored);
  await place('color','color');
  await place('A note','Comment');
  await place('querySelector','querySelector');
  console.log('PASS plain language search, optional guided steps, Layers, CSS control and HTML, CSS, JS cursor tips');
  await page.click('#learn-play');
  const preview=page.frameLocator('#learn-lab iframe');
  const practice=page.locator('#lab-code .cm-content:visible');
  const reveal=preview.getByRole('button',{name:'Show Answer',exact:true});
  await preview.getByText('What is the DOM?',{exact:true}).waitFor();
  await page.locator('#lab-dom').filter({hasText:'What is the DOM?'}).waitFor();
  await reveal.click();
  await page.locator('#lab-dom mark').filter({hasText:'Document Object Model'}).waitFor();
  assert.match(await preview.locator('p').innerText(),/tree of objects/);
  assert.match(await practice.innerText(),/What is the DOM/);
  for (const [width,height] of [[1366,768],[1280,720],[390,844],[375,667],[320,568],[844,390]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const fits=await page.locator('#learn-lab').evaluate(dialog=>{
      const dom=dialog.querySelector('#lab-dom');
      return dialog.scrollHeight<=dialog.clientHeight+1 && dialog.scrollWidth<=dialog.clientWidth+1 &&
        dom.getBoundingClientRect().bottom<=dialog.querySelector('.modal-actions').getBoundingClientRect().top+1 &&
        dom.scrollHeight<=dom.clientHeight+1;
    });
    assert.ok(fits,`Playground overflow at ${width}×${height}`);
    assert.ok(await preview.locator('html').evaluate(el=>el.scrollHeight<=el.clientHeight+1),`Preview overflow at ${width}×${height}`);
  }
  await page.setViewportSize({width:1366,height:800});
  await preview.getByRole('button',{name:'Show Question'}).click();
  await preview.getByText('What is the DOM?',{exact:true}).waitFor();
  const write=async(key,text)=>{
    await page.click('#learn-lab [data-lang='+key+']');
    await practice.press('ControlOrMeta+a');
    await page.keyboard.insertText(text);
  };
  await write('css','p { color: tomato; }');
  await write('js','document.querySelector("p").textContent = "Hello!";');
  await practice.press('ControlOrMeta+Enter');
  await preview.getByText('Hello!',{exact:true}).waitFor();
  assert.equal(await preview.locator('p').evaluate(el=>getComputedStyle(el).color),'rgb(255, 99, 71)');
  await page.click('#lab-close');
  assert.equal(await source(),authored);
  await page.setViewportSize({width:375,height:740});
  await page.click('[data-mob=props]');
  await page.click('#learn-play');
  assert.match(await practice.innerText(),/Hello!/);
  assert.equal(await page.locator('#learn-lab iframe').getAttribute('srcdoc'),null);
  assert.ok(await page.locator('#learn-lab .modal').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await write('html','<p>Question</p>');
  await page.click('#lab-run');
  await preview.getByText('Hello!',{exact:true}).waitFor();
  await page.click('#lab-close');
  assert.equal(await source(),authored);
  assert.deepEqual(await page.evaluate(()=>[...publicSiteFiles(_projectData).keys()]),['index.html']);
  await page.uncheck('#learn-toggle');
  assert.ok(!await page.isVisible('#learn-tips'));
  await page.evaluate(()=>saveProject(true));
  await page.reload();
  await page.locator('#view-editor').waitFor();
  assert.ok(!await page.isChecked('#learn-toggle'));
  await page.evaluate(()=>showDashboard());
  await create();
  assert.ok(!await page.isChecked('#setup-learn'));
  assert.deepEqual(errors,[]);
  console.log('PASS live DOM, practice drafts, explicit Run, desktop and phone, project isolation and opt-out across reload');
} finally {
  await browser.close();
}
