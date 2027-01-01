// Run against the packaged local builder with an isolated browser profile.
import assert from 'node:assert/strict';
import {sectionEditor,codeInput} from './section-editor-test.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
try {
  const page=await browser.newPage({viewport:{width:1480,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:8873/build/');
  await theme('black','white');
  await page.getByLabel('Developer mode').check();
  await page.getByRole('button',{name:'Create New Website'}).click();
  await page.getByText('FW starter',{exact:true}).click();
  await page.getByText('Start from scratch',{exact:true}).click();
  await page.frameLocator('#canvas-iframe').locator('.fw-empty').waitFor();
  const black='rgb(0, 0, 0)', red='rgb(204, 0, 0)', blue='rgb(0, 0, 255)', green='rgb(0, 117, 0)';
  const papers={white:'rgb(255, 255, 255)',black,red:'rgb(255, 0, 0)',blue,green:'rgb(0, 255, 0)'};
  const channels=rgb=>rgb.match(/\d+/g).map(Number);
  function luminance(rgb) {
    const [r,g,b]=channels(rgb).map(value=>value/255).map(c=>c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  function contrast(a,b) {
    const x=luminance(a),y=luminance(b);
    return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
  }
  async function theme(background,text) {
    await page.evaluate(([paper,ink])=>{
      FWColors.select('background',paper);
      FWColors.select('text',ink);
    },[background,text]);
  }
  async function checkCanvas(slot) {
    const button=page.frameLocator('#canvas-iframe').locator(slot);
    await button.waitFor();
    for (const selector of ['.canvas-wrap','#canvas-frame','#canvas-iframe']) {
      const [color,image,border]=await page.locator(selector).evaluate(el=>{
        const style=getComputedStyle(el);
        return [style.backgroundColor,style.backgroundImage,style.borderTopWidth];
      });
      assert.equal(color,papers.white,selector);
      if (selector==='.canvas-wrap') assert.match(image,/image\/svg/);
      else {
        assert.equal(image,'none',selector);
        assert.equal(border,'0px',selector);
      }
    }
    assert.deepEqual(await button.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).color]),[papers.white,black]);
  }
  await checkCanvas('.fw-empty');
  await theme('white','black');
  const css='p { margin: 0; } /* style note */';
  const js='const count = 2; // script note';
  const html=`<!doctype html>
<html><head><title>Demo</title>
<style>${css}</style></head>
<body>
<!-- markup note -->
<p style="color:blue" onclick="go()">Hello &amp; welcome!</p>
<script>
${js}
</script>
</body></html>`;
  const texts={html,css,js};
  const colors={
    css:{'p { margin: 0; }':blue,'/* style note */':black},
    js:{'const count = 2;':green,'// script note':black}
  };
  colors.html={...colors.css,...colors.js,'<p style="':red,'</p>':red,'<!doctype html>':red,
    'color:blue':blue,'go()':green,'Hello &amp; welcome!':black,'Demo':black,'<!-- markup note -->':black};
  async function check(selector,language,background='white') {
    const field=page.locator(selector+' .cm-content');
    await field.waitFor();
    // A glyph inside the editable region would displace the caret and placeholders.
    assert.equal(await field.evaluate(el=>getComputedStyle(el,'::before').maskImage),'none');
    // The file editor draws its own cursor. Compact fields use the native caret.
    if (selector==='#code-editor') await page.locator(selector+' .cm-cursor').first().waitFor({state:'attached'});
    const rendered=await field.evaluate(el=>{
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      const ink=[];
      let text='',node;
      while ((node=walker.nextNode())) {
        text+=node.data;
        ink.push(...Array(node.data.length).fill(getComputedStyle(node.parentElement).color));
      }
      const editor=el.closest('.cm-editor');
      const cursor=editor.querySelector('.cm-cursor');
      const selection=getComputedStyle(el.querySelector('span') || el,'::selection');
      return {text,ink,paper:getComputedStyle(editor).backgroundColor,
        gutter:editor.querySelector('.cm-gutters') && getComputedStyle(editor.querySelector('.cm-gutters')).backgroundColor,
        selection:[selection.color,selection.backgroundColor],
        caret:cursor ? getComputedStyle(cursor).borderLeftColor : getComputedStyle(el).caretColor};
    });
    const neutral=['black','blue'].includes(background) ? papers.white : black;
    assert.equal(rendered.paper,papers[background]);
    if (rendered.gutter) assert.equal(rendered.gutter,rendered.paper);
    assert.equal(rendered.caret,neutral);
    assert.deepEqual(rendered.selection,[rendered.paper,neutral]);
    const palette={};
    for (const [sample,color] of Object.entries(colors[language])) {
      const start=rendered.text.indexOf(sample);
      assert.ok(start>=0,sample+' missing from '+rendered.text);
      const actual=new Set(rendered.ink.slice(start,start+sample.length));
      assert.equal(actual.size,1,sample);
      const [ink]=actual;
      const ratio=contrast(ink,rendered.paper);
      assert.ok(ratio>=4.5,`${sample} on ${background}: ${ratio}`);
      if (color===black) assert.equal(ink,neutral);
      else {
        if (background==='white') assert.equal(ink,color);
        const rgb=channels(ink);
        const channel=[red,green,blue].indexOf(color);
        assert.ok(rgb.every((v,i)=>i===channel || v<rgb[channel]),sample+' lost its language hue');
      }
      if (palette[color]) assert.equal(ink,palette[color]);
      palette[color]=ink;
    }
    return palette;
  }
  await page.locator('.section-presets summary').click();
  await page.getByRole('button',{name:'Edit Split Hero preset code'}).click();
  for (const language of ['html','css','js']) {
    await page.click('#section-code [data-lang='+language+']');
    await sectionEditor(page).fill(texts[language]);
    await check('#section-source',language);
    assert.deepEqual(await page.locator('#section-code [data-lang='+language+']').evaluate(el=>[
      getComputedStyle(el).backgroundColor,getComputedStyle(el,'::before').backgroundColor
    ]),[{html:red,css:blue,js:green}[language],papers.white]);
    await theme('green','black');
    await check('#section-source',language,'green');
    await theme('white','black');
  }
  await page.click('#section-code [data-cancel]');
  await theme('green','blue');
  await page.locator('.classic-blocks summary').click();
  await page.locator('[data-design="layout-text"] .block-btn').click();
  await checkCanvas('.fw-append:not(.fw-empty)');
  await page.click('#show-section-slots');
  await checkCanvas('.fw-insert:not(.fw-append)');
  if (process.env.CAPTURE_DIR) await page.screenshot({path:process.env.CAPTURE_DIR+'/canvas-green.png'});
  await page.click('#show-section-slots');
  await theme('white','black');
  const props=page.locator('#props-panel');
  const richText=codeInput(page,props.getByLabel('Content (HTML)'));
  await richText.fill('<p>Copy</p><!-- greeting -->');
  colors.rich={'<p>':red, Copy:black, '<!-- greeting -->':black};
  await check('[data-code-prop="content"]','rich');
  await page.locator('#element-list [data-tag=h1]').click();
  const inline=codeInput(page,props.getByLabel('Inline CSS'));
  await inline.fill('color: red; /* sample */');
  colors.inline={'color: red;':blue,'/* sample */':black};
  await check('.css-declarations','inline');
  await theme('blue','white');
  await check('.css-declarations','inline','blue');
  await theme('white','black');
  await page.click('[data-mode=code]');
  const editor=page.locator('#code-editor .cm-content');
  for (const [language,name] of [['css','css/pages.css'],['js','js/main.js'],['html','index.html']]) {
    await page.locator('#file-tree [data-file="'+name+'"]').click();
    await editor.press('ControlOrMeta+a');
    await page.keyboard.insertText(texts[language]);
    await check('#code-editor',language);
  }
  await editor.press('ControlOrMeta+Home');
  for (const background of Object.keys(papers)) {
    let expected;
    for (const text of Object.keys(papers)) {
      if (text===background) continue;
      await theme(background,text);
      const palette=await check('#code-editor','html',background);
      const marks=await page.evaluate(()=>{
        const icon=selector=>getComputedStyle(document.querySelector(selector),'::before');
        const glyphs=['#file-path','[data-file="css/pages.css"]','[data-file="js/main.js"]'].map(icon);
        return {
          colors:glyphs.map(style=>style.backgroundColor),
          shapes:new Set(glyphs.map(style=>style.maskImage).filter(value=>value!=='none')).size,
          selected:icon('#file-tree [aria-current=true]').backgroundColor,
          tag:getComputedStyle(document.querySelector('#element-list code')).color
        };
      });
      assert.equal(marks.shapes,3);
      assert.deepEqual(marks.colors,[palette[red],palette[blue],palette[green]]);
      assert.equal(marks.tag,palette[red]);
      assert.equal(marks.selected,papers[background]);
      if (expected) assert.deepEqual(palette,expected);
      expected=palette;
    }
    const minimum=Math.min(...Object.values(expected).map(ink=>contrast(ink,papers[background])));
    console.log('PASS',background,'minimum contrast',minimum.toFixed(2));
    if (process.env.CAPTURE_DIR) await page.screenshot({path:process.env.CAPTURE_DIR+'/syntax-'+background+'.png'});
  }
  await theme('white','black');
  await page.locator('#file-tree [data-file="robots.txt"]').click();
  await editor.press('ControlOrMeta+a');
  await page.keyboard.insertText('Plain text <not-a-tag>');
  colors.plain={'Plain text <not-a-tag>':black};
  await check('#code-editor','plain');
  assert.deepEqual(errors,[]);
  console.log('PASS mixed code, embedded attributes, plain text, comments, separate files and component tabs across palettes');
} finally {await browser.close();}
