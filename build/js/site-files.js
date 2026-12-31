// The public file list is shared by Code, preview, ZIP and both deployment adapters.
// Keep generated files live until someone changes their contents in Code.
function pageFile(page, index) {
  return (page.slug || (index ? 'page' + index : 'index')) + '.html';
}
function sourcePath(data, key) {
  const paths = data.sourceFiles?.paths || {};
  return Object.hasOwn(paths, key) ? paths[key] : key;
}
function safeSitePath(path) {
  return typeof path === 'string' && !/[\\\x00-\x1f:?#]/.test(path)
    && path.split('/').every(part => part && part !== '.' && part !== '..')
    && ![BUILDER_MANIFEST_FILE, BUILDER_PROJECT_FILE, 'site.json', 'readme.md'].includes(path.toLowerCase());
}
// Folders are project metadata. Only real files go to static hosting.
function validFolderPath(path) {
  return typeof path==='string' && /^[\w-]+(?:\/[\w-]+)*$/.test(path) && safeSitePath(path);
}
function projectFolders(data) {
  const list=data.sourceFiles?.folders;
  return Array.isArray(list) ? list.filter(validFolderPath) : [];
}
function fileMime(path) {
  return ({
    html:'text/html', css:'text/css', js:'text/javascript', json:'application/json',
    xml:'application/xml', txt:'text/plain', webmanifest:'application/manifest+json', md:'text/markdown'
  })[path.split('.').pop().toLowerCase()] || mimeFromFilename(path);
}
function localFilePath(url, from) {
  if (!url || /^(?:[a-z]+:|\/\/|#|\?)/i.test(url)) return null;
  try {
    return decodeURIComponent(new URL(url, 'https://preview.invalid/' + from).pathname.slice(1));
  } catch { return null; }
}
function relativeFilePath(from, to) {
  const parts = from.split('/').slice(0,-1);
  const target = to.split('/');
  while (parts.length && parts[0] === target[0]) { parts.shift(); target.shift(); }
  return '../'.repeat(parts.length) + target.join('/');
}
function mapFileLinks(text, path, map) {
  if (path.endsWith('.html')) {
    text = text.replace(/(\b(?:href|src|poster|action)\s*=\s*)(["'])([^"']+)\2/gi,
      (all, attr, quote, url) => attr + quote + map(url) + quote);
  }
  if (/\.(css|html)$/.test(path)) {
    text = text.replace(/url\(\s*(['"]?)([^"'()]+)\1\s*\)/gi,
      (all, quote, url) => 'url(' + quote + map(url) + quote + ')');
  }
  return text;
}
function generatedFileLinks(data, text, key, path) {
  // Visual blocks use project-root URLs. Rebase them for pages in folders.
  if (key.endsWith('.html')) {
    text = text.replace(/<(?:link rel="stylesheet" href="([^"]+)">|script src="([^"]+)"><\/script>)\n?/g,
      (tag, css, js) => sourcePath(data, css || js) === null ? '' : tag);
  }
  return mapFileLinks(text, key, url => {
    const ref = localFilePath(url, key.endsWith('.html') ? 'index.html' : key);
    if (!ref) return url;
    const target = sourcePath(data, ref);
    if (!target || (target === ref && !path.includes('/') && key === path)) return url;
    return relativeFilePath(path, target) + url.slice(url.split(/[?#]/)[0].length);
  });
}
function publicSiteFiles(data, imageMap = buildImageAssetMap(data)) {
  const files = new Map();
  const source = data.sourceFiles || {};
  function add(key, content, options = {}) {
    const {pageIndex, added} = options;
    const path = added || pageIndex != null ? key : sourcePath(data, key);
    if (path === null) return;
    if (!safeSitePath(path)) throw new Error('Invalid site file path ' + path);
    const page = data.pages[pageIndex];
    const override = page ? page.codeHTML : added ? content : source.edits?.[key];
    if (override != null) content = override;
    else if (!options.binary) content = generatedFileLinks(data, content, key, path);
    files.set(path, {key, path, content, type:fileMime(path), customized:override != null, ...options});
  }
  data.pages.forEach((page, pageIndex) => {
    add(pageFile(page,pageIndex), page.codeHTML ?? compileDesignerPageHTML(data,pageIndex,imageMap), {pageIndex});
  });
  if (data.projectType!=='plain') {
    add('css/tokens.css', designerTokensCSS(data));
    add('css/base.css', designerBaseCSS());
    add('css/components.css', designerComponentsCSS());
    add('css/pages.css', data.globalCSS || '', {global:'globalCSS'});
    add('js/main.js', data.globalJS || '', {global:'globalJS'});
  }
  for (const img of data.images || []) {
    const name = imageMap[imageRef(img.id)] || imageMap[img.dataURL] || sanitizeAssetFilename(img.name);
    const bytes = img.dataURL?.split(',')[1];
    if (bytes) add('images/' + name, bytes, {binary:true,type:img.type || mimeFromFilename(name)});
  }
  for (const file of data.projectType==='plain' ? [] : deploymentSupportFiles(data)) {
    add(file.name, file.content, {binary:!!file.binary,type:file.type});
  }
  for (const [path, content] of Object.entries(source.added || {})) add(path,content,{added:true});
  return files;
}
function canRestoreFile(file) {
  return file.customized && !file.added && !file.global &&
    !(file.pageIndex!=null && _projectData.projectType==='plain');
}
function sourceState() {
  return _projectData.sourceFiles ??= {paths:{}, edits:{}, added:{}};
}
function writeSiteFile(file, content) {
  if (file.pageIndex != null) {
    _projectData.pages[file.pageIndex].codeHTML = content;
  } else if (file.global) {
    _projectData[file.global] = content;
  } else if (file.added) {
    sourceState().added[file.path] = content;
  } else {
    sourceState().edits[file.key] = content;
  }
  file.content = content;
  file.customized = true;
}
function renameSiteFile(file, path, files) {
  const source = sourceState();
  const old = file.path;
  for (const page of _projectData.pages) {
    if (page.linkedFiles) page.linkedFiles=page.linkedFiles.map(name=>name===old?path:name);
  }
  // Rewrite only local document / stylesheet references. Never rewrite prose or JS.
  for (const item of files.values()) {
    if (item.binary || (!item.customized && !item.global)) continue;
    const from = item === file ? path : item.path;
    const next = mapFileLinks(item.content, item.path, url => {
      const target = localFilePath(url,item.path);
      if (!target || (target !== old && from === item.path)) return url;
      return relativeFilePath(from, target === old ? path : target) + url.slice(url.split(/[?#]/)[0].length);
    });
    if (next !== item.content) writeSiteFile(item,next);
  }
  if (file.pageIndex != null) {
    const page = _projectData.pages[file.pageIndex];
    page.slug = path.slice(0,-5);
    // Keep internal links made with the visual builder intact.
    function updateLinks(object) {
      if (!object || typeof object !== 'object') return;
      for (const [key,value] of Object.entries(object)) {
        if (typeof value === 'string' && /(?:link|url|href|action)$/i.test(key) && localFilePath(value,'index.html') === old) {
          object[key] = path + value.slice(value.split(/[?#]/)[0].length);
        } else if (typeof value === 'object') updateLinks(value);
      }
    }
    _projectData.pages.forEach(p => updateLinks(p.blocks));
    updateLinks(_projectData.navbars);
  } else if (file.added) {
    delete source.added[old];
    source.added[path] = file.content;
  } else {
    source.paths[file.key] = path;
  }
}

// Keep original library bytes in the project backup if a public asset was removed or replaced.
function portableAssetPath(data, key, asset) {
  const path = sourcePath(data,key);
  return !path || data.sourceFiles?.edits?.[key] != null ? {dataURL:asset.dataURL} : {path};
}
function visualGlobalCSS(data) {
  const css = sourcePath(data,'css/pages.css') ? data.globalCSS || '' : '';
  return css.replace(/<\/style/gi,'<\\/style');
}
function canvasStyles(data) {
  const sheet=(path,fallback)=>sourcePath(data,path) ? data.sourceFiles?.edits?.[path] ?? fallback : '';
  return [
    sheet('css/tokens.css',[buildBrandCSS(data),buildStyleSystemCSS(data),buildSiteThemeCSS(data)].join('\n')),
    sheet('css/base.css',''),
    sheet('css/components.css',buildGeneratedComponentCSS())
  ].join('\n').replace(/<\/style/gi,'<\\/style');
}
function linkedCanvasStyles(data,page) {
  return (page.linkedFiles || []).filter(path=>path.endsWith('.css'))
    .map(path=>data.sourceFiles?.added?.[path] || '').join('\n').replace(/<\/style/gi,'<\\/style');
}
