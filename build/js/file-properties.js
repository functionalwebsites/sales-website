// File selection belongs to the workspace. Properties can also sit beside live code.
function openFileProperties(path) {
  const pageIndex=_projectData.pages.findIndex((page,i)=>pageFile(page,i)===path);
  if (workspace.classList.contains('panel-right-collapsed')) toggleBuilderPanel('right',false);
  clearBuilderSelection();
  _undoPending=false;
  propertyPath=path;
  lastFile=null;
  if (pageIndex>=0) {
    setPreviewPage(pageIndex);
    STATE.propsTab='page';
  }
  renderCanvas();
  renderLayoutList();
  renderProps();
  showFilePane('editor');
  const panel=document.getElementById('props-panel');
  panel.scrollTop=0;
  if (isMobile()) panel.querySelector('h2')?.focus({preventScroll:true});
}

function fileButton(parent,label,click) {
  const button=inspectorControl(parent,'button',label);
  button.type='button';
  button.onclick=click;
  return button;
}
function fileField(parent,label,type='text',value='') {
  const row=inspectorControl(parent,'div',null,'file-field');
  const caption=inspectorControl(row,'label',label);
  const input=inspectorControl(row,['select','textarea'].includes(type)?type:'input',null,type==='checkbox'?'':'input');
  caption.htmlFor=input.id='file-field-'+uid();
  if (type!=='select') {
    if (input.localName==='input') input.type=type;
    if (type==='checkbox') input.checked=value;
    else input.value=value;
  }
  return input;
}

function renderFileProperties(panel) {
  if (propertyPath && workspace.dataset.browser!=='files') siteFiles=publicSiteFiles(_projectData);
  if (siteFiles?.get(propertyPath)?.pageIndex!=null) propertyPath=selectedPagePath();
  const file=propertyPath && siteFiles.get(propertyPath);
  const preview=!!file && /\.(css|js)$/i.test(file.path);
  if (workspace.classList.contains('file-preview') && !preview) {
    clearTimeout(previewTimer);
    liveFrame.removeAttribute('srcdoc');
    // The editable canvas was hidden while the isolated file preview was live.
    if (!file) renderCanvas();
  }
  workspace.classList.toggle('file-preview',preview);
  document.getElementById('site-preview').hidden=!preview;
  if (!file) {
    propertyPath=null;
    return false;
  }
  panel.replaceChildren();
  const form=inspectorControl(panel,'div',null,'file-properties');
  const bar=inspectorControl(form,'div',null,'file-bar');
  const heading=inspectorControl(bar,'h2',file.path);
  heading.tabIndex=-1;
  heading.dataset.subject=file.path.split('.').pop().toLowerCase();
  fileButton(bar,'Rename',()=>fileAction('rename'));
  fileButton(bar,'Delete',()=>fileAction('delete')).disabled=file.pageIndex!=null && _projectData.pages.length===1;
  const restore=fileButton(bar,file.pageIndex==null?'Restore file':'Restore visual',()=>fileAction('reset'));
  restore.hidden=!canRestoreFile(file);
  if (file.pageIndex!=null) {
    const page=layerPage();
    const name=fileField(form,'Page name','text',page.name);
    name.oninput=()=>{
      pushUndoDebounced();
      page.name=name.value;
      refreshMetadataPreview();
    };
    if (page.codeHTML!=null) customPageFields(form,page);
    else {
      panel.insertAdjacentHTML('beforeend',buildSitePropsHTML());
      refreshMetadataPreview();
    }
    return true;
  }
  if (preview) {
    refreshSitePreview();
    const ext=file.path.toLowerCase().endsWith('.css')?'css':'js';
    const linked=fileLinked(file);
    if (!linked) {
      inspectorControl(form,'p','This file is separate from '+selectedPagePath()+'.');
      fileButton(form,'Link to page',()=>linkSelectedFile(ext,file));
    }
    const write=content=>{
      if (content===file.content) return;
      pushUndoDebounced();
      writeSiteFile(file,content);
      if (!file.added && !file.global) restore.hidden=false;
      siteFiles.set(file.path,file);
      clearTimeout(previewTimer);
      previewTimer=setTimeout(refreshSitePreview,160);
    };
    if (ext==='css') stylesheetFields(form,file,write);
    else scriptFields(form,file,write,linked);
  } else if (file.binary) {
    const img=inspectorControl(form,'img');
    img.alt='Preview of '+file.path;
    img.src=fileDataURL(file);
  } else {
    inspectorControl(form,'p','Use Code to edit the contents of this file.');
  }
  return true;
}

