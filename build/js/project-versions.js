// Compare editable sources, never the generated HTML/CSS in a published site.
// Keep a visual page and its block tree together. Track a page by ID through renames.
const projectVersions=(()=>{
  const globals={'css/pages.css':'globalCSS','js/main.js':'globalJS'};
  // ZIPs also carry storage paths and byte counts. These are not design edits.
  const image=asset=>asset && [asset.id,asset.name,asset.type,asset.rel,asset.sizes,asset.content,asset.dataURL];
  function comparable(key,value) {
    if (key.startsWith('image:')) return image(value);
    if (key==='settings') return {...value,favicons:value.favicons.map(image)};
    return value;
  }
  const equal=(key,a,b)=>JSON.stringify(comparable(key,a))===JSON.stringify(comparable(key,b));
  function parts(data) {
    const {pages,images,sourceFiles={},globalCSS,globalJS,...settings}=data;
    const {edits={},paths={},added={},...folders}=sourceFiles;
    const map=new Map();
    for (const page of pages) map.set('page:'+page.id,page);
    for (const path of new Set([...Object.keys(globals),...Object.keys(paths),...Object.keys(edits)])) {
      map.set('source:'+path,{path:paths[path],edit:edits[path],content:data[globals[path]]});
    }
    for (const [path,content] of Object.entries(added)) map.set('file:'+path,content);
    for (const image of images) map.set('image:'+image.id,image);
    if (Object.keys(folders).length) map.set('folders',folders);
    map.set('settings',settings);
    return map;
  }
  function assemble(map) {
    const data={...map.get('settings'),pages:[],images:[]};
    const paths={},edits={},added={};
    for (const [key,value] of map) {
      const path=key.slice(key.indexOf(':')+1);
      if (key.startsWith('page:')) data.pages.push(value);
      if (key.startsWith('image:')) data.images.push(value);
      if (key.startsWith('file:')) added[path]=value;
      if (key.startsWith('source:')) {
        if (value.path!==undefined) paths[path]=value.path;
        if (value.edit!==undefined) edits[path]=value.edit;
        if (Object.hasOwn(globals,path)) data[globals[path]]=value.content;
      }
    }
    if (map.has('folders') || [paths,edits,added].some(obj=>Object.keys(obj).length)) {
      data.sourceFiles={...map.get('folders'),paths,edits,added};
    }
    return data;
  }
  function label(key,value) {
    if (key==='settings') return 'Site settings, navigation and styles';
    if (key==='folders') return 'Folders';
    if (key.startsWith('page:')) return pageFile(value,0);
    if (key.startsWith('image:')) return value.name;
    return value.path || key.slice(key.indexOf(':')+1);
  }

  // A stamp holds the save time, a unique revision, then recent parents.
  // Missing history (or two edits from the same parent) always needs a decision.
  const base=meta=>meta.transfer || {id:meta.id,created:meta.modified,versions:{}};
  const stamp=(state,key)=>state.versions[key] || [state.created,state.id];
  function next(...parents) {
    const history=[...parents.map(p=>p[1]),...parents.flatMap(p=>p.slice(2))];
    return [Date.now(),uid(),...[...new Set(history)].slice(0,16)];
  }
  function snapshot(meta,data) {
    const state=structuredClone(base(meta));
    // Dashboard and portable backups already use the last committed snapshot.
    if (STATE.currentProjectId!==meta.id) return state;
    return trackChanges(meta,data,state);
  }
  function trackChanges(meta,data,state=structuredClone(base(meta))) {
    const old=parts(getProjectData(meta.id));
    const updated=parts(data);
    for (const key of new Set([...old.keys(),...updated.keys()])) {
      if (!equal(key,old.get(key),updated.get(key))) state.versions[key]=next(stamp(state,key));
    }
    return state;
  }
  function savedMeta(meta,data) {
    return {...meta,name:data.name,modified:Date.now(),transfer:trackChanges(meta,data)};
  }
  function valid(state) {
    const token=id=>typeof id==='string' && /^[a-z0-9-]{1,80}$/i.test(id);
    const date=n=>Number.isSafeInteger(n) && n>0 && n<8640000000000000;
    return token(state?.id) && date(state.created) && state.versions && typeof state.versions==='object' &&
      !Array.isArray(state.versions) && Object.entries(state.versions).every(([key,s])=>
        /^(page:|image:|source:|file:|settings$|folders$)/.test(key) && Array.isArray(s) &&
        s.length>=2 && s.length<=18 && date(s[0]) && s.slice(1).every(token));
  }
  function compare(meta,local,incoming,remote) {
    const here=base(meta);
    const original=parts(local), other=parts(incoming);
    const changes=[];
    for (const key of new Set([...other.keys(),...original.keys()])) {
      const a=original.get(key), b=other.get(key);
      if (equal(key,a,b)) continue;
      const left=stamp(here,key), right=stamp(remote,key);
      const removed=(b===undefined && !!remote.versions[key]) || (key.startsWith('source:') && b?.path===null);
      const missing=a===undefined && !here.versions[key];
      const localOnly=b===undefined && !removed;
      const newer=missing || right.slice(2).includes(left[1]);
      const older=localOnly || left.slice(2).includes(right[1]);
      const conflict=!newer && !older;
      const from=a!==undefined && label(key,a), to=b!==undefined && label(key,b);
      const name=from && to && from!==to ? from+' → '+to : to || from;
      const status=conflict ? 'Check both versions' : removed ? 'Deleted on other device' : localOnly ? 'Only on this device' :
        missing ? 'New file' : newer ? 'Incoming is newer' : 'Local changes';
      changes.push({key,name,status,conflict,localOnly,remove:removed,suggest:newer && !removed,
        excerpt:()=>excerpt(key,a,b),
        localTime:a!==undefined && left[0],remoteTime:b!==undefined && right[0]});
    }
    function merge(selected) {
      const result=new Map(original);
      const transfer=structuredClone(here);
      for (const key of selected) {
        if (other.has(key)) result.set(key,other.get(key));
        else result.delete(key);
        const left=stamp(here,key),right=stamp(remote,key);
        transfer.versions[key]=right.slice(2).includes(left[1]) || (!original.has(key) && !here.versions[key])
          ? right : next(left,right);
      }
      const data=assemble(result);
      if (!data.pages.length) throw new Error('Keep at least one page.');
      // Two independently added pages can share a filename. Never silently mask one.
      const files=publicSiteFiles({...data,sourceFiles:{...data.sourceFiles,added:{}}});
      const paths=new Set(data.pages.map((page,i)=>pageFile(page,i).toLowerCase()));
      const collision='Two files use the same path. Save a separate copy and rename one first.';
      if (paths.size!==data.pages.length || [...files.values()].filter(f=>f.pageIndex!=null).length!==data.pages.length) throw new Error(collision);
      for (const path of Object.keys(data.sourceFiles?.added || {})) {
        if (!safeSitePath(path) || filePathTaken(files,path)) throw new Error(collision);
        files.set(path,{});
      }
      return {data,transfer};
    }
    return {changes,merge};
  }
  // Show the first difference as plain text. Never run the incoming document.
  function excerpt(key,a,b) {
    function describe(value) {
      if (value===undefined) return '(absent)';
      if (typeof value==='string') return value;
      return value.codeHTML ?? value.edit ?? value.content ?? JSON.stringify(comparable(key,value),null,2);
    }
    const left=describe(a),right=describe(b);
    let first=0;
    while (first<left.length && left[first]===right[first]) first++;
    const start=Math.max(0,first-65);
    return [left,right].map(text=>(start ? '…' : '')+text.slice(start,first+160)+(text.length>first+160 ? '…' : ''));
  }
  return {savedMeta,snapshot,valid,compare};
})();
