// Local and incoming snapshots use the same atomic write and revision history.
// Keep device-specific IDs out of URLs used to navigate the receiving editor.
async function saveWebsite(id,data,transfer) {
  const now=Date.now();
  const current=STATE.projects.find(p=>p.id===id);
  const next=current && !transfer ? projectVersions.savedMeta(current,data) :
    {id,name:data.name,created:current?.created || now,modified:now,transfer};
  const projects=current ? STATE.projects.map(p=>p.id===id ? next : p) : [...STATE.projects,next];
  await ProjectStorage.saveBatch(new Map([['projects',projects],['proj_'+id,data]]));
  STATE.projects=projects;
}

function transferDialog(title) {
  const dialog=document.createElement('dialog');
  dialog.className='modal-overlay transfer-dialog';
  const body=inspectorControl(dialog,'div',null,'modal');
  inspectorControl(body,'h2',title,'modal-title');
  const content=inspectorControl(body,'div',null,'transfer-content');
  const status=inspectorControl(body,'p',null,'transfer-status');
  status.setAttribute('role','status');
  const actions=inspectorControl(body,'div',null,'modal-actions');
  fileButton(actions,'Cancel',()=>dialog.close()).className='btn';
  return {dialog,content,status,actions};
}

function transferSummary(node,data) {
  const count=data.pages.length;
  const title=inspectorControl(node,'p');
  inspectorControl(title,'strong',data.name);
  title.append(' · '+count+(count===1 ? ' page' : ' pages'));
}

