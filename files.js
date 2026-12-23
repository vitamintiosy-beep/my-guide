// Files dropped on the site. They are stored and read in this browser only (IndexedDB). Nothing is uploaded.
const FileBox=(()=>{
  const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('axa-guide-files',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  let dbp=null;
  const run=async(mode,f)=>{dbp=dbp||open();const db=await dbp;return new Promise((ok,no)=>{const t=db.transaction('files',mode),r=f(t.objectStore('files'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)})};
  return{all:()=>run('readonly',s=>s.getAll()),put:x=>run('readwrite',s=>s.put(x)),del:id=>run('readwrite',s=>s.delete(id))};
})();
const MAX_FILE=25*1024*1024,MAX_TEXT=400000;
const KINDS={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',txt:'text/plain',md:'text/plain',csv:'text/plain',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic'};
const extOf=n=>(n.match(/\.([a-z0-9]+)$/i)?.[1]||'').toLowerCase();

const readPdf=async buf=>{
  const lib=await import('./vendor/pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.mjs',document.baseURI).href;
  const task=lib.getDocument({data:new Uint8Array(buf),isEvalSupported:false}),doc=await task.promise;let out='';
  try{for(let i=1;i<=doc.numPages&&out.length<MAX_TEXT;i++){
    const rd=(await doc.getPage(i)).streamTextContent().getReader();let y=null;
    for(;;){const{value,done}=await rd.read();if(done)break;
      for(const it of value.items){if(it.str===undefined)continue;const ny=it.transform[5];
        if(y!==null&&Math.abs(ny-y)>3&&!out.endsWith('\n'))out+='\n';out+=it.str;if(it.str.trim())y=ny;if(it.hasEOL){out+='\n'}}}
    out+='\n\n'}}finally{task.destroy()}
  return out};
const unzip=async(buf,want)=>{
  const v=new DataView(buf),u=new Uint8Array(buf),td=new TextDecoder(),out={};let e=buf.byteLength-22;
  while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('not a zip');
  let p=v.getUint32(e+16,true);
  for(let n=v.getUint16(e+10,true);n--;){const m=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),name=td.decode(u.subarray(p+46,p+46+nl)),at=v.getUint32(p+42,true);
    p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true);if(!want.test(name))continue;
    const s=at+30+v.getUint16(at+26,true)+v.getUint16(at+28,true),raw=u.subarray(s,s+cs);
    out[name]=m===0?td.decode(raw):await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()}
  return out};
const xmlLines=xml=>{const d=new DOMParser().parseFromString(xml,'text/xml'),out=[];
  const text=n=>[...n.getElementsByTagName('*')].map(x=>x.localName==='t'?x.textContent:x.localName==='tab'?'\t':x.localName==='br'?' ':'').join('');
  const walk=n=>{for(const c of n.children){if(c.localName==='tr'){const a=[...c.children].filter(x=>x.localName==='tc').map(x=>[...x.getElementsByTagName('*')].filter(y=>y.localName==='p').map(text).join(' ').trim()).filter(Boolean);out.push(a.length===2?a.join(': '):a.join(' | '))}else if(c.localName==='p')out.push(text(c));else walk(c)}};
  walk(d);return out.join('\n')};
const readText=async file=>{const x=extOf(file.name);
  if(['txt','md','csv'].includes(x))return(await file.text()).slice(0,MAX_TEXT);
  if(x==='pdf')return(await readPdf(await file.arrayBuffer())).slice(0,MAX_TEXT);
  if(x==='docx')return Object.values(await unzip(await file.arrayBuffer(),/^word\/document\.xml$/)).map(xmlLines).join('\n').slice(0,MAX_TEXT);
  if(x==='pptx'){const s=await unzip(await file.arrayBuffer(),/^ppt\/slides\/slide\d+\.xml$/),n=k=>+k.match(/\d+/)[0];return Object.keys(s).sort((a,b)=>n(a)-n(b)).map(k=>xmlLines(s[k])).join('\n\n').slice(0,MAX_TEXT)}
  return''};

