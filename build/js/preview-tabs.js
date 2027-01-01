// The tabs are a view of the project's pages. Switching pages reuses the
// existing canvas and editor so there is only one copy of each unsaved file.
const previewTabs=(()=>{
  const row=document.getElementById('preview-pages');
  const tabs=document.getElementById('preview-tabs');
  const menu=document.getElementById('preview-page');
  const canvas=document.getElementById('preview-canvas');
  const single=document.getElementById('preview-title');
  const label=workspace.querySelector('.editor-toolbar .preview-label');
  const heads=new WeakMap();

  // Parse authored HTML without loading resources or executing its scripts.
  function metadata(page) {
    if (page.codeHTML==null) {
      const icons=_projectData.favicons || [];
      const icon=icons.find(a=>a.name==='favicon-32x32.png') || icons.find(a=>a.rel==='icon');
      return {title:pageTitle(_projectData,page),
        href:icon?.dataURL || resolveImageAsset(_projectData.meta?.favicon)};
    }
    const previous=heads.get(page);
    if (previous?.html===page.codeHTML) return previous;
    const html=EditorKit.parse(page.codeHTML).childNodes.find(n=>n.tagName==='html');
    const nodes=html?.childNodes.find(n=>n.tagName==='head')?.childNodes || [];
    const title=nodes.find(n=>n.tagName==='title')?.childNodes[0]?.value;
    const attr=(node,key)=>node?.attrs.find(a=>a.name===key)?.value;
    const icons=nodes.filter(n=>n.tagName==='link' && /(?:^|\s)icon(?:\s|$)/i.test(attr(n,'rel')));
    const icon=icons.find(n=>/^(16x16|32x32|any)$/i.test(attr(n,'sizes'))) || icons[0];
    const head={html:page.codeHTML,title,href:attr(icon,'href')};
    heads.set(page,head);
    return head;
  }
  function caption(node,{title,path,src},duplicate=false) {
    const full=title===path ? path : title+' — '+path;
    node.title=full;
    if (!node.firstChild) {
      const icon=new Image(16,16);
      icon.alt='';
      icon.hidden=true;
      icon.onerror=()=>{icon.hidden=true;};
      node.append(icon,document.createElement('span'));
    }
    const [icon,text]=node.children;
    const value=duplicate && title!==path ? path+' — '+title : title;
    if (text.textContent!==value) text.textContent=value;
    if (icon.getAttribute('src')!==src) {
      icon.hidden=!src;
      if (src) icon.src=src;
      else icon.removeAttribute('src');
    }
  }
  function fit() {
    if (!row.clientWidth) return;
    // Measure against the whole row, including the space the menu would occupy.
    menu.hidden=tabs.scrollWidth<=row.clientWidth;
    const active=tabs.children[STATE.currentPageIndex];
    if (!active) return;
    const left=active.offsetLeft-4;
    const right=active.offsetLeft+active.offsetWidth+4;
    if (left<tabs.scrollLeft) tabs.scrollLeft=left;
    else if (right>tabs.scrollLeft+tabs.clientWidth) tabs.scrollLeft=right-tabs.clientWidth;
  }
  new ResizeObserver(fit).observe(row);

  function render(files) {
    if (isComponentEditor()) {
      single.hidden=row.hidden=true;
      label.hidden=false;
      return;
    }
    const pages=_projectData.pages.map((page,index)=>{
      const path=pageFile(page,index);
      const head=metadata(page);
      const title=head.title?.replace(/\s+/g,' ').trim() || path;
      // Like the preview sandbox, only show embedded images and project assets.
      const href=head.href?.trim() || '';
      const local=localFilePath(href,page.codeHTML==null ? 'index.html' : path);
      let src=href;
      if (local) {
        files ??= publicSiteFiles(_projectData);
        const file=files.get(local);
        src=file && /^image\//i.test(file.type) ? fileDataURL(file) : '';
      }
      return {path,title,src:/^data:image\/[-+.\w]+[;,]/i.test(src) ? src : null};
    });
    const multiple=pages.length>1;
    label.hidden=!multiple;
    single.hidden=multiple;
    row.hidden=!multiple;
    if (!multiple) {
      caption(single,pages[0]);
      tabs.replaceChildren();
      menu.replaceChildren();
      canvas.removeAttribute('role');
      canvas.removeAttribute('aria-labelledby');
      canvas.removeAttribute('tabindex');
      return;
    }
    single.replaceChildren();
    single.removeAttribute('title');
    const titles=new Set(), repeated=new Set();
    for (const {title} of pages) {
      if (titles.has(title)) repeated.add(title);
      titles.add(title);
    }
    if (!menu.length) {
      menu.add(new Option('Pages',''));
      menu.options[0].disabled=true;
    }
    while (tabs.childElementCount>pages.length) tabs.lastChild.remove();
    pages.forEach((page,i)=>{
      let tab=tabs.children[i];
      if (!tab) {
        tab=document.createElement('button');
        tab.id='preview-tab-'+i;
        tab.type='button';
        tab.className='preview-title';
        tab.setAttribute('role','tab');
        tab.setAttribute('aria-controls',canvas.id);
        tab.onclick=()=>activate(i);
        tabs.append(tab);
      }
      caption(tab,page,repeated.has(page.title));
      const selected=i===STATE.currentPageIndex;
      tab.setAttribute('aria-selected',String(selected));
      tab.tabIndex=selected ? 0 : -1;
      if (selected) canvas.setAttribute('aria-labelledby',tab.id);
      if (menu.options[i+1]?.text!==tab.title || menu.options[i+1].value!==page.path)
        menu.options[i+1]=new Option(tab.title,page.path);
    });
    menu.length=pages.length+1;
    canvas.setAttribute('role','tabpanel');
    canvas.tabIndex=0;
    fit();
  }
  function activate(index) {
    if (index!==STATE.currentPageIndex) navigatePreview(pageFile(_projectData.pages[index],index));
    tabs.children[index].focus({preventScroll:true});
  }
  menu.onchange=()=>{
    const index=menu.selectedIndex-1;
    menu.selectedIndex=0;
    if (index>=0) activate(index);
  };
  tabs.onkeydown=event=>{
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const count=tabs.childElementCount;
    const index=STATE.currentPageIndex;
    const target={ArrowLeft:(index+count-1)%count,ArrowRight:(index+1)%count,Home:0,End:count-1}[event.key];
    if (!Number.isInteger(target)) return;
    event.preventDefault();
    activate(target);
  };
  return {render};
})();
