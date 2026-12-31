// One editor handles individual blocks, site designs and shared component originals.
const codeDialog = document.getElementById('section-code');
const codeField = document.getElementById('section-source');
const draftEditors=new Map();
const draftTabs=[...codeDialog.querySelectorAll('[data-lang]')];
const propertiesPane=document.getElementById('properties-pane');
const splitButton=codeDialog.querySelector('[data-split]');
const codeFrame = codeDialog.querySelector('iframe');
const codeStatus = codeDialog.querySelector('[role=status]');
const partPicker = codeDialog.querySelector('#preset-part select');
let codeSession;
let codeTimer;

function setDeveloperMode(on) {
  document.body.classList.toggle('developer', on);
  document.querySelectorAll('[data-developer-mode]').forEach(input => input.checked = on);
}
setDeveloperMode(LS.get('developerMode') === true);
document.querySelectorAll('[data-developer-mode]').forEach(input => {
  input.addEventListener('change', () => {
    setDeveloperMode(input.checked);
    try { LS.set('developerMode', input.checked); }
    catch { toast('Developer mode changed for this session. Browser storage is unavailable.', 'info'); }
  });
});

const codeLessons = {
  html: 'HTML gives content structure. Try changing a heading. Find its class in the CSS tab to change its appearance. You’ll be asked before switching to custom HTML.',
  css: 'CSS changes appearance. A dot selects a class from the HTML. Edit a rule here, or add a new one. These styles apply only to this section.',
  js: 'JavaScript adds behavior. Here, section is the current element. Choose Run JavaScript to test it. Only run code you trust.'
};

function rawSectionDraft(block,project = _projectData) {
  const base = structuredClone(block);
  delete base.props.sectionCode;
  const ctx = {...project, _imageMap: {}};
  let html = renderEnhancedBlock(base, false, ctx) ?? _renderBlockInner(base, false, ctx);
  if (base.props.htmlAttrs) html = applyVisualAttributes(base,html);
  // Keep local image references portable and prevent large base64 strings in the editor.
  for (const image of ctx.images || []) {
    if (image.dataURL) html = html.replaceAll(image.dataURL, imageRef(image.id));
  }
  const ids = [];
  walkBuilderBlocks([base], child => ids.push(child.id));
  // The outer block already applies this rule to every nested grid. Preserve
  // different breakpoints and any child-specific styles and their selectors.
  const outerRules = buildBlockResponsiveCSS(base);
  if (outerRules.includes('@media (max-width:760px)') && outerRules.includes(' .fw-grid{grid-template-columns:1fr!important;}')) {
    html = html.replace(/<style>\s*@media \(max-width:760px\)\{\[data-fw-block="([^"]+)"\] \.fw-grid\{grid-template-columns:1fr!important;\}\}\s*<\/style>/g,
      (rule, id) => ids.includes(id) ? '' : rule);
  }
  html = html.replace(/ data-fw-block="([^"]+)"/g, (attr, id) =>
    ids.includes(id) && !html.includes('[data-fw-block="' + id + '"]') ? '' : attr);
  return {base, ids, ...generatedComponentParts(html,base)};
}

function startCodeDraft(block, code = block.props.sectionCode, project = _projectData) {
  const {base,html,ids,css,js} = rawSectionDraft(block,project);
  const source = sectionSource(html,false,base);
  const join=(...parts)=>parts.filter(Boolean).join('\n\n');
  const original = {html:source.html,css:join(sectionStyles(source.rules),css),js,ids};
  const merged = code?.html && !block.props.sectionCode?.html && mergeSectionEdits(base,code.html,project);
  const custom = !!code?.html && !merged;
  const fields = {...original,...code};
  if (merged) fields.html = sectionSource(rawSectionDraft(merged,project).html,false,merged).html;
  fields.css = custom ? code.css || '' : join(sectionStyles(source.rules,code),!code?.replaceStyles && css);
  fields.js = join(!custom && !code?.replaceScript && js,code?.js);
  return {base, original, fields, rules:source.rules, custom, generated:{css,js}};
}