async function receiveWebsite(data,transfer,fromLink=false) {
  // Older archives have no reliable common identity. A matching title is never enough.
  const linked=projectVersions.valid(transfer);
  const match=linked && STATE.projects.find(p=>(p.transfer?.id || p.id)===transfer.id);
  async function commit(draft,meta,version) {
    const id=meta?.id || uid();
    await saveWebsite(id,draft,version);
    renderDashboard();
    openEditor(id,{preview:isMobile()});
    toast(meta ? 'Changes saved in this browser.' : 'Website added to this browser.','success');
  }
  // Explicit file uploads are already confirmed. An import from inside another
  // editor must never write through an open draft.
  if (!fromLink && (!match || STATE.currentProjectId)) {
    return commit(data,null,linked && !match ? transfer : undefined);
  }

  const {dialog,content,status,actions}=transferDialog(match ? 'Compare versions' : 'Add this website?');
  transferSummary(content,data);
  if (fromLink) inspectorControl(content,'p','Only open a project from someone you trust. It can include code and external resources.');
  const apply=async (draft,meta,version)=>{
    if (dialog.hasAttribute('aria-busy')) return;
    dialog.setAttribute('aria-busy','true');
    try {
      await commit(draft,meta,version);
      dialog.close();
    } catch (error) {
      dialog.removeAttribute('aria-busy');
      status.textContent=error.name==='AbortError' ? 'Another tab changed your projects. Reload and compare again.' :
        'Could not save this project. Check browser storage and try again.';
    }
  };
  if (!match) {
    inspectorControl(content,'p','This adds an editable copy to this browser. Send it back when you finish editing.');
    fileButton(actions,'Add website',()=>apply(data,null,transfer)).className='btn btn-primary';
    openTemporaryDialog(dialog);
    return;
  }

  const {changes,merge}=projectVersions.compare(match,getProjectData(match.id),data,transfer);
  fileButton(actions,'Save as copy',()=>apply({...data,name:data.name+' (copy)'})).className='btn';
  if (!changes.length) {
    inspectorControl(content,'p','The files match. You already have this version.');
    fileButton(actions,'Open local site',()=>{dialog.close();openEditor(match.id);}).className='btn';
    openTemporaryDialog(dialog);
    return;
  }
  inspectorControl(content,'p','Compare with “'+match.name+'” on this device. Each choice keeps a whole file.');
  const options=inspectorControl(content,'div',null,'transfer-options');
  const newer=fileButton(options,'Select newer files',()=>{
    for (const row of changes) if (row.suggest) row.select.value='incoming';
    summarize();
  });
  newer.className='btn';
  newer.disabled=!changes.some(row=>row.suggest);
  fileButton(options,'Keep all local',()=>{
    for (const row of changes) row.select.value='local';
    summarize();
  }).className='btn';
  inspectorControl(content,'p','If both copies changed or the history is unclear, choose a version. Deletions are never selected for you.');
  const list=inspectorControl(content,'ul',null,'transfer-files');
  const date=time=>time ? new Date(time).toLocaleString() : 'Absent';
  for (const row of changes) {
    const item=inspectorControl(list,'li');
    const description=inspectorControl(item,'div');
    const label=inspectorControl(description,'label');
    inspectorControl(label,'strong',row.name);
    inspectorControl(label,row.conflict ? 'mark' : 'span',row.status);
    if (row.localTime && row.remoteTime && !row.key.startsWith('image:')) {
      const details=inspectorControl(description,'details');
      inspectorControl(details,'summary','See first change');
      details.ontoggle=()=>{
        if (!details.open || details.childElementCount>1) return;
        row.excerpt().forEach((text,i)=>{
          inspectorControl(details,'b',i ? 'Incoming' : 'Here');
          inspectorControl(details,'pre',text || '(empty)');
        });
      };
    }
    const times=inspectorControl(item,'small','Here · '+date(row.localTime));
    times.append(document.createElement('br'),'Incoming · '+date(row.remoteTime));
    const select=inspectorControl(item,'select');
    label.htmlFor=select.id='version-'+uid();
    select.setAttribute('aria-describedby',times.id='times-'+uid());
    if (row.conflict) select.add(new Option('Choose version',''));
    select.add(new Option(row.localTime ? 'Keep local' : 'Leave out','local'));
    if (!row.localOnly) select.add(new Option(row.remove ? 'Delete here' : 'Use incoming','incoming'));
    select.disabled=row.localOnly;
    select.onchange=summarize;
    row.select=select;
  }
  const selected=()=>changes.filter(row=>row.select.value==='incoming').map(row=>row.key);
  const update=fileButton(actions,'Apply changes',()=>{
    try {
      const merged=merge(selected());
      apply(merged.data,match,merged.transfer);
    } catch (error) { status.textContent=error.message; }
  });
  update.className='btn btn-primary';
  function summarize() {
    const pending=changes.filter(row=>!row.select.value).length;
    const count=selected().length;
    update.disabled=!count || pending>0;
    status.textContent=count+' of '+changes.length+' changes selected.'+(pending ? ' Choose '+pending+' remaining.' :
      count && ProjectStorage.db ? ' You can restore the previous version in Saved revisions.' : '');
  }
  summarize();
  openTemporaryDialog(dialog);
}

