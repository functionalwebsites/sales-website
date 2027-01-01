// A component is a single editable canvas, kept apart from the website list.
// Saving the original updates its linked instances. Only Elements inserts new ones.
const componentKinds = {nav:'Header', section:'Section', form:'Contact form', footer:'Footer', blank:'Blank'};
const componentDialog = document.getElementById('components-dialog');

function isComponentEditor() {
  return !!STATE.currentProjectId?.startsWith('component-');
}

function componentScreen(title) {
  componentDialog.replaceChildren();
  delete componentDialog.dataset.edited;
  const content = inspectorControl(componentDialog,'div',null,'modal');
  const heading = inspectorControl(content,'h2',title,'modal-title');
  heading.id = 'components-title';
  heading.tabIndex = -1;
  openModal(componentDialog.id);
  heading.focus();
  return content;
}

async function componentName(title,value,confirmText,message='') {
  const answer = await showBuilderDialog({title,message,fields:[{id:'name',label:'Component name',value}],confirmText});
  if (answer && !answer.name.trim()) toast('Enter a component name.','error');
  return answer?.name.trim();
}

async function storeComponent(data,edit=false,id='component-'+uid()) {
  saveProjectData(id,data);
  await ProjectStorage.flush();
  if (edit) {
    componentDialog.close();
    openEditor(id);
  }
  return id;
}

async function createComponent(kind) {
  const name = await componentName('New component',componentKinds[kind],'Create');
  if (!name) return;
  const data = createBlankProjectData(name,{brandName:'Your brand'});
  data.componentKind = kind;
  const previous = [_brandContext,_projectNameContext];
  try {
    _brandContext = data.brand;
    _projectNameContext = data.brandName;
    if (kind==='nav') ensureNavbar('main',data);
    if (kind==='section') data.pages[0].blocks.push(mkBlock('section',{content:''}));
    else if (kind!=='blank') data.pages[0].blocks.push(mkBlock(kind));
  } finally {
    [_brandContext,_projectNameContext] = previous;
  }
  await storeComponent(data,true);
}

function componentSelection(entry=currentLayer()) {
  if (!entry) return findBlockById(STATE.selectedBlockId);
  if (isBlockRoot(entry)) return entry.block;
  const {startOffset,endOffset} = entry.node.loc;
  return mkBlock('element',{code:entry.source.slice(startOffset,endOffset)});
}

function componentTools(parent,block) {
  if (block?.componentId && LS.keys().includes('proj_'+block.componentId)) {
    parent.querySelector('details')?.remove();
    fileButton(parent,'Unlink component',()=>{
      pushUndo();
      delete block.componentId;
      renderProps();
    });
  }
  fileButton(parent,'Save as component',()=>saveSelectionAsComponent());
}

async function saveSelectionAsComponent(entry=currentLayer()) {
  const block = componentSelection(entry);
  if (!block) return;
  const link = !block.componentId && !block.linkedSection && findBlockById(block.id)===block;
  const message = link ? 'This element will link to the original. Insert more copies from Elements under Layout and components.' :
    'This saves a new design in Components and leaves the current element unchanged.';
  const name = await componentName('Save as component',componentKinds[block.type] || 'My component','Save component',message);
  if (!name) return;
  const data = createBlankProjectData(name);
  data.componentKind = block.type;
  data.pages[0].blocks = copyComponentBlocks([block],_projectData,data);
  const id = await storeComponent(data);
  if (link) {
    pushUndo();
    delete block.recipeKey;
    delete block.recipePart;
    block.componentId=id;
    renderProps();
  }
  refreshDesignRecipes();
  toast('Saved in Elements under Layout and components.','success');
}

function savedComponentIds() {
  return LS.keys().filter(key=>/^proj_component-[a-z0-9]+$/.test(key)).map(key=>key.slice(5));
}