function draftOverride(draft, custom = false) {
  const {html, css, js, ids} = draft.fields;
  const result = {};
  if (html !== draft.original.html) Object.assign(result, {html, ids});
  const {css:styles,js:script}=draft.generated;
  // Store only overrides. The untouched menu and contact form continue to
  // pick up visual changes such as a new breakpoint or email recipient.
  if (custom && result.html != null) {
    if (css.trim()) result.css = css;
    if (js.trim()) result.js = js;
  } else {
    if (css !== draft.original.css) {
      const keep=styles && css.includes(styles);
      if (styles && !keep) result.replaceStyles=true;
      Object.assign(result,sectionStyleEdits(draft.rules,keep ? css.replace(styles,'').trimEnd() : css));
    }
    const extra=script && js.startsWith(script) ? js.slice(script.length).trim() : js;
    if (script && !js.startsWith(script)) result.replaceScript=true;
    if (extra.trim()) result.js=extra;
  }
  return Object.keys(result).length ? result : null;
}

function openSectionCode(preset) {
  if (codeDialog.open) return;
  document.querySelectorAll('#toasts .success').forEach(toast=>toast.remove());
  const component = preset?.startsWith('component-');
  const standalone = component && preset===STATE.currentProjectId;
  if (!standalone && !document.body.classList.contains('developer')) return;
  const layout = preset?.startsWith('layout-');
  const project = standalone ? structuredClone(_projectData) : component ? getProjectData(preset) : _projectData;
  const blank = standalone && !project.pages[0].blocks.length;
  if (blank) project.pages[0].blocks.push(mkBlock('element',{code:''}));
  const blocks = component ? project.pages[0].blocks :
    preset ? sectionRecipeBlocks(preset,true) : [findBlockById(STATE.selectedBlockId)];
  if (!blocks[0]) return;
  const saved = preset && !component ? project.sectionPresets?.[preset] : null;
  const drafts = blocks.map((block,i)=>startCodeDraft(block,saved?.[i],project));
  codeSession = {preset,component,standalone,blank,project,blocks,drafts,index:0,language:'html'};
  codeDialog.toggleAttribute('data-standalone',standalone);
  if (standalone) {
    switchMobileTab('canvas');
    document.getElementById('component-view').textContent='Visual';
  }
  codeDialog.querySelector('h2').textContent = component ? project.name : layout ? layoutLabels[preset.slice(7)] :
    preset ? sectionPresets[preset].label + ' preset' : 'Edit this section';
  codeDialog.querySelector('#section-code-scope').textContent = component
    ? 'Saving changes the original and all linked copies across websites in this browser. Live sites stay unchanged.'
    : preset ? 'Updates existing copies on every page of this project and future inserts. Use Edit section code in Properties to change just one copy.'
    : 'Changes apply to this copy only. CSS and JavaScript edits keep the visual controls.';
  codeDialog.querySelector('[data-apply]').textContent = component ? 'Save component' : layout ? 'Save layout' : preset ? 'Save preset' : 'Apply to section';
  partPicker.parentElement.hidden = blocks.length < 2;
  partPicker.replaceChildren(...blocks.map((block, i) => new Option((i + 1) + ' · ' + block.type, i)));
  showBuilderScreen(codeDialog);
  codeDialog.scrollTop = 0;
  sectionWidth.fit();
  showCodeLanguage('html');
  previewSectionCode();
}

function clearDraftEditors() {
  for (const editor of draftEditors.values()) editor.destroy();
  draftEditors.clear();
  codeField.replaceChildren();
  document.getElementById('section-properties').replaceChildren();
}

function showCodeLanguage(language,visible=[language]) {
  const draft=codeSession.drafts[codeSession.index];
  codeSession.language=language;
  codeSession.visible=visible;
  const multi=visible.length>1;
  codeDialog.dataset.panes=visible.length;
  splitButton.textContent=multi ? 'Show one' : 'Show all';
  const hint=codeDialog.querySelector('#source-hint');
  hint.hidden=multi || language==='properties';
  hint.textContent=language==='html' && codeSession.blank
    ? 'Write HTML here or switch to Visual to add elements.'
    : language==='js' && draft.generated.js
      ? 'Run JavaScript to test the behavior. Editing the generated script replaces it. Set menu or form options in Visual first.'
      : codeLessons[language] || '';
  if (draft!==codeSession.mounted) {
    clearDraftEditors();
    codeSession.mounted=draft;
  }
  for (const tab of draftTabs) {
    const key=tab.dataset.lang;
    const on=visible.includes(key);
    tab.setAttribute('aria-describedby','split-help');
    tab.setAttribute('aria-pressed',String(on));
    if (key==='properties') {
      propertiesPane.hidden=!on;
      if (on) showSectionProperties(draft);
      continue;
    }
    let editor=draftEditors.get(key);
    if (!on) {
      if (editor) {
        editor.destroy();
        codeField.querySelector('[data-pane="'+key+'"]').remove();
        draftEditors.delete(key);
      }
      continue;
    }
    if (!editor) {
      const pane=inspectorControl(codeField,'div',null,'draft-pane');
      pane.dataset.pane=key;
      // Keep keyboard order the same as the labels when tabs open out of order.
      if (key==='html') codeField.prepend(pane);
      if (key==='css') codeField.querySelector('[data-pane=js]')?.before(pane);
      inspectorControl(pane,'strong',tab.textContent);
      const field=inspectorControl(pane,'div',null,'code-surface');
      editor=compactCodeEditor(field,key,draft.fields[key],{'aria-label':tab.textContent+' source'},
        value=>updateDraft(key,value));
      draftEditors.set(key,editor);
    }
    editor.reflect(draft.fields[key]);
  }
  codeDialog.querySelector('[data-extract]').hidden=!visible.includes('html') || !/\sstyle\s*=/i.test(draft.fields.html);
}