// Short transfers are self-contained. The builder receives compressed JSON in
// the URL fragment. There is no project upload or server-side lookup.
const transferLimit=256*1024;
async function websiteLink(data,transfer) {
  if (!/^https?:$/.test(location.protocol) || !window.CompressionStream) return;
  if (data.images.some(asset=>asset.dataURL?.length>transferLimit)) return;
  const input=new Blob([JSON.stringify({data,transfer})]);
  if (input.size>transferLimit) return;
  const stream=input.stream().pipeThrough(new CompressionStream('gzip'));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.length>6000) return;
  const encoded=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return location.origin+location.pathname+'#fw1='+encoded;
}
async function receiveWebsiteLink() {
  const packed=location.hash.slice('#fw1='.length);
  history.replaceState(history.state,'',location.pathname+location.search);
  if (STATE.currentProjectId || document.querySelector('dialog[open]')) {
    toast('Open the transfer link in a new tab to keep your current work open.','info');
    return;
  }
  try {
    if (packed.length>8000 || !/^[A-Za-z0-9_-]+$/.test(packed)) throw new Error();
    const bytes=Uint8Array.from(atob(packed.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
    const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const chunks=[];
    let size=0;
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      size+=value.length;
      if (size>transferLimit) { await reader.cancel(); throw new Error(); }
      chunks.push(value);
    }
    const {data,transfer}=JSON.parse(await new Blob(chunks).text());
    if (!projectVersions.valid(transfer) || typeof data?.name!=='string' || data.componentKind ||
        !Array.isArray(data.pages) || !data.pages.length || data.pages.some(page=>typeof page.id!=='string' ||
        !Array.isArray(page.blocks) || !safeSitePath(pageFile(page,0)))) throw new Error();
    await receiveWebsite(normalizeProjectData(data),transfer,true);
  } catch {
    toast('Could not read the transfer link. Ask for the editable ZIP instead.','error');
  }
}

async function openSiteTransfer(id=STATE.currentProjectId) {
  if (id===STATE.currentProjectId && !await saveProject(true)) return;
  const meta=STATE.projects.find(p=>p.id===id);
  if (!meta) return;
  const data=getProjectData(id);
  const {dialog,content,status,actions}=transferDialog('Send to device');
  const layout=inspectorControl(content,'div',null,'send-layout');
  const info=inspectorControl(layout,'div');
  transferSummary(info,data);
  inspectorControl(info,'p','Share the editable ZIP with AirDrop, a shared folder or a message. On the other device, open fun(web), choose Upload and select the ZIP.');
  inspectorControl(info,'p','Edit on either device and send it back the same way. You’ll review changes before replacing files.');
  const methods=inspectorControl(info,'div',null,'transfer-options');
  fileButton(methods,'Download ZIP',()=>downloadProjectZip(id,data)).className='btn';
  const scan=inspectorControl(layout,'div',null,'transfer-scan');
  actions.firstElementChild.textContent='Close';
  openTemporaryDialog(dialog);

  // Prepare the file before the tap so the share sheet retains user activation.
  if (navigator.share && navigator.canShare?.({files:[new File(['zip'],'site.zip',{type:'application/zip'})]})) {
    const share=fileButton(methods,'Preparing ZIP…',async ()=>{
      try { await navigator.share({files:[file]}); }
      catch (error) {
        if (error.name!=='AbortError') status.textContent='Sharing was unavailable. Download the ZIP and send it as a file.';
      }
    });
    share.className='btn';
    share.disabled=true;
    let file;
    try {
      const {zip,name}=createProjectArchive(id,data);
      const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE'});
      file=new File([blob],name+'_'+exportTimestampForFilename()+'.zip',{type:'application/zip'});
      share.textContent='Share ZIP';
      share.disabled=!navigator.canShare({files:[file]});
      if (share.disabled) share.remove();
    } catch { share.remove(); }
  }
  if (!dialog.open || location.protocol==='file:') return;
  const url=await websiteLink(data,projectVersions.snapshot(meta,data)).catch(()=>null);
  if (!url) {
    inspectorControl(scan,'p','Use the ZIP for this site. QR links work for small projects.');
    return;
  }
  const copy=fileButton(methods,'Copy link',async ()=>{
    try {
      await navigator.clipboard.writeText(url);
      status.textContent='Transfer link copied.';
    } catch {
      const input=inspectorControl(info,'input');
      input.setAttribute('aria-label','Transfer link');
      input.readOnly=true;
      input.value=url;
      input.select();
    }
  });
  copy.className='btn';
  inspectorControl(info,'p','Anyone with the link can copy your project. Only share it privately.');
  if (url.length>2300 || typeof qrcode!=='function') {
    inspectorControl(scan,'p','This site is too large for a single QR. Copy the link or send the ZIP.');
    return;
  }
  const code=qrcode(0,'M');
  code.addData(url,'Byte');
  code.make();
  const image=inspectorControl(scan,'div');
  image.innerHTML=code.createSvgTag(4,16);
  const svg=image.firstElementChild;
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label','QR code for this editable project. Copy link gives the same address.');
  inspectorControl(scan,'p','Scan with your phone’s camera to add this website.');
  if (['localhost','127.0.0.1','[::1]'].includes(location.hostname)) {
    inspectorControl(scan,'small','Local preview link. Open the builder at an address both devices can reach to scan across devices.');
  }
}
