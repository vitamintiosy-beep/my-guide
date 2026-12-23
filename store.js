// Saves notes and progress in this browser only (localStorage). Nothing is sent anywhere.
const KEY='reviewer-study-v1';
const readAll=()=>JSON.parse(localStorage.getItem(KEY)||'{}');
const localStore=()=>{
  try{localStorage.setItem(KEY+'-test','1');localStorage.removeItem(KEY+'-test');readAll()}catch{return null}
  let cb=null;
  const emit=()=>cb&&cb({metadata:{fromCache:false},docs:Object.entries(readAll()).map(([id,d])=>({id,data:()=>d}))});
  const write=(id,d)=>{const all=readAll();all[id]=d;
    try{localStorage.setItem(KEY,JSON.stringify(all))}catch{throw{code:'quota_exceeded'}}emit()};
  addEventListener('storage',e=>{if(e.key===KEY)emit()});
  return{collection:()=>({
    onSnapshot:f=>{cb=f;emit()},
    doc:id=>({set:async d=>write(id,d),update:async d=>{const old=readAll()[id];if(!old)throw{code:'invalid_argument'};write(id,{...old,...d})}})})};
};
// Restoring never discards a note: if both exist and differ, both are kept.
const mergeBackup=(text,ids)=>{
  const b=JSON.parse(text);if(!b||b.app!==KEY||typeof b.study!=='object'||!b.study)throw new Error('not a backup');
  const out={};
  for(const id of ids){const n=b.study[id];if(!n||typeof n!=='object')continue;const o=readAll()[id]||{};
    const a=typeof n.note==='string'?n.note.slice(0,20000):'',c=o.note||'';
    out[id]={status:['','learning','mastered'].includes(n.status)&&n.status?n.status:o.status||'',
      note:!a||c.includes(a)?c:!c||a.includes(c)?a:c+'\n\n'+a,
      missed:[...new Set([...(o.missed||[]),...(Array.isArray(n.missed)?n.missed.filter(x=>typeof x==='string'):[])])]}}
  return out};
