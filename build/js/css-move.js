// Plan the changes on a snapshot. Nothing in the project changes until Apply.
const moveCSS=(()=>{
  const dialog=document.getElementById('css-move');
  const form=dialog.querySelector('form');
  const {sheet,includeAttributes,blocks}=form.elements;
  const apply=form.querySelector('[type=submit]');
  dialog.querySelector('[type=button]').onclick=()=>dialog.close();
  document.getElementById('move-css').onclick=()=>open();

  function readPage(file) {
    const nodes=[],styles=[];
    const tree=EditorKit.parse(file.content,{sourceCodeLocationInfo:true});
    let headEnd,bodyStart,htmlStart,doctypeEnd=0,base=false;
    function visit(raw) {
      const tag=raw.tagName,loc=raw.sourceCodeLocation;
      if (tag==='template' || tag==='noscript') return;
      if (raw.nodeName==='#documentType') doctypeEnd=loc.endOffset;
      if (tag==='html') htmlStart=loc?.startTag?.endOffset;
      if (tag==='head') headEnd=loc?.endTag?.startOffset;
      if (tag==='body') bodyStart=loc?.startTag?.startOffset;
      if (loc?.startTag) {
        const attrs=Object.fromEntries(raw.attrs.map(a=>[a.name,a.value]));
        if (tag==='base' && attrs.href!=null) base=true;
        if (tag==='link' && attrs.rel?.toLowerCase().split(/\s+/).includes('stylesheet')) {
          const path=localFilePath(attrs.href?.trim(),file.path);
          const restricted=attrs.disabled!=null || attrs.integrity!=null ||
            /alternate/i.test(attrs.rel) || (attrs.media && !/^all$/i.test(attrs.media.trim()));
          styles.push({path,restricted,loc});
        } else if (tag==='style' && raw.namespaceURI==='http://www.w3.org/1999/xhtml') {
          const text=loc.endTag && file.content.slice(loc.startTag.endOffset,loc.endTag.startOffset);
          if (text?.trim()) styles.push({text,loc,attrs});
        }
        nodes.push({tag,attrs,loc});
      }
      for (const child of raw.childNodes || []) visit(child);
    }
    visit(tree);
    return {file,nodes,styles,base,insert:headEnd ?? bodyStart ?? htmlStart ?? doctypeEnd};
  }

  function simpleBlock(block) {
    if (!block) return false;
    for (let n=block.firstChild;n;n=n.nextSibling) {
      if (!['{','}','Declaration',';','Comment'].includes(n.name)) return false;
    }
    return true;
  }
  // Only move complete CSS. Resolve local url() paths relative to their new
  // file without rewriting strings, comments, external URLs or data URLs.
  function relocate(text,from,to,attribute=false) {
    const css=attribute ? 'x{'+text+'}' : text;
    const tree=declarationParser.parse(css);
    const edits=[];
    const rebase=from.split('/').slice(0,-1).join('/')!==to.split('/').slice(0,-1).join('/');
    let unsafe=false;
    tree.iterate({enter({node}) {
      if (node.type.isError || node.name==='NamespaceStatement' ||
          (from!==to && ['CharsetStatement','ImportStatement'].includes(node.name))) unsafe=true;
      if (!rebase || node.name!=='CallLiteral') return;
      if (css.slice(node.from,node.firstChild.to).toLowerCase()!=='url') return;
      const arg=node.getChild('StringLiteral') || node.getChild('ParenthesizedContent');
      if (!arg) { unsafe=true; return; }
      const quote=arg.name==='StringLiteral'?1:0;
      const url=css.slice(arg.from+quote,arg.to-quote).trim();
      if (!url || /^(?:[a-z][a-z0-9+.-]*:|[/#])/i.test(url)) return;
      if (url.includes('\\') || url.startsWith('?')) { unsafe=true; return; }
      const resolved=new URL(url,'https://preview.invalid/'+from);
      const value=relativeFilePath(to,resolved.pathname.slice(1))+resolved.search+resolved.hash;
      edits.push({from:arg.from+quote,to:arg.to-quote,value});
    }});
    if (unsafe || (rebase && /image-set\s*\(/i.test(css))) return null;
    if (attribute) {
      const block=tree.topNode.firstChild?.getChild('Block');
      if (!simpleBlock(block) || block.to!==css.length || !block.getChild('Declaration')) return null;
    }
    const result=patchSource(css,edits);
    return attribute ? result.slice(2,-1).trim() : result;
  }

  function declarations(text) {
    const css='x{'+text+'}';
    const block=declarationParser.parse(css).topNode.firstChild.getChild('Block');
    const lines=[];
    for (let node=block.firstChild;node;node=node.nextSibling) {
      if (node.name==='Comment') lines.push(css.slice(node.from,node.to));
      if (node.name==='Declaration') {
        const colon=node.getChild(':');
        if (!colon) return text;
        lines.push(css.slice(node.from,colon.to)+' '+css.slice(colon.to,node.to).trim()+';');
      }
    }
    return lines.join('\n  ');
  }

  // Use the browser to expand shorthands, but keep the original source.
  // Treat physical and logical properties as potentially overlapping.
  function propertyGroup(key) {
    if (/^(?:margin|padding|border)-/.test(key)) return key.split('-')[0];
    if (/^(?:min-|max-)?(?:width|height|block-size|inline-size)$/.test(key)) return 'size';
    if (/^(top|right|bottom|left|inset-.*)$/.test(key)) return 'inset';
    return key;
  }
  function mergeRules(css) {
    const edits=[],seen=new Map();
    const properties=new Map();
    const style=document.createElement('div').style;
    let merged=0,separate=0;
    for (let rule=declarationParser.parse(css).topNode.firstChild;rule;rule=rule.nextSibling) {
      if (rule.name==='Comment') continue;
      // Never combine a conditional rule with a base rule. Two base rules
      // can still combine across a breakpoint that styles unrelated things.
      if (rule.name==='MediaStatement' || rule.name==='SupportsStatement') {
        rule.cursor().iterate(node=>{
          if (node.name!=='Declaration') return;
          style.cssText=css.slice(node.from,node.to);
          for (const name of Array.from(style,propertyGroup)) properties.set(name,rule.from);
        });
        continue;
      }
      const block=rule.getChild('Block');
      if (rule.name!=='RuleSet' || !simpleBlock(block) || css[block.to-1]!=='}') {
        seen.clear();
        properties.clear();
        continue;
      }
      const selector=css.slice(rule.from,block.from).trim();
      const body=css.slice(block.from+1,block.to-1);
      style.cssText=body;
      const keys=Array.from(style,propertyGroup);
      const previous=seen.get(selector);
      const entry={from:rule.from,to:rule.to,body,keys};
      if (previous) {
        const adjacent=previous.to===rule.from || !css.slice(previous.to,rule.from).replace(/\/\*[\s\S]*?\*\//g,'').trim();
        const safe=adjacent || (previous.keys.length && !previous.keys.includes('all') &&
          !previous.keys.some(key=>properties.get(key)>previous.from) && !(properties.get('all')>previous.from));
        if (safe) {
          const before=previous.body.trim(),after=body.trim();
          const content=declarations(before===after ? before : before+(before && !before.endsWith(';')?';':'')+'\n'+after);
          entry.body='\n  '+content+'\n';
          entry.keys=[...new Set([...previous.keys,...keys])];
          if (previous.edit) previous.edit.value='';
          else edits.push({from:previous.from,to:previous.to,value:''});
          entry.edit={from:rule.from,to:rule.to,value:css.slice(rule.from,block.from+1)+entry.body+'}'};
          edits.push(entry.edit);
          merged++;
        } else separate++;
      }
      for (const key of entry.keys) properties.set(key,rule.from);
      seen.set(selector,entry);
    }
    return {css:patchSource(css,edits).trim()+'\n',merged,separate};
  }

  function selectors(node) {
    const {id}=node.attrs;
    return [...(id ? ['#'+CSS.escape(id)] : []),
      ...(node.attrs.class || '').split(/\s+/).filter(Boolean).map(c=>'.'+CSS.escape(c))];
  }

  // Reuse a selector only when every match will get the same declarations.
  // An unstyled sibling or a second page using the class must stay untouched.
  function moveAttributes(page,others,files,path,selected,changes,notes) {
    const targets=new Map(),matches=new Map(),rules=new Map(),generated=new Map();
    for (const current of [page,...others]) {
      for (const node of current.nodes) {
        for (const selector of selectors(node)) {
          if (!matches.has(selector)) matches.set(selector,[]);
          matches.get(selector).push(node);
        }
        if (current!==page || (selected && selected!==node) || !node.loc.attrs?.style || !node.attrs.style?.trim()) continue;
        const body=relocate(node.attrs.style,page.file.path,path,true);
        if (body) targets.set(node,body);
        else notes.add('Some style attributes need a manual edit and stayed in the HTML.');
      }
    }
    const taken=[...files.values()].filter(f=>!f.binary && /\.(css|html)$/i.test(f.path)).map(f=>f.content);
    const html=page.file.content;
    for (const [node,body] of targets) {
      const style=node.loc.attrs.style;
      let from=style.startOffset;
      while (from>node.loc.startOffset && /\s/.test(html[from-1])) from--;
      let selector=selectors(node).find(s=>matches.get(s).every(match=>targets.get(match)===body));
      if (!selector) {
        let name=generated.get(body);
        if (!name) {
          const stem=node.tag.replace(/[^a-z0-9-]/gi,'')+'-style';
          name=stem;
          for (let i=2;matches.has('.'+name) || rules.has('.'+name) ||
            taken.some(src=>src.includes('.'+name));i++) name=stem+'-'+i;
          generated.set(body,name);
        }
        selector='.'+name;
        const classes=[node.attrs.class,name].filter(Boolean).join(' ');
        changes.push(attributeChange(html,node,'class',classes));
      }
      changes.push({from,to:style.endOffset,value:''});
      rules.set(selector,body);
    }
    return {count:targets.size,selector:selected && rules.keys().next().value,
      rules:[...rules].map(([s,body])=>s+' {\n  '+declarations(body)+'\n}')};
  }

  function plan(page,pages,files,path,selected) {
    const existing=files.get(path);
    const others=pages.filter(p=>p!==page && p.styles.some(s=>s.path===path));
    const notes=new Set(),changes=[];
    const {file,styles}=page;
    const sheetText=existing?.content || '';
    if (page.base || (existing && relocate(sheetText,path,path)==null)) {
      return {error:page.base ? 'This page uses a custom base URL. Move its styles by hand.' :
        'This stylesheet has syntax the tool cannot safely merge. Choose a different file.'};
    }
    if (others.length) notes.add('This stylesheet also affects '+others.map(p=>p.file.path).join(', ')+'.');
    const before=[],after=[];
    // Move only adjacent stylesheets in load order. A link in between two
    // sheets can change the cascade even if its contents are unavailable.
    let insert=page.insert;
    if (blocks.checked) {
      const pivot=existing ? styles.findIndex(s=>s.path===path) : styles.length;
      for (const step of [-1,1]) {
        if (step<0 && /@(import|charset)\b/i.test(sheetText)) continue;
        for (let i=pivot+step;styles[i]?.text;i+=step) {
          const {loc,attrs,text}=styles[i];
          if (Object.keys(attrs).some(k=>!['type','media'].includes(k)) ||
              (attrs.type && attrs.type.toLowerCase()!=='text/css')) break;
          const css=relocate(text,file.path,path);
          if (!css) break;
          const chunk=attrs.media ? '@media '+attrs.media+' {\n'+css.trim()+'\n}' : css.trim();
          if (step<0) before.unshift(chunk);
          else after.push(chunk);
          changes.push({from:loc.startOffset,to:loc.endOffset,value:''});
          if (!existing) insert=loc.startOffset;
        }
      }
    }
    const moved=before.length+after.length;
    if (blocks.checked && moved<styles.filter(s=>s.text).length) {
      notes.add('Some blocks stayed in place to preserve load order, special attributes or unsupported CSS.');
    }
    const {count,rules,selector}=includeAttributes.checked
      ? moveAttributes(page,others,files,path,selected,changes,notes) : {count:0,rules:[]};
    if (!existing && changes.length) {
      const tag='<link rel="stylesheet" href="'+escAttr(relativeFilePath(file.path,path))+'">';
      if (moved) changes.find(c=>c.from===insert).value=tag;
      else changes.push({from:insert,to:insert,value:(insert && file.content[insert-1]!=='\n' ? '\n' : '')+(insert ? '  ' : '')+tag+'\n'});
    }
    for (const change of changes) {
      if (change.value || !file.content.startsWith('<',change.from)) continue;
      const start=file.content.lastIndexOf('\n',change.from-1)+1;
      const end=file.content.slice(change.to).match(/^[ \t]*\r?\n/);
      if (end && !file.content.slice(start,change.from).trim()) {
        change.from=start;
        change.to+=end[0].length;
      }
    }
    const html=patchSource(file.content,changes);
    const joined=[...before,sheetText.trimEnd(),...after,...rules].filter(Boolean).join('\n\n');
    const {css,merged,separate}=mergeRules(joined);
    if (separate) notes.add('Competing rules were kept in order.');
    const result=[count && (count===1?'1 style attribute':count+' style attributes'),
      moved && (moved===1?'1 style block':moved+' style blocks'),
      merged && (merged===1?'1 duplicate selector merged':merged+' duplicate selectors merged')];
    return {html,css,path,selector,notes:[...notes].join(' '),summary:changes.length ?
      result.filter(Boolean).join(' · ') : 'No styles selected to move.',canApply:!!changes.length};
  }

  function open(element) {
    const files=publicSiteFiles(_projectData);
    const pages=[...files.values()].filter(f=>f.pageIndex!=null).map(readPage);
    const page=pages.find(p=>p.file.path===selectedPagePath());
    if (!page?.file.customized) return;
    const selected=element && page.nodes.find(n=>n.loc.startOffset===element.loc.startOffset);
    if (element && !selected) return;
    const paths=page.styles.filter(s=>s.path && !s.restricted && /\.css$/i.test(s.path) &&
      files.has(s.path) && page.styles.filter(other=>other.path===s.path).length===1).map(s=>s.path);
    const stem=page.file.path.replace(/(^|\/)index\.html$/,'$1style.html').replace(/\.html$/,'');
    let fresh=stem+'.css';
    for (let i=2;filePathTaken(files,fresh) || pages.some(p=>p.styles.some(s=>s.path===fresh));i++) fresh=stem+'-'+i+'.css';
    sheet.replaceChildren(...paths.map(path=>new Option(path,path)),new Option('Create '+fresh,fresh));
    sheet.value=paths.includes(currentFile?.path) ? currentFile.path : paths.at(-1) || fresh;
    form.querySelector('[data-description]').textContent=selected ?
      'Review the styles for this <'+selected.tag+'> in '+page.file.path+'.' :
      'Review the changes to '+page.file.path+' and its stylesheet. Only matching selectors with compatible rules are combined.';
    includeAttributes.checked=page.nodes.some(n=>n.attrs.style?.trim());
    blocks.checked=!selected && page.styles.some(s=>s.text);
    for (const input of [blocks,includeAttributes]) input.parentElement.hidden=!(includeAttributes.checked && blocks.checked);
    const htmlPath=form.querySelector('#move-html-path');
    const cssPath=form.querySelector('#move-css-path');
    htmlPath.textContent=page.file.path;
    let draft;
    function review() {
      draft=plan(page,pages,files,sheet.value,selected);
      form.querySelector('[data-result]').textContent=draft.error || draft.summary;
      form.querySelector('[data-warning]').textContent=draft.notes || '';
      apply.disabled=!draft.canApply;
      form.querySelector('.move-preview').hidden=apply.disabled;
      cssPath.textContent=sheet.value;
      htmlPath.nextElementSibling.textContent=draft.html || '';
      cssPath.nextElementSibling.textContent=draft.css || '';
    }
    form.onchange=review;
    form.onsubmit=event=>{
      event.preventDefault();
      if (!draft.canApply) return;
      const current=publicSiteFiles(_projectData);
      if (selectedPagePath()!==page.file.path || current.get(page.file.path)?.content!==page.file.content ||
          current.get(draft.path)?.content!==files.get(draft.path)?.content) {
        form.querySelector('[data-warning]').textContent='The files changed. Close this review and reopen Move CSS.';
        apply.disabled=true;
        return;
      }
      pushUndo();
      _undoPending=false;
      writeSiteFile(page.file,draft.html);
      if (files.has(draft.path)) writeSiteFile(files.get(draft.path),draft.css);
      else sourceState().added[draft.path]=draft.css;
      dialog.close();
      if (STATE.currentMode==='code') {
        openSiteFile(draft.path);
        sourceEditor.focus();
      } else {
        renderCanvas();
        renderLayoutList();
        renderProps();
        const picker=document.querySelector('.css-inspector [aria-label="Style source"]');
        const rule=picker && [...picker.options].findLast(o=>o.textContent===draft.selector+' · '+draft.path);
        if (rule) {
          picker.value=rule.value;
          picker.dispatchEvent(new Event('change'));
        }
        picker?.focus();
      }
      toast('Moved CSS to '+draft.path+'.','info');
    };
    review();
    showBuilderScreen(dialog);
    dialog.scrollTop=0;
  }
  return {open};
})();
