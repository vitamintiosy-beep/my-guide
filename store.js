// Saves notes in this browser (localStorage). They leave the device only if the owner turns on sync (sync.js).
const KEY='axa-guide-notes-v1';
const readAll=()=>JSON.parse(localStorage.getItem(KEY)||'{}');
let storeEmit=null,onLocalWrite=null;
// Used by sync: replaces everything and refreshes the page.
const writeAll=all=>{localStorage.setItem(KEY,JSON.stringify(all));storeEmit?.()};
const localStore=()=>{
  try{localStorage.setItem(KEY+'-test','1');localStorage.removeItem(KEY+'-test');readAll()}catch{return null}
  let cb=null;
  const emit=()=>cb&&cb({metadata:{fromCache:false},docs:Object.entries(readAll()).map(([id,d])=>({id,data:()=>d}))});
  storeEmit=emit;
  const write=(id,d)=>{const all=readAll();all[id]=d;
    try{localStorage.setItem(KEY,JSON.stringify(all))}catch{throw{code:'quota_exceeded'}}emit();onLocalWrite?.()};
  addEventListener('storage',e=>{if(e.key===KEY)emit()});
  return{collection:()=>({
    onSnapshot:f=>{cb=f;emit()},
    doc:id=>({set:async d=>write(id,d),update:async d=>{const old=readAll()[id];if(!old)throw{code:'invalid_argument'};write(id,{...old,...d})},delete:async()=>{const all=readAll();delete all[id];localStorage.setItem(KEY,JSON.stringify(all));emit();onLocalWrite?.()}})})};
};
// Restoring never discards a note: if both exist and differ, both are kept.
const mergeBackup=(text,ids,cats)=>{
  const b=JSON.parse(text);if(!b||b.app!==KEY||typeof b.study!=='object'||!b.study)throw new Error('not a backup');
  const out={},now=readAll(),str=(x,n)=>typeof x==='string'?x.slice(0,n):'';
  for(const [id,n] of Object.entries(b.study)){
    const own=/^own-[a-z0-9]+$/.test(id);if(!n||typeof n!=='object'||!(own||ids.includes(id)))continue;
    const o=now[id]||{},c=o.note||'',a=str(n.note,20000),details=[...(o.details||[])];
    for(const d of Array.isArray(n.details)?n.details:[]){const h=str(d?.h,120),t=str(d?.t,5000);if(!h||!t||details.some(x=>x.h===h&&x.t===t))continue;
      const k=str(d.id,40);details.push({id:/^[a-z0-9]+$/.test(k)&&!details.some(x=>x.id===k)?k:Date.now().toString(36)+Math.random().toString(36).slice(2,8),h,t,...(str(d.src,200)?{src:str(d.src,200)}:{})})}
    out[id]={...o,note:!a||c.includes(a)?c:!c||a.includes(c)?a:c+'\n\n'+a,details,done:[...new Set([...(o.done||[]),...(Array.isArray(n.done)?n.done.filter(x=>typeof x==='string').map(x=>x.slice(0,500)).slice(0,50):[])])]};
    if(own&&!o.own)Object.assign(out[id],{own:true,n:str(n.n,120)||'Untitled',c:cats.includes(n.c)?n.c:cats[0],t:str(n.t,60),s:str(n.s,1000)})}
  return out};
