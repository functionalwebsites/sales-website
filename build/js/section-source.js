// Format only element-only containers. Whitespace in prose, inline runs and
// preformatted content belongs to the author and can affect layout.
function indentSectionHTML(html) {
  const edits = [];
  const inline = /^(a|span|strong|em|b|i|small|code|br|img|input|button|label|svg)$/;
  function visit(raw, depth) {
    const loc = raw.sourceCodeLocation;
    if (!loc?.endTag || /^(pre|code|textarea|script|style|svg|template|title)$/.test(raw.tagName)) return;
    const children = raw.childNodes.filter(n=>n.nodeName !== '#text' || n.value.trim());
    if (!children.length || children.some(n=>!n.tagName || !n.sourceCodeLocation)) return;
    // Leave inline runs together unless their parent lays them out as separate items.
    if (children.length > 1 && children.some(n=>inline.test(n.tagName)) &&
        !children.every(n=>n.tagName==='button') && !children.some(n=>n.tagName==='div')) return;
    let from = loc.startTag.endOffset;
    const gap = (to,level) => {
      if (to >= from && !html.slice(from,to).trim()) edits.push({from,to,value:'\n'+'  '.repeat(level)});
    };
    for (const child of children) {
      gap(child.sourceCodeLocation.startOffset,depth+1);
      visit(child,depth+1);
      from = child.sourceCodeLocation.endOffset;
    }
    gap(loc.endTag.startOffset,depth);
  }
  for (const root of htmlTree(html).tree.childNodes) visit(root,0);
  return patchSource(html,edits);
}

function formatSectionRule(name, style) {
  // Parse declaration boundaries so URLs, quoted semicolons and var() survive.
  const source = 'x{'+style+'}';
  const declarations = declarationParser.parse(source).topNode.firstChild?.getChild('Block')?.getChildren('Declaration') || [];
  const lines = declarations.map(d=>{
    const colon = d.getChild(':');
    if (!colon) return source.slice(d.from,d.to);
    return source.slice(d.from,colon.to)+' '+source.slice(colon.to,d.to).trim();
  });
  return '.'+name+' {\n  '+(lines.length ? lines.join(';\n  ')+';' : style)+'\n}';
}

function sectionSource(html, editing, block) {
  // An authored subtree can depend on whitespace or inline styles. Keep it
  // verbatim, even if its parent is a generated layout.
  const protectedHTML = [];
  if (block) walkBuilderBlocks([block],child=>{
    const source = rawElementHTML(child);
    if (!source?.includes('<') || !html.includes(source)) return;
    const marker = '<!--fw-source-'+child.id+'-->';
    if (html.includes(marker)) return;
    protectedHTML.push({marker,source});
    html = html.replace(source,()=>marker);
  });
  const {nodes} = htmlTree(html);
  const edits = [], groups = new Map(), rules = new Map();
  let rootSelector;
  for (const node of nodes) {
    const style = node.attrs.style;
    if (!style || !node.loc.attrs?.style || /^(svg|path|script|style)$/.test(node.tag)) continue;
    const classes = (node.attrs.class || '').split(/\s+/);
    if (editing && classes.some(c=>['block-wrapper','column-width-handle','block-controls'].includes(c))) continue;
    const existing = classes.filter(c=>/^fw-[\w-]+$/.test(c) && c!=='fw-block').at(-1);
    const role = node.attrs.role;
    const label = {a:'link',div:'content',img:'photo',th:'column-title',td:'cell',p:'paragraph'}[node.tag] || node.tag;
    const base = existing || 'fw-'+(role && /^[a-z-]+$/.test(role) ? role : label);
    if (!groups.has(base)) groups.set(base,new Map());
    const variants = groups.get(base);
    if (!variants.has(style)) variants.set(style,[]);
    variants.get(style).push({node,existing});
  }
  for (const [base,variants] of groups) {
    let i = 0;
    for (const [style,targets] of variants) {
      const name = variants.size === 1 ? base : base+'-'+(++i);
      rules.set('.'+name,formatSectionRule(name,style));
      for (const {node,existing} of targets) {
        if (!node.parent) rootSelector = '.'+name;
        const attr = node.loc.attrs.style;
        const from = html[attr.startOffset-1] === ' ' ? attr.startOffset-1 : attr.startOffset;
        edits.push({from,to:attr.endOffset,value:''});
        if (existing !== name) {
          const classes = [node.attrs.class,name].filter(Boolean).join(' ');
          edits.push(attributeChange(html,node,'class',classes));
        }
      }
    }
  }
  let clean = patchSource(html,edits);
  if (!editing) clean = indentSectionHTML(clean);
  for (const {marker,source} of protectedHTML) clean = clean.replace(marker,()=>source);
  return {html:clean,rules,rootSelector};
}