// Topics the guide looks for. Used to suggest details from a file and to match details with "Confirm before quoting".
const TOPICS=[['Entry age',/\b(entry|issue|eligible|insurable)\s+ages?\b|\bage (?:of entry|limit|requirement)s?\b/i],['Minimum premium',/\bmin(?:imum|\.)?\s+(?:annual |single |initial |regular |basic )*premiums?\b/i],['Payment term',/\b(?:premium )?(?:payment|paying|pay) (?:terms?|periods?|options?)\b/i],['Payment mode',/\b(?:payment mode|mode of payment|payment frequency)\b/i],['Sum insured',/\b(?:sum (?:insured|assured)|face amount|(?:amount|limit) of (?:cover(?:age)?|insurance))\b/i],['Coverage period',/\b(?:cover(?:age)?|policy|benefit) (?:period|term|duration)\b/i],['Death benefit',/\bdeath benefits?\b/i],['Waiting period',/\bwaiting periods?\b/i],['Grace period',/\bgrace period\b/i],['Exclusions',/\b(?:exclusions?|not covered)\b/i],['Riders',/\b(?:riders?|supplementary benefits?)\b/i],['Charges and fees',/\b(?:surrender|premium|insurance|policy|fund management|withdrawal) (?:charges?|fees?)\b/i],['Withdrawals',/\b(?:partial )?withdrawals?\b/i],['Requirements',/\b(?:requirements?|documents needed|required documents)\b/i],['Renewal',/\b(?:renewal|renewability|renewable)\b/i],['Currency',/\bcurrenc(?:y|ies)\b/i],['Maturity benefit',/\bmaturity(?: benefits?)?\b/i],['Medical limits',/\b(?:non-?medical limits?|medical (?:exam|underwriting))\b/i],['Commission',/\bcommissions?\b/i],['Conditions covered',/\b(?:covered (?:conditions|illnesses)|(?:conditions|illnesses) covered)\b/i],['Contact',/\b(?:hotline|contact (?:number|us|details))\b/i]];
const topicsOf=s=>TOPICS.filter(t=>t[1].test(s)).map(t=>t[0]);
const suggest=text=>{
  const L=text.split(/\n/).map(x=>x.replace(/[ \t\u00a0]+/g,' ').replace(/^[•●▪◦‣*\-–\s]+/,'').trim()),best=new Map();
  const heading=s=>s.length<=60&&!/[.!?]$/.test(s)&&topicsOf(s).length>0;
  L.forEach((l,i)=>{if(!l||l.length>400)return;
    for(const[name,re]of TOPICS){const m=re.exec(l);if(!m||m.index>25)continue;
      let v='',score=0;const rest=l.slice(m.index+m[0].length),c=/^[^:]{0,25}:\s*(.+)$/.exec(rest);
      if(c){v=c[1];score=3}
      else if(l.length<=60&&!/[.!?]$/.test(l)&&m.index<=12){
        const inline=rest.replace(/^\s*[-–|]\s*/,'').replace(/^\(s\)/,'').trim();
        if(/\d/.test(inline)){v=inline;score=2}
        else{const a=[];for(let j=i+1;j<L.length&&a.length<6;j++){if(!L[j]){if(a.length)break;if(j>i+2)break;continue}if(heading(L[j])||/^[^:]{2,40}:\s*\S/.test(L[j]))break;a.push(L[j])}v=a.join('\n');score=v?2:0}}
      else if(/\d/.test(l)&&l.length<=250&&m.index<=8){v=l;score=1}
      v=v.trim().slice(0,600);if(score&&v.length>1&&score>(best.get(name)?.score||0))best.set(name,{h:name,t:v,score})}});
  return[...best.values()].map(({h,t})=>({h,t}))};
