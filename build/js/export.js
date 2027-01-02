// Site builder export. Loaded by build/index.html in dependency order.
function exportTimestampForFilename(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate())
  ].join('-') + '_' + [
    pad(date.getHours()),
    pad(date.getMinutes())
  ].join('-');
}

// ============================================================
// PREVIEW AND EXPORT CHECKS
function getImageIssues(projectData) {
  const issues = [];
  const images = projectData.images || [];
  const imageIds = new Set(images.map(img => img.id));
  const totalBytes = images.reduce((sum, img) => sum + dataUrlBytes(img.dataURL), 0);
  images.forEach(img => {
    const size = dataUrlBytes(img.dataURL);
    if (size > 2.5 * 1024 * 1024) issues.push(`Large image: ${img.name} is ${formatBytes(size)}.`);
  });
  if (totalBytes > 12 * 1024 * 1024) issues.push(`Image library is ${formatBytes(totalBytes)} total; export/deploy may be slower.`);

  (projectData.pages || []).forEach(page => {
    (page.blocks || []).forEach(block => {
      const p = block.props || {};
      const refs = [
        ['image', p.src],
        ['hero background', p.bgImage],
        ...((p.cards || []).map((card, index) => [`card ${index + 1} image`, card.img]))
      ];
      refs.forEach(([label, value]) => {
        if (isImageRef(value) && !imageIds.has(imageIdFromRef(value))) {
          issues.push(`${page.name}: missing ${label} from the image library.`);
        }
      });
      if (block.type === 'image' && p.src && !String(p.alt || '').trim()) {
        issues.push(`${page.name}: image block is missing alt text.`);
      }
    });
  });
  return issues;
}