function toggleDraftPane(language,combine) {
  if (!combine) return showCodeLanguage(language);
  const panes=new Set(codeSession.visible);
  if (panes.has(language) && panes.size>1) panes.delete(language);
  else panes.add(language);
  const visible=[...panes];
  showCodeLanguage(panes.has(language) ? language : visible.at(-1),visible);
}

splitButton.onclick=()=>{
  const {visible,language}=codeSession;
  showCodeLanguage(language,visible.length===1 ? draftTabs.map(tab=>tab.dataset.lang) : [language]);
};

function previewSectionCode(run = false) {
  clearTimeout(codeTimer);
  if (!codeSession) return;
  const {project} = codeSession;
  const css = buildBrandCSS(project) + buildStyleSystemCSS(project) +
    buildSiteThemeCSS(project) + buildGeneratedComponentCSS() + (project.globalCSS || '');
  const {changes,merged}=resolveCodeChanges();
  const html = codeSession.drafts.map((draft,i) => {
    const copy = {...draft.base, props:{...draft.base.props}};
    applyBlockCode(copy,changes[i],merged[i]);
    return renderBlock(copy, false, project, true);
  }).join('\n');
  const policy = "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src " + (run ? "'unsafe-inline'" : "'none'");
  const report = run ? `<script>window.addEventListener('error',e=>parent.postMessage({sectionError:e.message},'*'));<\/script>` : '';
  codeFrame.srcdoc = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${policy}">${report}<style>${css}</style></head><body>${html}</body></html>`;
  sectionWidth.scan(codeFrame.srcdoc);
  codeStatus.textContent = run ? 'Running in the isolated preview.' : '';
}

window.addEventListener('message', event => {
  if (codeDialog.open && event.source === codeFrame.contentWindow && typeof event.data?.sectionError === 'string') {
    codeStatus.textContent = event.data.sectionError;
  }
});

function updateDraft(language,source) {
  const draft=codeSession.drafts[codeSession.index];
  draft.fields[language]=source;
  codeSession.language=language;
  if (!propertiesPane.hidden && language!=='js') {
    const panel=document.getElementById('section-properties');
    const scroll=panel.scrollTop;
    showSectionProperties(draft);
    panel.scrollTop=scroll;
  }
  if (language === 'html') codeDialog.querySelector('[data-extract]').hidden = !/\sstyle\s*=/i.test(source);
  queueSectionPreview(false);
}
function queueSectionPreview(fromProperties=true) {
  if (fromProperties) {
    const fields=codeSession.drafts[codeSession.index].fields;
    for (const [language,editor] of draftEditors) editor.reflect(fields[language]);
  }
  codeDialog.dataset.edited = "";
  clearTimeout(codeTimer);
  codeTimer = setTimeout(previewSectionCode, 250);
}

function applyBlockCode(block,change,merged) {
  if (merged) {
    block.props = merged.props;
    delete change.html;
    delete change.ids;
  }
  if (change && Object.keys(change).length) block.props.sectionCode = change;
  else delete block.props.sectionCode;
}

function toggleComponentView() {
  if (!codeDialog.open) return openSectionCode(STATE.currentProjectId);
  if (codeSession?.standalone) applySectionCode(false,true);
}