// Only store rules the author actually changed. Untouched styles continue to
// follow the visual controls when a preset is inserted or edited again.
function sectionStyles(rules, code, rootSelector) {
  const styles = [];
  for (const [selector,rule] of rules) {
    const edit = code?.rules?.[selector];
    let text = edit?.css ?? rule;
    // Keep the native controls for declarations that the user didn't edit.
    if (edit) {
      const current = new Map(rule.split('\n').map(line=>[line.split(':')[0],line]));
      text = text.split('\n').map(line=>{
        const key = line.split(':')[0];
        return edit.unchanged.includes(key) ? current.get(key) ?? line : line;
      }).join('\n');
    }
    // Inside @scope a plain class matches descendants. Explicitly target
    // the section itself when drawing its background, spacing and type.
    if (text) styles.push(selector === rootSelector ? ':scope'+text : text);
  }
  if (code?.css) styles.push(code.css);
  return styles.join('\n\n');
}

function sectionStyleEdits(rules, css) {
  const changes = {}, remove = [], seen = new Set();
  for (const rule of declarationParser.parse(css).topNode.getChildren('RuleSet')) {
    const block = rule.getChild('Block');
    if (!block) continue;
    const selector = css.slice(rule.from,block.from).trim();
    if (!rules.has(selector) || seen.has(selector)) continue;
    seen.add(selector);
    const text = css.slice(rule.from,rule.to);
    if (text !== rules.get(selector)) {
      const defaults = rules.get(selector).split('\n');
      const unchanged = text.split('\n').filter(line=>/^  [\w-]+:/.test(line) && defaults.includes(line))
        .map(line=>line.split(':')[0]);
      changes[selector] = {css:text,unchanged};
    }
    remove.push({from:rule.from,to:rule.to,value:''});
  }
  // Replacing the entire sheet with custom CSS is also supported by older projects.
  if (seen.size || !css.trim()) {
    for (const key of rules.keys()) if (!seen.has(key)) changes[key] = {css:'',unchanged:[]};
  }
  const result = {};
  if (Object.keys(changes).length) result.rules = changes;
  const extra = patchSource(css,remove).trim();
  if (extra) result.css = extra;
  return result;
}

// Only the builder's own header and form embed assets in the root. Never
// lift scripts out of user HTML (their position can affect execution).
function generatedComponentParts(html,block,styles=true,scripts=true) {
  const parts={html,css:'',js:''};
  if (!['nav','form'].includes(block.type)) return parts;
  const root=htmlTree(html).nodes[0];
  if (!root) return parts;
  const edits=[];
  for (const child of root.raw.childNodes) {
    const loc=child.sourceCodeLocation;
    if (!loc?.endTag || child.attrs?.length) continue;
    const text=html.slice(loc.startTag.endOffset,loc.endTag.startOffset);
    if (styles && child.tagName==='style' && block.type==='nav' && text.includes('.nav-links')) {
      // A component is already scoped. Use local selectors that work
      // even when a linked copy has a different generated ID.
      const selector='#'+CSS.escape(root.attrs.id);
      parts.css=text.replaceAll(selector+' .','.')
        .replaceAll(selector+' :is(',':is(').replaceAll(selector,':is(:scope, .fw-nav)')
        .replace(/^    /gm,'').trim()
        .replace(/html:has\(dialog\.nav-panel\[open\]\) \{ overflow:hidden; \}\s*/, '');
      const declarations=styleRuleRanges(parts.css).map(rule=>{
        const indent='  '.repeat(rule.conditions.length);
        const formatted=formatSectionRule('rule',parts.css.slice(rule.from,rule.to));
        return {...rule,value:formatted.slice(formatted.indexOf('{')+1,-1).replaceAll('\n','\n'+indent)};
      });
      parts.css=patchSource(parts.css,declarations).replace(/([^\s])\{/g,'$1 {').replace(/\n\s*\n/g,'\n');
    } else if (scripts && child.tagName==='script' && text.includes('setupMobileMenu')) {
      parts.js=text.trim().replace("document.currentScript.closest('nav')",
        "section.matches('nav') ? section : section.querySelector('nav')");
    } else if (scripts && child.tagName==='script' && text.includes('fw-mailto-')) {
      parts.js=text.replace(/^  /gm,'').trim()
        .replace(/document\.getElementById\("fw-mailto-[\w-]+-thanks"\)/, 'form.nextElementSibling')
        .replace(/document\.getElementById\("fw-mailto-[\w-]+"\)/, "section.querySelector('form')");
    } else continue;
    edits.push({from:loc.startOffset,to:loc.endOffset,value:''});
  }
  parts.html=patchSource(html,edits);
  return parts;
}
