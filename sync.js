// Optional sync between the owner's devices through the owner's own PRIVATE GitHub repository.
// The access key stays in this browser and is sent only to api.github.com.
//   sync.json        notes, details and the list of files
//   files/<id>       the file itself     files/<id>.json   the text read from it
const SYNC_KEY='axa-guide-sync-v1',SYNC_BASE='axa-guide-sync-base-v1',SYNC_DEL='axa-guide-sync-deleted-v1';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const cut=(x,n)=>typeof x==='string'?x.slice(0,n):'';
// One fixed shape, so two copies can be compared. It also drops anything unexpected.
const normDoc=d=>{if(!d||typeof d!=='object')return null;
  const o={note:cut(d.note,60000),details:(Array.isArray(d.details)?d.details:[]).filter(x=>x&&/^[a-z0-9]+$/.test(x.id)&&typeof x.h==='string'&&typeof x.t==='string').map(x=>({id:x.id,h:cut(x.h,120),t:cut(x.t,5000),...(x.src?{src:cut(x.src,200)}:{})})),done:(Array.isArray(d.done)?d.done:[]).filter(x=>typeof x==='string').map(x=>x.slice(0,500))};
  return d.own?{...o,own:true,n:cut(d.n,120),c:cut(d.c,20),t:cut(d.t,60),s:cut(d.s,1000)}:o};
const emptyDoc=d=>!d||(!d.note&&!d.details.length&&!d.done.length&&!d.own);
// Three-way merge: "base" is what both sides last agreed on. If both changed the same text, both versions are kept.
const mergeDoc=(base,mine,theirs)=>{
  if(same(mine,theirs)||same(theirs,base))return mine;if(same(mine,base))return theirs;
  if(!mine)return theirs;if(!theirs)return mine;
  const b=base||{note:'',details:[],done:[]},pick=k=>same(mine[k],b[k])?theirs[k]:mine[k];
  const note=mine.note===theirs.note||theirs.note===b.note?mine.note:mine.note===b.note?theirs.note:mine.note.includes(theirs.note)?mine.note:theirs.note.includes(mine.note)?theirs.note:theirs.note+'\n\n'+mine.note;
  const M=new Map(mine.details.map(x=>[x.id,x])),B=new Map(b.details.map(x=>[x.id,x])),details=[];
  for(const t of theirs.details){const m=M.get(t.id),o=B.get(t.id);M.delete(t.id);
    if(!m){if(!o||!same(o,t))details.push(t)}
    else if(same(m,t)||same(t,o))details.push(m);else if(same(m,o))details.push(t);else details.push(t,{...m,id:newId()})}
  for(const m of M.values()){const o=B.get(m.id);if((!o||!same(o,m))&&!details.some(x=>x.h===m.h&&x.t===m.t))details.push(m)}
  const done=[...new Set([...mine.done,...theirs.done])].filter(x=>!(b.done.includes(x)&&(!mine.done.includes(x)||!theirs.done.includes(x))));
  return{note,details,done,...(mine.own||theirs.own?{own:true,n:pick('n'),c:pick('c'),t:pick('t'),s:pick('s')}:{})}};
const mergeDocs=(base,mine,theirs)=>{const out={};for(const id of new Set([...Object.keys(mine),...Object.keys(theirs)])){const d=mergeDoc(base[id]||null,mine[id]||null,theirs[id]||null);if(d)out[id]=d}return out};
const stateOf=f=>({kp:f.kp||[],skip:f.skip||[],hide:!!f.hide,kept:!!f.kept});

const gitHub=(repo,key)=>{
  const call=async(path,o={})=>{let r;try{r=await fetch('https://api.github.com/repos/'+repo+path,{...o,cache:'no-store',headers:{Authorization:'Bearer '+key,Accept:o.raw?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}})}catch{throw{code:'offline'}}
    if(!r.ok)throw{code:r.status===401?'key':r.status===404?'missing':r.status===409||r.status===422?'conflict':r.status===403||r.status===429?'denied':'server',status:r.status};return r};
  const b64=blob=>new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result.slice(f.result.indexOf(',')+1));f.onerror=()=>no(f.error);f.readAsDataURL(blob)});
  return{info:async()=>(await call('')).json(),
    json:async path=>{try{const j=await(await call('/contents/'+path)).json();
      const text=j.content?new TextDecoder().decode(Uint8Array.from(atob(j.content.replace(/\s/g,'')),c=>c.charCodeAt(0))):await(await call('/contents/'+path,{raw:true})).text();return{sha:j.sha,data:JSON.parse(text)}}catch(e){if(e.code==='missing')return{sha:null,data:null};throw e}},
    sha:async path=>(await(await call('/contents/'+path)).json()).sha,
    blob:async path=>(await call('/contents/'+path,{raw:true})).blob(),
    put:async(path,blob,sha)=>(await(await call('/contents/'+path,{method:'PUT',body:JSON.stringify({message:'Sync',content:await b64(blob),...(sha?{sha}:{})})})).json()).content.sha,
    del:async(path,sha)=>{await call('/contents/'+path,{method:'DELETE',body:JSON.stringify({message:'Sync',sha})})}}};