// A handwritten page bypasses generated metadata. Patch just its head fields.
function customPageFields(form,page) {
  function head() {
    return htmlTree(page.codeHTML,true).tree.childNodes.find(n=>n.tagName==='html')?.childNodes.find(n=>n.tagName==='head');
  }
  function find(key) {
    return head()?.childNodes.find(n=>key==='title' ? n.tagName==='title' :
      n.tagName==='meta' && n.attrs.some(a=>a.name==='name' && a.value.toLowerCase()==='description'));
  }
  for (const [key,label] of [['title','Page title'],['description','Search description']]) {
    const node=find(key);
    const field=fileField(form,label,key==='title'?'text':'textarea',key==='title' ? node?.childNodes[0]?.value : node?.attrs.find(a=>a.name==='content')?.value);
    field.oninput=()=>{
      const el=find(key), loc=el?.sourceCodeLocation;
      const value=escAttr(field.value);
      let edit;
      if (el && key==='description') edit=attributeChange(page.codeHTML,{loc},'content',field.value);
      else if (loc?.endTag) edit={from:loc.startTag.endOffset,to:loc.endTag.startOffset,value};
      else {
        const from=head()?.sourceCodeLocation?.startTag?.endOffset ?? page.codeHTML.match(/^\s*<!doctype[^>]*>\s*(?:<html\b[^>]*>)?/i)?.[0].length ?? 0;
        const tag=key==='title'?'<title>'+value+'</title>':'<meta name="description" content="'+value+'">';
        edit={from,to:from,value:'\n  '+tag+(page.codeHTML[from]==='\n'?'':'\n')};
      }
      pushUndoDebounced();
      page.codeHTML=patchSource(page.codeHTML,[edit]);
      renderCanvas();
      renderLayoutList();
    };
  }
}