// Resolve a draft once for Save, Visual, full preview and ZIP export.
// Only saving the original writes linked websites.
function resolveCodeChanges() {
  const {blocks,drafts,project} = codeSession;
  const changes = drafts.map(draft=>draftOverride(draft));
  const merged = changes.map((change,i)=>{
    const block = blocks[i];
    if (!change?.html || block.props.sectionCode?.html) return null;
    if (block.type==='element' && !block.props.blocks?.length) {
      return {...block,props:{...block.props,code:change.html}};
    }
    return mergeSectionEdits(block,change.html,project);
  });
  changes.forEach((change,i)=>{
    if (change?.html && !merged[i]) changes[i] = draftOverride(drafts[i],true);
  });
  return {changes,merged};
}

function componentDraftData({changes,merged}=resolveCodeChanges()) {
  const source = structuredClone(codeSession.project);
  source.pages[0].blocks.forEach((block,i)=>applyBlockCode(block,changes[i],merged[i]));
  return source;
}

async function applySectionCode(accepted = false,visual = false) {
  const apply = codeDialog.querySelector('[data-apply]');
  if (apply.disabled || !codeDialog.open) return;
  const {preset,component,standalone,blank,blocks,drafts} = codeSession;
  if (visual && (!codeDialog.hasAttribute('data-edited') || (blank && !draftOverride(drafts[0])))) {
    codeDialog.close();
    return;
  }
  const invalid = drafts.findIndex(draft=>!draft.fields.html.trim() &&
    (blank || draft.fields.html!==draft.original.html));
  if (invalid >= 0) {
    codeSession.index = invalid;
    partPicker.value = String(invalid);
    showCodeLanguage('html');
    draftEditors.get('html').focus();
    codeStatus.textContent = blank ? 'Add HTML before saving this component.' :
      'Add HTML or reset the code for part ' + (invalid + 1) + '.';
    return;
  }
  const {changes,merged} = resolveCodeChanges();
  if (!accepted && changes.some((change,i)=>change?.html && !merged[i] && !drafts[i].custom)) {
    confirmMarkupChange(preset ? 'All linked copies' : 'This section',()=>applySectionCode(true,visual));
    return;
  }
  apply.disabled = true;
  try {
    if (component) {
      const source = componentDraftData({changes,merged});
      if (visual) {
        pushUndo();
        _projectData = source;
        clearBuilderSelection();
        STATE.selectedBlockId = source.pages[0].blocks[codeSession.index].id;
        codeDialog.close();
        refreshDesignEditor();
        return;
      }
      await saveComponentDesign(preset,source);
      if (standalone) {
        setSaveStatus('saved');
        codeDialog.close();
        leaveEditor();
        toast('Saved component and updated linked copies','success');
        return;
      }
    } else if (preset) {
      updateSiteDesign(preset,changes);
    } else {
      pushUndo();
      applyBlockCode(blocks[0],changes[0],merged[0]);
    }
  } catch (error) {
    console.error(error);
    codeStatus.textContent = error.designMessage || 'Could not save. Check browser storage and whether another tab changed a website.';
    return;
  } finally {
    apply.disabled = false;
  }
  codeDialog.close();
  activeLayer = null;
  if (STATE.currentMode==='code') openSiteFile(currentFile?.path);
  else refreshDesignEditor();
  if (preset) document.querySelector('[data-design="'+preset+'"] .preset-edit')?.focus();
  else document.querySelector('.edit-section-code')?.focus();
  toast(component ? 'Saved component and updated linked copies' : preset ? 'Design updated throughout this project' : 'Section updated','success');
}

