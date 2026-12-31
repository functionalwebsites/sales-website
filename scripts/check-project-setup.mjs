import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const storage = new Map(), nodes = new Map();
const buttons = [{disabled:false},{disabled:true}];
const get = id => {
  if (!nodes.has(id)) nodes.set(id, { value:'', files:[], checked:true, hidden:false, textContent:'' });
  return nodes.get(id);
};
const context = vm.createContext({ console, URL, URLSearchParams, setTimeout, clearTimeout,
  location:{origin:'https://audit.test'},
  localStorage:{ getItem:k=>storage.get(k)||null, setItem:(k,v)=>storage.set(k,String(v)), removeItem:k=>storage.delete(k) },
  document:{getElementById:get,querySelectorAll:()=>buttons}
});
context.window = context;
for (const file of ['core','renderers','props-panel','site-settings','design-tools','dashboard-import','project-setup']) {
  vm.runInContext(await readFile(`build/js/${file}.js`,'utf8'),context,{filename:file});
}
const setup = { name:'Setup QA',brandName:'Example Studio',author:'Alex',description:'A description',
  template:'guided',brief:{businessType:'local-service',tone:'friendly',primaryCta:'Get in touch',location:'Orange County'},
  brand:{accent:'#b9482e',btnPrimary:'#b9482e',pageBg:'#ffffff',sectionBg:'#f8f8f8',textDark:'#111111',accentText:'#ffffff',btnPrimaryText:'#ffffff'},
  headline:'Made for you & your team',intro:'A useful <example> introduction.',typeStyle:'editorial' };
vm.runInContext("_brandContext = {accent:'#123456'}; _projectNameContext='Existing project';",context);
const beforeContext = vm.runInContext('JSON.stringify([_brandContext,_projectNameContext])',context);
const project = context.buildWebsiteSetupProject(setup);
assert.equal(project.pages.length,4);
assert.equal(project.brand.accent,'#b9482e');
assert.equal(project.styleSystem.headingFontFamily,'Georgia, serif');
assert.equal(project.navbars.main.brand,'Example Studio');
assert.equal(project.pages[0].blocks.find(b=>b.type==='hero').props.heading,'Made for you &amp; your team');
assert.equal(vm.runInContext('JSON.stringify([_brandContext,_projectNameContext])',context),beforeContext);
for (const purpose of ['local-service','saas','portfolio','restaurant','ecommerce','nonprofit','custom']) {
  const data=context.buildWebsiteSetupProject({...setup,brief:{...setup.brief,businessType:purpose}});
  for(let i=0;i<data.pages.length;i++) assert.ok(context.compilePageHTML(data,i).includes('<html'));
}
for(const template of ['blank','landing','blog','portfolio','docs']) {
 const data=context.buildWebsiteSetupProject({...setup,template});
 assert.ok(context.compilePageHTML(data,0).includes('<html'));
}
const scratch=context.buildWebsiteSetupProject({...setup,template:'library:missing'},true);
assert.equal(scratch.name,setup.name);
const plain=context.buildWebsiteSetupProject({...setup,plain:true,template:'library:missing'});
assert.equal(plain.projectType,'plain');
assert.equal(plain.pages.length,1);
assert.match(plain.pages[0].codeHTML,/<title>Setup QA<\/title>/);
assert.doesNotMatch(plain.pages[0].codeHTML,/fw-|class=|style=|script|stylesheet/);
assert.equal(context.newSitePage(plain,'Next','next').codeHTML,context.plainDocument('Next'));
assert.equal(scratch.pages.length,1);
assert.equal(scratch.pages[0].blocks.length,0);
assert.equal(scratch.logo.src,'');
const pack=JSON.parse(await readFile('build/templates/plumber-website-template.json','utf8'));
context.mergeLibraryData(pack);
const libraryBefore=JSON.stringify(context.getLibraryData());
const pro=context.buildWebsiteSetupProject({...setup,template:'library:'+pack.pageTemplates[0].id});
assert.equal(pro.pages.length,4);
assert.equal(JSON.stringify(context.getLibraryData()),libraryBefore,'Preview must not modify the library template');
assert.throws(()=>context.buildWebsiteSetupProject({...setup,template:'library:missing'}));
assert.equal(vm.runInContext('JSON.stringify([_brandContext,_projectNameContext])',context),beforeContext);
const light=context.buildWebsiteSetupProject({...setup,brand:{...setup.brand,accent:'#ffffaa',btnPrimary:'#ffffaa'}});
const hero=light.pages[0].blocks.find(b=>b.type==='hero');
assert.ok(context.setupContrast(hero.props.bgColor,hero.props.textColor)>=4.5);
assert.ok(context.setupContrast(hero.props.btnBg,hero.props.btnColor)>=4.5);
project.globalJS='window.previewShouldNotRun = true;';
const preview=context.setupPreviewDocument(project,0);
assert.ok(preview.includes("default-src 'none'"));
assert.ok(!/<script\b/i.test(preview));
assert.ok(preview.includes('Made for you &amp; your team'));
const markup=await readFile('build/index.html','utf8');
assert.ok(/id="setup-preview-frame"[^>]*sandbox=""/.test(markup));
assert.ok(/role="dialog" aria-modal="true" aria-labelledby="setup-title"/.test(markup));

// Exercise the real create action: scratch bypass, failures, and double-click protection.
const values={name:'Created from setup','brand-name':'Created Brand',author:'Alex',description:'Description',template:'guided',
 'business-type':'local-service','primary-cta':'Call us',location:'Local','tone':'clear',headline:'A real starter',intro:'Welcome',
 'type-style':'mono',accent:'#b9482e','page-bg':'#ffffff','section-bg':'#f8f8f8','text-dark':'#111111'};
for(const [id,value]of Object.entries(values))get('new-project-'+id).value=value;
let opened=null;
context.openEditor=id=>{opened=id;};context.closeModal=()=>{};context.toast=()=>{};
await context.createProject();
assert.ok(opened);
let saved=vm.runInContext('STATE.projects',context);
assert.equal(saved.length,1);
const actual=context.getProjectData(opened);
assert.equal(actual.name,'Created from setup');
assert.equal(actual.pages[0].blocks.find(b=>b.type==='hero').props.heading,'A real starter');
assert.ok(actual.styleSystem.fontFamily.includes('Courier'));
get('new-project-template').value='library:missing';
await context.createProject();
assert.equal(saved.length,1,'Failed creation must not create a project');
assert.equal(get('setup-error').hidden,false);
get('new-project-logo').files=[{name:'broken.png'}];
context.applyProjectLogoFile=async()=>{throw new Error('Invalid logo');};
await context.createProject({scratch:true});
assert.equal(saved.length,2,'Scratch must bypass invalid template and logo setup');
assert.equal(context.getProjectData(opened).pages[0].blocks.length,0);
get('new-project-template').value='guided';
let finishLogo;
context.applyProjectLogoFile=()=>new Promise(resolve=>{finishLogo=resolve;});
const pending=context.createProject();
await context.createProject({scratch:true});
assert.equal(saved.length,2,'Double clicks must not create a second project');
finishLogo();await pending;
assert.equal(saved.length,3);
assert.equal(buttons[0].disabled,false);
assert.equal(buttons[1].disabled,true);
console.log('Website setup checks passed: all starters, live-preview factory, library/context preservation, safe preview, readable accent text, blank shortcut, save failure and duplicate-submit handling.');
