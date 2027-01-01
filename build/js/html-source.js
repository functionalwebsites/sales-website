const declarationParser = EditorKit.css().language.parser;
// Keep offsets into the author's source. The DOM is for preview only, never for serializing the page.
const nonVisual = new Set(['head','style','link','script','meta','base','title','template','noscript']);
const voidTags = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const layerPage = () => _projectData.pages[STATE.currentPageIndex];
function htmlTree(source, documentMode = false) {
  const options = {sourceCodeLocationInfo:true};
  const tree = documentMode ? EditorKit.parse(source,options) : EditorKit.parseFragment(source,options);
  const nodes = [];
  const visit = (raw,parent) => {
    if (nonVisual.has(raw.tagName)) return;
    const loc = raw.sourceCodeLocation;
    if (loc?.startTag && !['html','body'].includes(raw.tagName)) {
      const item = {
        raw, loc, tag:raw.tagName, index:nodes.length, parent, children:[],
        attrs:Object.fromEntries(raw.attrs.map(a=>[a.prefix ? a.prefix+':'+a.name : a.name,a.value])),
        texts:raw.childNodes.filter(n=>n.nodeName === '#text' && n.sourceCodeLocation)
      };
      parent?.children.push(item);
      nodes.push(item);
      parent = item;
    }
    for (const child of raw.childNodes || []) visit(child,parent);
  };
  visit(tree,null);
  return {tree,nodes};
}
function patchSource(html, changes) {
  for (const {from,to,value} of changes.sort((a,b)=>b.from-a.from)) {
    html = html.slice(0,from) + value + html.slice(to);
  }
  return html;
}
function attributeChange(source,node,key,value) {
  // HTML token offsets are lowercase even when SVG adjusts the DOM name to viewBox.
  const attr = node.loc.attrs?.[key.toLowerCase()];
  if (attr) return {from:attr.startOffset,to:attr.endOffset,value:value == null ? '' : key + '="' + escAttr(value) + '"'};
  const end = node.loc.startTag.endOffset;
  const pos = end - (source[end-2] === '/' ? 2 : 1);
  return {from:pos,to:pos,value:value == null ? '' : ' ' + key + '="' + escAttr(value) + '"'};
}
function layerText(node) {
  return node.texts.map(n=>n.value).join('').trim().replace(/\s+/g,' ');
}
function decorateSource(source,nodes) {
  return patchSource(source,nodes.map(node=>attributeChange(source,node,'data-editor-layer',node.index)));
}
function rawElementHTML(block) {
  return block.props.sectionCode?.html ?? (['element','html'].includes(block.type) ? block.props.code || '' : null);
}
// Small edits are folded back into native properties only if rendering the result
// reproduces the requested HTML. No approximation of a template is saved.
function activeBlockNodes(source, id) {
  const nodes = htmlTree(source).nodes;
  return nodes.filter(node=>{
    let parent = node;
    while (parent && !parent.attrs['data-fw-block']) parent = parent.parent;
    return (!parent || parent.attrs['data-fw-block'] === id) &&
      !node.attrs['data-resize-axis'] && !Object.hasOwn(node.attrs,'data-column-resize-index');
  });
}
function applyVisualAttributes(block,html) {
  const attrs = block.props.htmlAttrs;
  if (!attrs?.length) return html;
  const nodes = activeBlockNodes(html,block.id);
  const changes = [];
  for (const {tag,order,key,value} of attrs) {
    if (!allowedLayerAttribute(key)) continue;
    const target = nodes.filter(n=>n.tag===tag)[order];
    if (target) changes.push(attributeChange(html,target,key,value));
  }
  return patchSource(html,changes);
}
function allowedLayerAttribute(key) {
  return /^[a-z][a-z0-9._:-]*$/i.test(key) && !/^(on|data-(?:fw-|editor-|inline-|block-)|srcdoc$|is$|xmlns)/i.test(key);
}