codeDialog.querySelector('[data-jump-preview]').onclick=()=>{
  const slider=codeDialog.querySelector('.width-tools input');
  slider.focus({preventScroll:true});
  slider.closest('.source-pane').scrollIntoView({block:'start'});
};
codeDialog.querySelector('[data-jump-edit]').onclick=()=>{
  const tab=codeDialog.querySelector('[data-lang][aria-pressed=true]');
  tab.focus({preventScroll:true});
  tab.scrollIntoView({block:'start'});
};
partPicker.onchange = () => {
  codeSession.index = Number(partPicker.value);
  showCodeLanguage(codeSession.language,codeSession.visible);
};
for (const button of draftTabs) {
  button.onclick=event=>toggleDraftPane(button.dataset.lang,event.shiftKey);
}
codeDialog.querySelector('[data-extract]').onclick = () => {
  const draft = codeSession.drafts[codeSession.index];
  const template = document.createElement('template');
  template.innerHTML = draft.fields.html;
  const rules = [];
  template.content.querySelectorAll('[style]').forEach((el,i) => {
    const name = 'part-' + (i + 1);
    el.classList.add(name);
    const declarations = [...el.style].map(key => '  ' + key + ': ' + el.style.getPropertyValue(key) +
      (el.style.getPropertyPriority(key) ? ' !important' : '') + ';');
    rules.push('.' + name + ' {\n' + declarations.join('\n') + '\n}');
    el.removeAttribute('style');
  });
  if (!rules.length) { codeStatus.textContent = 'No inline styles to move.'; return; }
  codeDialog.dataset.edited = "";
  draft.fields.html = template.innerHTML;
  draft.fields.css = rules.join('\n\n') + '\n\n' + draft.fields.css;
  showCodeLanguage('css');
  previewSectionCode();
  codeStatus.textContent = 'Moved inline styles to CSS classes. This creates custom HTML. Reset code restores the visual layout.';
};
codeDialog.querySelector('[data-run]').onclick = () => previewSectionCode(true);
codeDialog.querySelector('[data-reset]').onclick = () => {
  const draft = codeSession.drafts[codeSession.index];
  codeDialog.dataset.edited = "";
  draft.fields = {...draft.original};
  showCodeLanguage(codeSession.language,codeSession.visible);
  previewSectionCode();
  codeStatus.textContent = 'Original restored in preview. Apply to keep the reset, or cancel to discard it.';
};
codeDialog.querySelector('[data-apply]').onclick = () => applySectionCode();
function cancelCodeEditor() {
  if (codeDialog.querySelector('[data-apply]').disabled) return;
  const standalone = codeSession?.standalone;
  codeDialog.close();
  if (standalone && _saveState==='saved') leaveEditor();
}
codeDialog.querySelector('[data-cancel]').onclick = cancelCodeEditor;
codeDialog.oncancel = event=>{
  if (!codeSession?.standalone) return;
  event.preventDefault();
  document.getElementById('editor-back-btn').click();
};
codeDialog.onclose = () => {
  if (codeDialog.open) return;
  clearDraftEditors();
  if (codeSession?.standalone) document.getElementById('component-view').textContent='Code';
  clearTimeout(codeTimer);
  codeFrame.removeAttribute('srcdoc');
  codeSession = null;
};