// Inspect rendered HTML, never scripts, comments, or form placeholder attributes.
// Match the actual starter copy so edited fields stop generating reminders.
const starterCopy = new Set([
  ...starterTestimonials.map(item=>item.quote),
  ...Object.values(starterExamples).flatMap(item=>[item.title,item.intro,...item.topics.flat()]),
  'Social proof helps visitors trust you faster. Add a few real reviews to show the quality of your work.',
  'Add proof, pricing, process, or frequently asked questions.','End with a clear next step.',
  'State the practical result customers can expect.','Explain how working with you stays easy.',
  'Show what happens after the first purchase or inquiry.','Summarize a concrete win, project, or customer outcome.',
  'Add numbers, time saved, revenue, bookings, or quality improvements.','Use a specific example that supports the main offer.',
  'Clarify the goal, audience, and must-have details.','Create the core experience with clear copy and useful sections.',
  'Review responsive behavior, connect forms, and publish.',
  'Point visitors to one clear action after they understand the process.',
  'Add response times, service area, booking expectations, or anything visitors should know before reaching out.',
  'Custom HTML block. Click Properties to edit.',
  ...Object.values(SITE_BRIEF_RECIPES).flatMap(recipe=>[recipe.hero,recipe.subheading]),
  'Make your next move','A story worth telling','Explain what makes your work valuable, in your own words.',
  'Your big idea','Give your strongest benefit room to breathe.','Add a helpful explanation here.',
  'Explain the details your visitors need.','Welcome to My Website','Build something amazing today.',
  'Welcome to My Blog','Thoughts, stories, and ideas.','This is the getting started guide.',
  'Welcome to the documentation. Use the navigation to explore topics.',
  'Join thousands of happy users today.','Description of this project.','Building the web.',
  'Lightning fast performance.','Stunning designs out of the box.','Built with security in mind.',
  'Describe this image','Describe this drawing','Describe your featured image','Click to set image URL',
]);
function isPlaceholderCopy(text) {
  return starterCopy.has(text) ||
    /\b(?:lorem ipsum|dolor sit amet|placeholder text|replace (?:this|these|me)|click to edit|start writing your blog content here|use this page to explain|use this section to make|add your (?:section |text )?content here|your (?:tagline|headline|text|brand|company|business name) here|example\.com)\b/i.test(text) ||
    /^(?:Untitled Site|Heading [1-6]|Section Title|Grid item [1-4]|Flex item [1-3]|One color, two jobs|Same color|Custom text|Read down the first column|Continue in the next column|Column \d+(?: content)?|List item|(?:Project|Result) (?:One|Two|Three)|Hi, I['’]m Your Name|Your Name|Placeholder|Paragraph|Link|Button|Span|Preformatted|Caption|Click Here|Your Company|Your Brand)[.!]?$/i.test(text);
}
function inspectPageHTML(data,index,imageMap) {
  const page=data.pages[index];
  const source=page.codeHTML ?? compileDesignerPageHTML(data,index,imageMap ?? buildImageAssetMap(data));
  const {tree,nodes}=htmlTree(source,true);
  const parts=tree.childNodes.find(n=>n.tagName==='html')?.childNodes || [];
  const head=parts.find(n=>n.tagName==='head')?.childNodes || [];
  const body=parts.find(n=>n.tagName==='body');
  const title=head.find(n=>n.tagName==='title')?.childNodes[0]?.value?.trim();
  const description=head.some(n=>n.tagName==='meta' && n.attrs.some(a=>a.name==='name' && a.value.toLowerCase()==='description')
    && n.attrs.some(a=>a.name==='content' && a.value.trim()));
  const bodyText=(body?.childNodes || []).filter(n=>n.nodeName==='#text').map(n=>n.value.trim()).filter(Boolean);
  return {nodes,title,description,bodyText};
}
function placeholderIssues(data,onlyPage,inspections) {
  const issues=[];
  const imageMap=inspections ? null : buildImageAssetMap(data);
  data.pages.forEach((page,pageIndex)=>{
    if (onlyPage!=null && pageIndex!==onlyPage) return;
    const {nodes,title,bodyText}=inspections?.[pageIndex] ?? inspectPageHTML(data,pageIndex,imageMap);
    const seen=new Set();
    function check(text,node) {
      if (!text || seen.has(text) || !isPlaceholderCopy(text)) return;
      seen.add(text);
      const sample=text.length>80 ? text.slice(0,77)+'…' : text;
      issues.push({level:'warning',pageIndex,nodeIndex:node?.index,placeholder:true,
        message:pageFile(page,pageIndex)+' — Make sure to change this placeholder text “'+sample+'”'});
    }
    for (const node of nodes) {
      check(layerText(node),node);
      if (node.tag==='img') check(node.attrs.alt,node);
      if (node.tag==='svg') check(node.attrs['aria-label'],node);
    }
    for (const text of bodyText) check(text);
    check(title);
  });
  return issues;
}
function placeholderReminder(samples) {
  if (!samples.length) return '';
  const rest=samples.length-1;
  return samples[0].message+(rest ? ' Review '+rest+' more in Tools → Design health.' : '');
}
function confirmPreflight(actionLabel,data=_projectData,placeholdersOnly=false,onlyPage) {
  const report = placeholdersOnly ? placeholderIssues(data,onlyPage) : getDesignHealthIssues(data);
  const samples=report.filter(issue=>issue.placeholder);
  const issues=report.filter(issue=>issue.level!=='info' && !issue.placeholder).map(issue=>issue.message);
  if (samples.length) issues.unshift(placeholderReminder(samples));
  if (!issues.length) return true;
  if (actionLabel==='deploying' && report.some(issue=>issue.level==='error')) { openDesignHealthModal(); return false; }
  const shown = issues.slice(0, 8).map(item => `- ${item}`).join('\n');
  const extra = issues.length > 8 ? `\n- ${issues.length - 8} more issue(s).` : '';
  return confirm(`Before ${actionLabel}, check these items:\n\n${shown}${extra}\n\nContinue anyway?`);
}

function getDesignHealthIssues(projectData) {
  const imageMap=buildImageAssetMap(projectData);
  const inspections=projectData.pages.map((_,i)=>inspectPageHTML(projectData,i,imageMap));
  const issues = [...placeholderIssues(projectData,null,inspections),...siteMetadataIssues(projectData,inspections)];
  const bytes = (projectData.images || []).reduce((sum,img)=>sum+dataUrlBytes(img.dataURL),0);
  if(bytes>12*1024*1024)issues.push({level:'warning',message:`Image library totals ${formatBytes(bytes)}. Consider smaller images for a faster site.`});
  return issues;
}

function renderDesignHealthReport() {
  const body = document.getElementById('design-health-body');
  if (!body) return;
  const issues = getDesignHealthIssues(_projectData);
  const counts = {
    error: issues.filter(issue => issue.level === 'error').length,
    warning: issues.filter(issue => issue.level === 'warning').length,
    info: issues.filter(issue => issue.level === 'info').length,
  };
  if (!issues.length) {
    body.innerHTML = '<div style="color:var(--green);font-weight:700;margin-bottom:8px;">No issues found.</div><p>Still preview every page and check your links before publishing.</p>';
    return;
  }
  const groups = [
    ['error', 'Fix Before Launch'],
    ['warning', 'Review Before Export'],
    ['info', 'Helpful Improvements']
  ].map(([level, title]) => {
    const items = issues.filter(issue => issue.level === level);
    if (!items.length) return '';
    const color = level === 'error' ? 'var(--red)' : level === 'warning' ? 'var(--yellow)' : 'var(--text)';
    return `<div style="margin-bottom:14px;"><strong style="display:block;color:${color};margin-bottom:6px;">${title}</strong><ul style="padding-left:18px;margin:0;">${items.map(issue => `<li><span id="review-${issues.indexOf(issue)}">${escapeHtmlForTextarea(issue.message)}</span> <button class="btn btn-ghost btn-sm" aria-describedby="review-${issues.indexOf(issue)}" onclick="focusHealthIssue(${issues.indexOf(issue)})">Review</button></li>`).join('')}</ul></div>`;
  }).join('');
  body.innerHTML = `<div style="margin-bottom:12px;color:var(--text);">Found ${counts.error} error(s), ${counts.warning} warning(s), and ${counts.info} suggestion(s).</div>${groups}`;
}

function openDesignHealthModal() {
  openModal('modal-design-health');
  renderDesignHealthReport();
}

function designerTokensCSS(data) {
  return [
    '/* Design tokens generated by Functional Websites. Edit these first. */',
    buildBrandCSS(data),
    buildStyleSystemCSS(data),
    buildSiteThemeCSS(data),
    ''
  ].join('\n');
}

function designerBaseCSS() {
  return `/* Base reset and accessibility defaults. */
*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; font-family: var(--site-font-family, system-ui, sans-serif); font-size: var(--site-body-size, 16px); line-height: var(--site-line-height, 1.6); background: var(--color-page-bg, #fff); color: var(--color-text-dark, #111); }
img, svg, video, canvas { max-width: 100%; height: auto; }
a { color: inherit; }
:focus-visible { outline: 3px solid var(--color-accent, #b9482e); outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { scroll-behavior: auto !important; transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; } }`;
}

function designerComponentsCSS() {
  return `/* Component helpers for generated sections. Edit these to change repeated export styling. */
${buildGeneratedComponentCSS()}
main { min-height: 60vh; }
section { position: relative; }
button, input, textarea, select { font: inherit; }
nav [data-nav-link="true"] { min-height: 40px; }`;
}

// Shared by the website editor and the standalone backup download page.
function componentMarkup(id,html) {
  return `<!--fw-component:${id}-->${html}<!--/fw-component:${id}-->`;
}

function compileDesignerPageHTML(projectData, pageIndex, imageMap) {
  const page = projectData.pages[pageIndex];
  const faviconMap = buildFaviconAssetMap(projectData);
  const styles = [];
  const renderCtx = {...projectData, _imageMap:imageMap, _faviconMap:faviconMap, _sectionStyles:styles};
  const blocksHTML = (page.blocks || []).map(b=>renderBlock(b,false,renderCtx,true)).join('\n');
  const resolve = text=>resolveCompiledImageRefs(resolveImageSrcs(text,imageMap),projectData,imageMap);
  const sectionCSS = styles.length ? '\n<style>\n'+resolve(styles.join('\n\n'))+'\n</style>' : '';
  const title = pageTitle(projectData, page);
  const extra = (ext,tag)=>(page.linkedFiles || []).filter(path=>path.endsWith(ext)).map(path=>'\n'+tag(escAttr(path))).join('');
  return `<!DOCTYPE html>
<html lang="${escAttr(projectData.meta?.language || 'en')}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escAttr(title)}</title>
${buildMetaTags(renderCtx, page)}
<link rel="stylesheet" href="css/tokens.css">
<link rel="stylesheet" href="css/base.css">
<link rel="stylesheet" href="css/components.css">
<link rel="stylesheet" href="css/pages.css">${extra('.css',url=>`<link rel="stylesheet" href="${url}">`)}${sectionCSS}
</head>
<body class="site-theme-${projectData.siteTheme || 'light'}">
<main>
${resolve(blocksHTML)}
</main>
<script src="js/main.js"><\/script>${extra('.js',url=>`<script src="${url}"><\/script>`)}
</body>
</html>`;
}

function designerSiteJson(data) {
  return JSON.stringify({
    format: 'functional-websites-designer-handoff',
    version: 1,
    exportedAt: new Date().toISOString(),
    name: data.name,
    brandName: data.brandName,
    meta: data.meta,
    brand: data.brand,
    logo: data.logo,
    favicons: (data.favicons || []).map(asset => ({ name: asset.name, rel: asset.rel, sizes: asset.sizes, type: asset.type })),
    styleSystem: normalizeStyleSystem(data.styleSystem),
    pages: (data.pages || []).map(page => ({
      id: page.id,
      name: page.name,
      slug: page.slug,
      meta: page.meta || {},
      blocks: (page.blocks || []).map(block => ({ id: block.id, type: block.type, props: block.props || {} }))
    }))
  }, null, 2);
}

function designerReadme(data) {
  if (data.projectType==='plain') return `# ${data.name}

Open index.html in a browser. Publish your HTML pages and any stylesheets,
scripts and assets you added. No framework or build step is required.

Keep the original ZIP to reopen your work with Upload Existing Site.
${BUILDER_MANIFEST_FILE} and ${BUILDER_PROJECT_FILE} are for the editor only.
`;
  return `# ${data.name}

Exported from Functional Websites.

## File Map
- HTML pages live at the project root.
- \`css/tokens.css\` contains brand colors and design tokens.
- \`css/base.css\` contains reset, accessibility, and base element styles.
- \`css/components.css\` contains reusable generated component helpers.
- \`css/pages.css\` contains custom site CSS from the builder.
- \`js/main.js\` contains custom site JavaScript from the builder.
- \`site.json\` is a designer-readable snapshot of pages, metadata, tokens, and blocks.
- \`${BUILDER_PROJECT_FILE}\` is for importing back into the builder.

## Designer Notes
Start edits in \`css/tokens.css\`, then move to \`css/pages.css\`. Most generated block styles are inline so the site remains portable and easy to host anywhere. For a larger handoff, move repeated inline styles into \`css/components.css\`.

## Continue Editing In The Builder
Keep this ZIP intact. From the builder dashboard, choose "Upload Existing Site" and upload the ZIP.`;
}

// ============================================================
// DOWNLOAD ZIP
// ============================================================
async function downloadZip() {
  const project = codeDialog.open && codeSession?.standalone ? componentDraftData() : _projectData;
  await downloadProjectZip(STATE.currentProjectId,project,true);
}

async function downloadProjectZip(id, data = id === STATE.currentProjectId ? _projectData : getProjectData(id),fullReview=false) {
  if (!confirmPreflight('downloading',data,!fullReview)) return;
  const { zip, name } = createProjectArchive(id, data);
  const blob = await zip.generateAsync({type: 'blob'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}_backup_${exportTimestampForFilename()}.zip`;
  a.click();
  URL.revokeObjectURL(url);
  if (typeof recordZipBackupDownload === 'function') recordZipBackupDownload(id);
  toast('Downloaded!', 'success');
}

// Both standalone backups and portable bundles use the editable site format.
function createProjectArchive(id, data) {
  const meta = STATE.projects.find(p=>p.id===id);
  const name = (meta?.name || data.name || 'website').toLowerCase().replace(/[^a-z0-9]/g,'-');

  const zip = new JSZip();
  const folder = zip.folder(name);
  for (const path of projectFolders(data)) folder.folder(path);

  const imageMap = buildImageAssetMap(data);
  for (const file of publicSiteFiles(data,imageMap).values()) {
    folder.file(file.path, file.content, {base64: !!file.binary});
  }
  if (data.projectType!=='plain') folder.file('site.json', designerSiteJson(data));

  folder.file(BUILDER_MANIFEST_FILE, JSON.stringify({
    format: 'functional-websites-project',
    version: 2,
    transfer: meta && projectVersions.snapshot(meta,data),
    exportedAt: new Date().toISOString(),
    siteName: data.name || meta?.name || 'website',
    projectDataFile: BUILDER_PROJECT_FILE,
    imageStorage: 'images-folder'
  }, null, 2));
  folder.file(BUILDER_PROJECT_FILE, JSON.stringify(createPortableProjectData(data, imageMap), null, 2));

  folder.file('README.md', designerReadme(data));

  return { name, zip };
}

// ============================================================
// SETTINGS
// ============================================================