function openComponents() {
  const content = componentScreen('components.');
  const el = inspectorControl;
  el(content,'p','Save a design here, then click its name in Elements under Layout and components. Saving changes updates linked copies on every website in this browser.');
  const actions = el(content,'div',null,'component-actions');
  for (const [kind,label] of Object.entries(componentKinds)) {
    fileButton(actions,'+ '+label,()=>createComponent(kind)).dataset.letter=label[0];
  }
  el(content,'h3','Saved components');
  const keys = savedComponentIds();
  if (!keys.length) el(content,'p','No components saved yet.');
  const list=el(content,'div');
  async function remove(ids) {
    const names=ids.map(id=>getProjectData(id).name);
    if (!await showBuilderDialog({
      title:'Delete '+(ids.length===1 ? names[0] : ids.length+' components')+'?',
      message:(ids.length>1 ? names.join(', ')+'. ' : '')+'Copies on websites will stay in place. You’ll lose the ability to update them together.',
      confirmText:'Delete',destructive:true
    })) return;
    for (const id of ids) LS.del('proj_'+id);
    await ProjectStorage.flush();
    openComponents();
  }
  for (const id of keys) {
    const data = getProjectData(id);
    const row = el(list,'div',null,'component-row');
    const label = el(row,'div');
    el(label,'h3',data.name);
    el(label,'small',componentKinds[data.componentKind] || 'Custom');
    const tools = el(row,'div',null,'component-actions');
    tools.setAttribute('role','group');
    tools.setAttribute('aria-label',data.name);
    fileButton(tools,'Edit',()=>{ componentDialog.close(); openEditor(id); });
    fileButton(tools,'Rename',async()=>{
      const name = await componentName('Rename component',data.name,'Rename');
      if (!name) return;
      data.name=name;
      await storeComponent(data,false,id);
      openComponents();
    });
    fileButton(tools,'Download ZIP',()=>downloadProjectZip(id));
    fileButton(tools,'Delete',()=>remove([id]));
  }
  bindCollectionSelection(list,'.component-row > div:first-child','components',indexes=>remove(indexes.map(i=>keys[i])));
  const bottom = el(content,'div',null,'modal-actions');
  fileButton(bottom,'Close',()=>componentDialog.close());
  fileButton(bottom,'Import ZIP',()=>{componentDialog.close();triggerExistingSiteUpload();}).dataset.letter='I';
  labelShortcuts(componentDialog);
}

// Only bring assets used by this design. Give each website its own variants
// so placing a header cannot overwrite a pre-existing navigation menu.
function copyComponentBlocks(blocks,source,target) {
  const copies = blocks.map(cloneDesignBlock);
  const variants = {};
  walkBuilderBlocks(copies,block=>{
    delete block.linkedSection;
    delete block.componentId;
    delete block.recipeKey;
    delete block.recipePart;
    const old = block.props.navbarId;
    if (block.type!=='nav' || !old) return;
    ensureNavbar(old,source);
    const nav = structuredClone(source.navbars[old]);
    // Page IDs belong to a site. A curated menu should never silently expose
    // additional pages when moved to a different site.
    if (!source.componentKind && Array.isArray(nav.pageLinks) && nav.pageLinks.length) {
      nav.pagePaths=source.pages.map(pageFile).filter((path,i)=>nav.pageLinks.includes(source.pages[i].id));
      nav.pageLinks=[];
    }
    if (source.componentKind && nav.pagePaths) {
      nav.pageLinks=target.pages.filter((page,i)=>nav.pagePaths.includes(pageFile(page,i))).map(page=>page.id);
      delete nav.pagePaths;
    }
    nav.previewMenuOpen=false;
    if (source.componentKind) {
      nav.name=source.name;
      nav.componentVariant=true;
    }
    const key = uid();
    variants[key]=nav;
    block.props.navbarId=key;
  });
  let json = JSON.stringify({copies,variants});
  for (const image of source.images || []) {
    if (!image.dataURL || (!json.includes(imageRef(image.id)) && !json.includes(image.dataURL))) continue;
    let dest = target.images.find(item=>item.dataURL===image.dataURL);
    if (!dest) {
      dest = {...image,id:uid()};
      target.images.push(dest);
    }
    json=json.replaceAll(imageRef(image.id),imageRef(dest.id)).replaceAll(image.dataURL,imageRef(dest.id));
  }
  const result = JSON.parse(json);
  for (const [key,nav] of Object.entries(result.variants)) {
    const same=Object.keys(target.navbars).find(id=>target.navbars[id].componentVariant &&
      JSON.stringify(target.navbars[id])===JSON.stringify(nav));
    if (!same) target.navbars[key]=nav;
    else walkBuilderBlocks(result.copies,b=>{if (b.props.navbarId===key) b.props.navbarId=same;});
  }
  return result.copies;
}

function componentInstance(id,source,target) {
  const copies = copyComponentBlocks(source.pages[0].blocks,source,target);
  const root = copies.length===1 ? copies[0] : mkBlock('element',{code:'<div></div>',blocks:copies});
  root.componentId = id;
  return root;
}

function insertComponent(id) {
  const source = getProjectData(id);
  if (!source.pages[0]?.blocks.length) return toast('Add content to the original first.','info');
  insertPageSection([componentInstance(id,source,_projectData)]);
}

// Reuse the same marker protocol on hand-written pages and inside raw containers.
function designSource(data,page,block) {
  const map = buildImageAssetMap(data);
  const html = renderBlock(block,false,{...data,_imageMap:map});
  const path = pageFile(page,data.pages.indexOf(page));
  const key = block.componentId || block.recipeKey+'-'+block.recipePart;
  return componentMarkup(key,generatedFileLinks(data,resolveCompiledImageRefs(html,data,map),path,path));
}

function designError(message) {
  return Object.assign(new Error(message),{designMessage:message});
}