// Properties edits the same draft as the three source tabs. Only patch the
// chosen range. Serializing a DOM here would change unrelated author markup.
function showSectionProperties(draft) {
  const panel=codeDialog.querySelector('#section-properties');
  const {fields}=draft;
  const nodes=htmlTree(fields.html).nodes;
  panel.replaceChildren();
  if (!nodes.length) {
    inspectorControl(panel,'p','Add an element in HTML or Visual to edit its properties.');
    return;
  }
  const picker=fileField(panel,'Element','select');
  picker.dataset.viewOnly='';
  for (const node of nodes) {
    const name=node.attrs.id ? '#'+node.attrs.id : node.attrs.class ? '.'+node.attrs.class.trim().split(/\s+/).at(-1) : '';
    const text=layerText(node).slice(0,38);
    picker.append(new Option((node.index+1)+' · '+node.tag+name+(text?' — '+text:''),node.index));
  }
  picker.selectedIndex=nodes[draft.selected] ? draft.selected : 0;
  const controls=inspectorControl(panel,'div');
  function inspect() {
    controls.replaceChildren();
    const index=draft.selected=picker.selectedIndex;
    const current=()=>htmlTree(fields.html).nodes[index];
    const node=current();
    if (canvasTextNode(node)) {
      const text=fileField(controls,/^h\d$/.test(node.tag)?'Heading text':'Text','text',node.texts[0]?.value || '');
      text.oninput=()=>{
        const item=current();
        fields.html=patchSource(fields.html,[{from:item.loc.startTag.endOffset,to:item.loc.endTag.startOffset,value:escapeHtml(text.value)}]);
        picker.selectedOptions[0].text=picker.selectedOptions[0].text.split(' — ')[0]+(text.value?' — '+text.value.slice(0,38):'');
        queueSectionPreview();
      };
    }
    const template=document.createElement('template');
    template.innerHTML=decorateSource(fields.html,htmlTree(fields.html).nodes);
    const target=template.content.querySelector('[data-editor-layer="'+index+'"]');
    if (!target) return;
    const root=!draft.custom && !['element','html'].includes(draft.base.type) && !node.parent &&
      (fields.html===draft.original.html || !!mergeSectionEdits(draft.base,fields.html,codeSession.project));
    const matches=rule=>{
      try {
        if (rule.selector.includes(':scope')) return root && target.matches(rule.selector);
        return target.matches(rule.selector);
      } catch {return false;}
    };
    const rules=styleRuleRanges(fields.css).filter(matches);
    const selector=sectionElementSelector(target,template.content,root);
    const inline={inline:true,label:'Inline CSS'};
    const base=rules.filter(r=>!r.conditions.length);
    const options=[...rules];
    if (!base.length) options.push({selector,conditions:[]});
    if (node.attrs.style!=null) options.unshift(inline);
    const source=fileField(controls,'Style source','select');
    source.dataset.viewOnly='';
    function addOption(rule,i) {
      source.append(new Option(rule.label || [rule.selector,...rule.conditions].join(' · '),i));
    }
    options.forEach(addOption);
    const previous=options.findIndex((rule,i)=>source.options[i].text===draft.source);
    source.selectedIndex=previous>=0 ? previous : options.indexOf(node.attrs.style!=null ? inline : base.at(-1) || options.at(-1));
    const narrow=fileButton(controls,'Style up to this width',()=>{
      const limit=sectionWidth.width;
      const media='@media (max-width: '+limit+'px)';
      let i=options.findIndex(rule=>rule.conditions?.length===1 &&
        rule.conditions[0].replace(/\s/g,'')===media.replace(/\s/g,'') && rule.selector===selector);
      if (i<0) {
        i=options.length;
        options.push({selector,conditions:[media]});
        addOption(options[i],i);
      }
      source.selectedIndex=i;
      populate();
      source.focus();
    });
    narrow.id='style-at-width';
    narrow.textContent='Style up to '+sectionWidth.width+'px';
    const group=inspectorControl(controls,'div',null,'css-inspector');
    function populate() {
      group.replaceChildren();
      const opt=options[source.selectedIndex];
      draft.source=source.selectedOptions[0].text;
      const rule=()=>styleRuleRanges(fields.css).filter(matches)[rules.indexOf(opt)];
      const read=()=>{
        if (opt.inline) return current().attrs.style || '';
        const range=rule();
        return range ? fields.css.slice(range.from,range.to) : '';
      };
      if (opt.conditions?.length) inspectorControl(group,'small','Only applies when the selected condition matches. Text changes apply at every width.');
      if (opt.conditions?.length && node.attrs.style) inspectorControl(group,'small','Inline styles can override this rule. Move those declarations to CSS to make them responsive.');
      if (!opt.inline && template.content.querySelectorAll(opt.selector).length>1) {
        inspectorControl(group,'small','This rule styles multiple elements in this component.');
      }
      const sync=styleControls(group,node.tag,read,value=>{
        const range=rule();
        if (opt.inline) fields.html=patchSource(fields.html,[attributeChange(fields.html,current(),'style',value || null)]);
        else if (range) fields.css=patchSource(fields.css,[{...range,value}]);
        else {
          const condition=opt.conditions[0];
          const indent=condition ? '  ' : '';
          let css=indent+opt.selector+' {\n'+indent+'  '+value+'\n'+indent+'}';
          if (condition) css=condition+' {\n'+css+'\n}';
          fields.css=[fields.css.trimEnd(),css].filter(Boolean).join('\n\n');
          rules.push(opt);
        }
        queueSectionPreview();
        sync();
      });
      sync();
    }
    source.onchange=populate;
    populate();
  }
  picker.onchange=()=>{draft.source=null;inspect();};
  inspect();
  panel.scrollTop=0;
}

function sectionElementSelector(target,fragment,root) {
  // Generated root styles use :scope.class. Match their specificity so
  // the new breakpoint can override the default without !important.
  if (root) {
    const name=[...target.classList].findLast(c=>c.startsWith('fw-') && c!=='fw-block');
    return name ? ':scope.'+CSS.escape(name) : ':scope';
  }
  const name=CSS.escape(target.localName);
  for (const candidate of [target.id && '#'+CSS.escape(target.id),...[...target.classList].reverse().map(c=>'.'+CSS.escape(c)),name]) {
    if (candidate && fragment.querySelectorAll(candidate).length===1) return candidate;
  }
  const path=[];
  for (let el=target;el;el=el.parentElement) {
    const same=[...el.parentNode.children].filter(n=>n.localName===el.localName);
    path.unshift(CSS.escape(el.localName)+(same.length>1?':nth-of-type('+(same.indexOf(el)+1)+')':''));
    if (fragment.querySelectorAll(path.join(' > ')).length===1) break;
  }
  return path.join(' > ');
}