// Parse the actual stylesheet, including rules under @media. Keep comments,
// duplicate selectors and unsupported declarations in their original positions.
function stylesheetFields(form,file,write) {
  const selector=fileField(form,'Style rule','select');
  const add=inspectorControl(form,'details');
  inspectorControl(add,'summary','Add a style rule');
  const target=fileField(add,'Apply to','select');
  for (const [tag,label] of Object.entries({body:'Whole page',h1:'Heading 1',h2:'Heading 2',h3:'Heading 3',p:'Paragraphs',a:'Links',button:'Buttons',img:'Images',section:'Sections',input:'Inputs','':'Custom selector'})) {
    target.append(new Option(label,tag));
  }
  const custom=fileField(add,'Selector');
  custom.placeholder='.example';
  custom.parentElement.hidden=true;
  target.onchange=()=>custom.parentElement.hidden=!!target.value;
  const alert=inspectorControl(add,'p');
  alert.setAttribute('role','alert');
  fileButton(add,'Add rule',()=>{
    const text=target.value || custom.value.trim();
    if (!text || /[{}]/.test(text) || !CSS.supports('selector('+text+')')) {
      alert.textContent='Choose a valid selector.';
      return;
    }
    pushUndo();
    writeSiteFile(file,file.content+(file.content?'\n':'')+text+' {\n}\n');
    siteFiles.set(file.path,file);
    add.open=false;
    alert.textContent='';
    populate(true);
    selector.focus();
  });
  const fields=inspectorControl(form,'div');
  if (!file.global && !file.added) inspectorControl(form,'p','Editing this generated stylesheet saves a separate copy. Restore the file to follow site settings again.');
  let rules,stale;
  function populate(last=false) {
    const selected=selector.selectedIndex;
    const sheet=file.content;
    rules=[];
    stale=false;
    const seen=new Map();
    declarationParser.parse(sheet).iterate({enter({node}) {
      if (node.name!=='RuleSet') return;
      const body=node.getChild('Block');
      if (!body || sheet[body.to-1]!=='}') return;
      let name=sheet.slice(node.from,body.from).trim();
      for (let parent=node.parent;parent;parent=parent.parent) {
        if (parent.name==='Block') name=sheet.slice(parent.parent.from,parent.from).trim()+' · '+name;
      }
      const count=(seen.get(name)||0)+1;
      seen.set(name,count);
      rules.push({label:count>1?name+' ('+count+')':name,start:node.from,from:body.from+1,to:body.to-1});
    }});
    selector.replaceChildren(...rules.map((rule,i)=>new Option(rule.label,i)));
    selector.parentElement.hidden=!rules.length;
    if (last) selector.selectedIndex=rules.length-1;
    else if (selected>=0 && rules[selected]) selector.selectedIndex=selected;
    if (!rules.length) add.open=true;
    show();
  }
  function show() {
    fields.replaceChildren();
    const index=selector.selectedIndex;
    if (index<0) return;
    const rule=rules[index];
    const read=()=>file.content.slice(rule.from,rule.to);
    function replace(value) {
      const delta=value.length-read().length;
      write(file.content.slice(0,rule.from)+value+file.content.slice(rule.to));
      rule.to+=delta;
      stale=true;
    }
    const css='x{'+read()+'}';
    const block=declarationParser.parse(css).topNode.firstChild?.getChild('Block');
    const variables=new Set();
    for (const decl of block?.getChildren('Declaration') || []) {
      const key=decl.firstChild;
      if (key.name==='VariableName') variables.add(css.slice(key.from,key.to));
    }
    const style=document.createElement('div').style;
    style.cssText=read();

    for (const key of variables) {
      const value=style.getPropertyValue(key).trim();
      const field=fileField(fields,key.slice(2).replaceAll('-',' '),'text',value);
      field.parentElement.dataset.cssProperty=key;
      const row=inspectorControl(field.parentElement,'span',null,'file-value');
      row.append(field);
      let color;
      if (swatchValue(value)) {
        color=inspectorControl(row,'input');
        color.type='color';
        color.value=swatchValue(value);
        color.setAttribute('aria-label',key+' color');
        color.oninput=()=>{field.value=color.value;field.oninput();};
      }
      field.oninput=()=>{
        if (!field.value.trim() || /[;{}]/.test(field.value)) return;
        replace(rewriteDeclaration(read(),key,field.value));
        if (color && swatchValue(field.value)) color.value=swatchValue(field.value);
        syncFields();
      };
    }
    const inspector=inspectorControl(fields,'section',null,'css-inspector');
    inspector.setAttribute('aria-label','Rule styles');
    const syncFields=styleControls(inspector,null,read,value=>{replace(value);syncFields();});
    syncFields();
  }
  // A nested edit can shift both its ancestors and siblings.
  selector.onchange=()=>populate();
  selector.dataset.rulePicker='';
  selector.selectedRule=()=>rules[selector.selectedIndex];
  selector.followCode=at=>{
    if (stale) populate();
    const index=rules.findLastIndex(rule=>rule.start<=at && at<=rule.to);
    if (index>=0 && selector.selectedIndex!==index) {
      selector.selectedIndex=index;
      populate();
    }
  };
  populate();
}