// Match actual sibling comments, never marker-like strings inside scripts.
// Validate every pair before writing any of the projects.
function updateDesignSources(data,key,makeBlock) {
  let count = 0;
  function rewrite(page,owner,prop) {
    const source = owner[prop];
    if (!source?.includes('fw-component:'+key)) return;
    const edits = [];
    let start;
    function visit(node) {
      if (node.nodeName==='#comment') {
        if (node.data==='fw-component:'+key && !start) start=node;
        else if (node.data==='/fw-component:'+key && start && node.parentNode===start.parentNode) {
          edits.push({from:start.sourceCodeLocation.startOffset,to:node.sourceCodeLocation.endOffset,
            value:designSource(data,page,makeBlock())});
          start=null;
        } else if ([ 'fw-component:'+key, '/fw-component:'+key ].includes(node.data)) throw broken;
      }
      node.childNodes?.forEach(visit);
    }
    const broken = designError('Check the paired fw-component comments in '+data.name+' / '+pageFile(page,data.pages.indexOf(page))+'. No changes saved.');
    visit(htmlTree(source,prop==='codeHTML').tree);
    if (start) throw broken;
    count += edits.length;
    owner[prop] = patchSource(source,edits);
  }
  for (const page of data.pages) {
    rewrite(page,page,'codeHTML');
    walkBuilderBlocks(page.blocks,b=>{
      if (b.props.sectionCode?.html) rewrite(page,b.props.sectionCode,'html');
      else if (['html','element'].includes(b.type)) rewrite(page,b.props,'code');
    });
  }
  return count;
}

// Propagate only changed fields. For instance, changing a shared title doesn't
// reset a copy's padding or replace extra elements the author put in a column.
function applyDesignDelta(target,previous,next) {
  for (const key of new Set([...Object.keys(previous),...Object.keys(next)])) {
    const old = previous[key], value = next[key];
    if (['__proto__','prototype','constructor'].includes(key) || (key==='id' && previous.props) ||
        JSON.stringify(old)===JSON.stringify(value)) continue;
    if (key==='sectionCode' && target[key] && !value?.html && !old?.html) {
      // CSS-only edits should never erase a local HTML or JavaScript override.
      applyDesignDelta(target[key],old || {},value || {});
      if (!Object.keys(target[key]).length) delete target[key];
    } else if (!Object.hasOwn(next,key)) delete target[key];
    else if (old && value && Object.hasOwn(target,key) && target[key] && typeof old==='object' && typeof value==='object' &&
             typeof target[key]==='object' && Array.isArray(old)===Array.isArray(value) &&
             Array.isArray(value)===Array.isArray(target[key]) &&
             (!Array.isArray(value) || (old.length===value.length && value.length<=target[key].length)) &&
             (!old.type || old.type===value.type && old.type===target[key].type)) {
      applyDesignDelta(target[key],old,value);
    } else target[key] = structuredClone(value);
  }
}

function updateComponentInstances(data,id,previous,source) {
  const make = ()=>componentInstance(id,source,data);
  let count = updateDesignSources(data,id,make);
  for (const page of data.pages) {
    walkBuilderBlocks(page.blocks,block=>{
      if (block.componentId!==id) return;
      count++;
      const next = make();
      const old = previous.pages[0].blocks;
      if (old.length===1 && old[0].type===block.type && block.type===next.type && source.pages[0].blocks.length===1) {
        applyDesignDelta(block.props,old[0].props,next.props);
      } else {
        Object.assign(block,next,{id:block.id});
      }
    });
  }
  if (!count) return false;
  if (!source.pages[0].blocks.length) throw designError('Keep at least one element in a linked component. Remove copies from their pages individually.');
  const used = new Set();
  for (const page of data.pages) walkBuilderBlocks(page.blocks,b=>used.add(b.props.navbarId));
  for (const [key,nav] of Object.entries(data.navbars)) {
    if (nav.componentVariant && !used.has(key)) delete data.navbars[key];
  }
  return true;
}

async function saveComponentDesign(id,source) {
  const previous = getProjectData(id);
  normalizeProjectData(source);
  const records = new Map([['proj_'+id,source]]);
  let active;
  const design = data=>JSON.stringify([data.pages[0].blocks,data.navbars,data.images]);
  if (design(previous)!==design(source)) {
    for (const project of STATE.projects) {
      const key = 'proj_'+project.id;
      const stored = LS.get(key);
      if (stored && JSON.stringify(stored).includes(id) && updateComponentInstances(normalizeProjectData(stored),id,previous,source)) {
        records.set(key,stored);
      }
    }
    // Sync the open draft separately. Its other unsaved edits stay unsaved.
    if (!isComponentEditor()) {
      const draft = structuredClone(_projectData);
      if (updateComponentInstances(draft,id,previous,source)) active = draft;
    }
  }
  if (records.size>1) records.set('projects',STATE.projects.map(p=>
    records.has('proj_'+p.id) ? projectVersions.savedMeta(p,records.get('proj_'+p.id)) : p));
  const editing = STATE.currentProjectId;
  const live = _projectData;
  await ProjectStorage.saveBatch(records);
  if (records.has('projects')) STATE.projects = records.get('projects');
  if (active && editing===STATE.currentProjectId && live===_projectData) {
    pushUndo();
    _projectData = active;
  }
}