// h: hooks supplied by the page.
const makeSync=h=>{
  const cfg=()=>{try{return JSON.parse(localStorage.getItem(SYNC_KEY))}catch{return null}};
  const base=()=>{try{return JSON.parse(localStorage.getItem(SYNC_BASE))||{docs:{},files:{}}}catch{return{docs:{},files:{}}}};
  const local=()=>Object.fromEntries(Object.entries(readAll()).map(([k,v])=>[k,normDoc(v)]).filter(([,v])=>!emptyDoc(v)));
  const jb=x=>new Blob([JSON.stringify(x)],{type:'application/json'});
  // Only files the owner deleted by hand are deleted elsewhere. A file that is merely missing is downloaded again.
  const deleted=()=>{try{return JSON.parse(localStorage.getItem(SYNC_DEL))||[]}catch{return[]}};
  let running=false,again=false,timer=0,last=null,state='';
  const status=(s,t)=>{state=s;h.status(s,t)};
  const settle=async()=>{for(let i=0;i<60&&h.pending();i++){h.flush();await new Promise(r=>setTimeout(r,100))}if(h.pending())throw{code:'busy'}};
  const okFile=(id,f)=>/^[a-z0-9]+$/.test(id)&&f&&typeof f.name==='string'&&typeof f.p==='string'&&Object.hasOwn(KINDS,extOf(f.name));
  const cycle=async()=>{
    const c=cfg(),gh=gitHub(c.repo,c.key),failed=[];await settle();
    const L=local(),r=await gh.json('sync.json'),raw=r.data||{},B=r.data?base():{docs:{},files:{}},dels=deleted();
    const RD=Object.fromEntries(Object.entries(raw.docs||{}).filter(([k])=>h.known(k)).map(([k,v])=>[k,normDoc(v)]).filter(([,v])=>!emptyDoc(v)));
    const RF=Object.fromEntries(Object.entries(raw.files||{}).filter(([k,f])=>okFile(k,f)));
    const M=mergeDocs(B.docs,L,RD),MF={...RF};let all=await h.files();
    // The same file dropped on two devices before they were connected: keep one copy.
    for(const f of [...all])if(!B.files[f.id]&&!RF[f.id]&&Object.values(RF).some(x=>x.p===f.p&&x.name===f.name&&x.size===f.blob.size)){await h.delFile(f.id);all=all.filter(x=>x!==f)}
    const have=new Map(all.map(f=>[f.id,f])),gone=[];
    for(const f of all){const b=B.files[f.id];
      if(RF[f.id]){const s=stateOf(f);if(b&&!same(s,stateOf(b)))MF[f.id]={...RF[f.id],...s}}
      else if(!b&&f.v===2){status('work',`Uploading ${f.name}…`);
        try{const put=async(p,x)=>{try{return await gh.put(p,x)}catch(e){if(e.code!=='conflict')throw e;return gh.put(p,x,await gh.sha(p))}};
          const s1=await put('files/'+f.id,f.blob),s2=await put('files/'+f.id+'.json',jb({text:f.text,sg:f.sg}));
          MF[f.id]={p:f.p,name:f.name,at:f.at,size:f.blob.size,...stateOf(f),s1,s2}}
        catch(e){if(['key','offline','denied'].includes(e.code))throw e;failed.push(f.name)}}}
    for(const id in RF)if(dels.includes(id)&&!have.has(id)){gone.push(RF[id],id);delete MF[id]}
    const next={app:'axa-guide',docs:M,files:MF};
    if(!same(M,RD)||!same(MF,RF))await gh.put('sync.json',jb(next),r.sha);
    for(let i=0;i<gone.length;i+=2){const[f,id]=[gone[i],gone[i+1]];await gh.del('files/'+id,f.s1).catch(()=>{});await gh.del('files/'+id+'.json',f.s2).catch(()=>{})}
    // Bring this device up to date. Anything typed meanwhile is merged in, not lost.
    await settle();const now=local(),R=mergeDocs(L,now,M);let changed=!same(R,now);if(changed){const keep=readAll();for(const k in keep)if(!R[k])delete keep[k];writeAll({...keep,...R})}
    const got={};
    for(const id in MF){const f=MF[id],mineF=have.get(id);
      if(!mineF){status('work',`Downloading ${f.name}…`);try{const blob=await gh.blob('files/'+id),t=(await gh.json('files/'+id+'.json')).data||{};
          changed=true;await h.putFile({id,p:f.p,name:f.name.slice(0,200),at:+f.at||0,blob:new Blob([blob],{type:KINDS[extOf(f.name)]}),text:cut(t.text,MAX_TEXT),note:t.text?'':'No text was found in this file.',sg:(Array.isArray(t.sg)?t.sg:[]).filter(g=>g&&typeof g.h==='string'&&typeof g.t==='string').map(g=>({h:g.h,t:g.t})),v:2,...stateOf(f)})}
        catch(e){if(['key','offline','denied'].includes(e.code))throw e;failed.push(f.name);continue}}
      else if(!same(stateOf(mineF),stateOf(f))&&B.files[id]&&same(stateOf(mineF),stateOf(B.files[id]))){changed=true;await h.putFile({...mineF,...stateOf(f)})}
      got[id]=f}
    for(const f of all)if(B.files[f.id]&&!RF[f.id]){changed=true;await h.delFile(f.id)}
    localStorage.setItem(SYNC_BASE,JSON.stringify({docs:M,files:got}));localStorage.setItem(SYNC_DEL,JSON.stringify(deleted().filter(x=>!dels.includes(x))));if(changed)h.applied();
    if(!same(R,M))again=true;
    last=new Date();const wait=all.filter(f=>!MF[f.id]&&f.v!==2&&!B.files[f.id]).length;
    status(failed.length?'warn':'ok',failed.length?`Synced, except: ${failed.join(', ')}. It will try again.`:`Synced at ${last.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}.${wait?` ${wait} ${wait===1?'file is':'files are'} still being read.`:''}`)};
  const run=async()=>{
    if(!cfg())return;if(running){again=true;return}running=true;again=false;clearTimeout(timer);let tries=0;
    for(;;){try{await cycle();break}catch(e){
      if(e?.code==='conflict'&&tries++<4){await new Promise(r=>setTimeout(r,300+Math.random()*700*tries));continue}
      if(e?.code==='busy')again=true;
      else status('bad',{key:'Not synced: the access key no longer works. Open Sync and paste a new one.',offline:'Not synced yet. It will sync when you are online.',denied:'Not synced: GitHub refused access. Check the key’s permissions in Sync.',missing:'Not synced: the repository was not found. Open Sync to check it.'}[e?.code]||'Not synced yet. It will try again.');break}}
    running=false;if(again)soon(1500)};
  const soon=(ms=4000)=>{if(!cfg())return;clearTimeout(timer);timer=setTimeout(run,ms)};
  const connect=async(repo,key)=>{
    if(!/^[\w.-]+\/[\w.-]+$/.test(repo))throw'Type the repository as name/my-guide-data.';
    let i;try{i=await gitHub(repo,key).info()}catch(e){throw{key:'That access key does not work. Copy it again, or make a new one.',missing:'The repository was not found with this key. Check its name, and that the key was given access to it.',offline:'You are offline. Try again when connected.'}[e.code]||'GitHub refused that key. Check its permissions.'}
    if(i.private!==true)throw'That repository is public, so your notes would be visible to everyone. Make it private first.';
    if(i.permissions&&!i.permissions.push)throw'This key can only read. Give it Contents: Read and write.';
    const old=cfg();if(old?.repo!==repo)localStorage.removeItem(SYNC_BASE);
    localStorage.setItem(SYNC_KEY,JSON.stringify({repo,key}));await run();if(state==='bad')throw'Connected, but the first sync did not finish. Check that the key has Contents: Read and write.'};
  const off=()=>{localStorage.removeItem(SYNC_KEY);localStorage.removeItem(SYNC_BASE);localStorage.removeItem(SYNC_DEL);clearTimeout(timer);state=''};
  const forget=id=>{if(cfg())localStorage.setItem(SYNC_DEL,JSON.stringify([...deleted(),id]))};
  addEventListener('online',()=>soon(500));document.addEventListener('visibilitychange',()=>{if(!document.hidden)soon(300)});
  setInterval(()=>{if(!document.hidden&&!running)run()},60000);
  return{run,soon,connect,off,cfg,forget}};