// Inspect syntax only. A literal is editable when it is the entire value of
// a binding, object property, assignment or a supported listener's event name. Never run a script to read it.
const interactionEvents=['click','focus','pointerenter','keydown','input','change','submit'];
function scriptValues(source) {
  const values=[];
  const tree=EditorKit.js().language.parser.parse(source);
  const text=node=>source.slice(node.from,node.to);
  function collect(node,label,event=false) {
    if (!node || !label) return;
    const literal=text(node);
    if (node.name==='ObjectExpression') {
      for (const prop of node.getChildren('Property')) {
        const key=prop.getChild('PropertyDefinition');
        if (key && prop.getChild(':')) collect(prop.lastChild,label+'.'+text(key));
      }
      return;
    }
    let value;
    if (node.name==='BooleanLiteral') value=literal==='true';
    else if (['Number','UnaryExpression'].includes(node.name) && /^-?(?:\d*\.)?\d+(?:e[+-]?\d+)?$/i.test(literal) && Number.isFinite(Number(literal))) value=Number(literal);
    else if (node.name==='String') {
      try {
        value=literal.startsWith("'") ? JSON.parse('"'+literal.slice(1,-1).replace(/\\'|\\.|"/g,s=>s==="\\'"?"'":s==='"'?'\\"':s)+'"') : JSON.parse(literal);
      } catch { return; }
    } else return;
    if (event && !interactionEvents.includes(value)) return;
    values.push({from:node.from,to:node.to,label,value,event});
  }
  tree.iterate({enter({node}) {
    if (node.name==='CallExpression') {
      const member=node.getChild('MemberExpression');
      const args=node.getChild('ArgList');
      const event=args?.getChild('(')?.nextSibling;
      // Leave callbacks, expressions and custom events to the source editor.
      if (member && text(member.lastChild)==='addEventListener' && event?.name==='String' &&
          event.nextSibling?.name===',') collect(event,'Listen for',true);
    } else if (node.name==='VariableDeclaration') {
      for (const key of node.getChildren('VariableDefinition')) {
        const eq=key.nextSibling;
        if (eq?.name==='Equals') collect(eq.nextSibling,text(key));
      }
    } else if (node.name==='AssignmentExpression' && node.getChild('Equals')) {
      collect(node.lastChild,text(node.firstChild));
    }
  }});
  return values.sort((a,b)=>a.from-b.from);
}

function scriptFields(form,file,write,linked) {
  const values=scriptValues(file.content);
  if (linked) fileButton(form,'Run JS',()=>{
    refreshSitePreview(true);
    if (isMobile()) showFilePane('preview');
  });
  inspectorControl(form,'p',values.length?'Edit simple values here. Use Code for expressions and logic.':'No simple settings found. Add a click action here or edit the logic in Code.');
  const occurrences=new Map();
  for (const [index,setting] of values.entries()) {
    const type=typeof setting.value;
    const name=setting.label==='buttonLabel'?'Button label':setting.label==='textAfterClick'?'Text after click':setting.label;
    const n=(occurrences.get(name)||0)+1;
    occurrences.set(name,n);
    const input=fileField(form,n>1?name+' ('+n+')':name,setting.event?'select':type==='boolean'?'checkbox':type==='number'?'number':setting.value.includes('\n')?'textarea':'text',setting.value);
    if (setting.event) {
      for (const value of interactionEvents) input.append(new Option(value,value));
      input.value=setting.value;
    }
    input.dataset.scriptValue='';
    input.scriptRange=setting;
    if (type==='number') input.step='any';
    input.oninput=()=>{
      if (type==='number' && !Number.isFinite(input.valueAsNumber)) return;
      const value=type==='boolean'?input.checked:type==='number'?input.valueAsNumber:input.value;
      const literal=JSON.stringify(value).replaceAll('<','\\u003c');
      const delta=literal.length-(setting.to-setting.from);
      write(file.content.slice(0,setting.from)+literal+file.content.slice(setting.to));
      setting.to+=delta;
      for (const next of values.slice(index+1)) { next.from+=delta; next.to+=delta; }
    };
  }

  const add=inspectorControl(form,'details');
  inspectorControl(add,'summary','Add a click action');
  inspectorControl(add,'p','This action runs on every page that loads this script. Give an existing button an ID to keep the action attached if you reorder buttons.');
  add.open=!values.length;
  const buttons=htmlTree(siteFiles.get(selectedPagePath()).content,true).nodes.filter(n=>n.tag==='button');
  const trigger=fileField(add,'Button','select');
  trigger.append(new Option('Create a button',''));
  buttons.forEach((n,i)=>trigger.append(new Option(layerLabel({node:n}),String(i))));
  const label=fileField(add,'New button label','text','Click me');
  trigger.onchange=()=>label.parentElement.hidden=trigger.value!=='';
  const result=fileField(add,'New text after click','text','It works!');
  fileButton(add,'Add action',()=>{
    const quote=value=>JSON.stringify(value).replaceAll('<','\\u003c');
    const button=buttons[trigger.value];
    const setup=button ? 'const button = '+(button.attrs.id?'document.getElementById('+quote(button.attrs.id)+')':'document.querySelectorAll("button")['+trigger.value+']')+';'
      : 'const buttonLabel = '+quote(label.value)+';\n  const button = document.createElement("button");\n  button.textContent = buttonLabel;\n  document.body.append(button);';
    const action='document.addEventListener("DOMContentLoaded", () => {\n  '+setup+'\n  const textAfterClick = '+quote(result.value)+';\n  button?.addEventListener("click", () => {\n    button.textContent = textAfterClick;\n  });\n});\n';
    pushUndo();
    writeSiteFile(file,file.content+'\n'+action);
    siteFiles.set(file.path,file);
    renderProps();
    document.querySelector('.file-properties h2')?.focus();
  });
}
