// Files dropped on the site. They are stored and read in this browser (IndexedDB). They leave the device only if the owner turns on sync (sync.js).
const FileBox=(()=>{
  const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('axa-guide-files',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  let dbp=null;
  const run=async(mode,f)=>{dbp=dbp||open();const db=await dbp;return new Promise((ok,no)=>{const t=db.transaction('files',mode),r=f(t.objectStore('files'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)})};
  return{all:()=>run('readonly',s=>s.getAll()),put:x=>run('readwrite',s=>s.put(x)),del:id=>run('readwrite',s=>s.delete(id))};
})();
const MAX_FILE=40*1024*1024,MAX_TEXT=400000;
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
    out+='\n\n'}
    if(out.replace(/\s/g,'').length<40*Math.min(doc.numPages,SCAN_PAGES)){const t=await ocr(scanPages(doc));if(t.length>out.trim().length)out=t}}finally{task.destroy()}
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
// Reads text in pictures with Tesseract, on this device.
let ocrLib=null;
const ocr=async canvases=>{
  ocrLib=ocrLib||new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/ocr/tesseract.min.js';s.onload=ok;s.onerror=()=>{ocrLib=null;s.remove();no(new Error('offline'))};document.head.append(s)});await ocrLib;
  const base=new URL('vendor/ocr',document.baseURI).href,w=await Tesseract.createWorker('eng',1,{workerPath:base+'/worker.min.js',corePath:base,langPath:base,workerBlobURL:false});
  try{const out=[];for await(const c of canvases){const{data}=await w.recognize(c,{},{blocks:true,text:false});c.width=c.height=0;
    out.push(layout((data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.map(l=>l.words.map(x=>({t:x.text,c:x.confidence,...x.bbox})))))))}
    return out.join('\n\n')}finally{await w.terminate()}};
// Rebuilds reading order: splits a line at wide gaps, then joins pieces that sit under each other.
// A word that could not be read clearly becomes [?], so that sentence is never used in an automatic update.
const layout=lines=>{
  const segs=[];
  for(const line of lines){let cur=null;
    for(const w of line){const h=w.y1-w.y0;if(!/[\p{L}\p{N}]/u.test(w.t)){if(/^[»>~|©@]+$/.test(w.t))cur=null;continue}
      if(w.c<62){if(cur&&w.x0-cur.x1<1.1*Math.max(h,cur.h)&&h<2*cur.h){cur.ws.push({...w,t:'[?]',bad:1});cur.x1=Math.max(cur.x1,w.x1)}continue}
      if(cur&&w.x0-cur.x1<1.1*Math.max(h,cur.h)&&w.x0>=cur.x0){cur.ws.push(w);cur.x1=w.x1;cur.y0=Math.min(cur.y0,w.y0);cur.y1=Math.max(cur.y1,w.y1)}
      else{cur={ws:[w],x0:w.x0,x1:w.x1,y0:w.y0,y1:w.y1,h};segs.push(cur)}}}
  for(const s of segs){const a=s.ws.filter(w=>!w.bad).map(w=>w.y1-w.y0).sort((x,y)=>x-y);s.h=a[a.length>>1]}
  segs.sort((a,b)=>a.y0-b.y0);const cols=[];
  for(const s of segs){let best=null,bd=1e9;
    for(const c of cols){const l=c[c.length-1],gap=s.y0-l.y1,ov=Math.min(s.x1,l.x1)-Math.max(s.x0,l.x0);
      if(gap<-.5*s.h||gap>1.1*Math.max(s.h,l.h)||ov<.35*Math.min(s.x1-s.x0,l.x1-l.x0)||s.h>1.6*l.h||l.h>1.6*s.h)continue;
      const d=gap+Math.abs(s.x0-l.x0)*.2;if(d<bd){bd=d;best=c}}
    if(best)best.push(s);else cols.push([s])}
  cols.sort((a,b)=>Math.abs(a[0].y0-b[0].y0)<1.5*a[0].h?a[0].x0-b[0].x0:a[0].y0-b[0].y0);
  return cols.map(c=>{const ws=c.flatMap(s=>s.ws),g=ws.filter(w=>!w.bad);return{t:c.map(s=>s.ws.map(w=>w.t).join(' ')).join(' ').replace(/\[\?\](?: \[\?\])+/g,'[?]'),c:g.reduce((a,w)=>a+w.c,0)/g.length,n:g.length,b:ws.length-g.length}})
    .filter(x=>x.b<=x.n&&(x.n>=3?x.c>=80:x.c>=88&&x.t.length>4)).map(x=>x.t.replace(/(^|[\s(])P(?=\d)/g,'$1₱')).join('\n\n')};
const toCanvas=(src,w,h)=>{const k=Math.min(2,Math.sqrt(14e6/(w*h))),c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(src,0,0,c.width,c.height);return c};
const readPicture=async file=>{const u=URL.createObjectURL(file),i=new Image();try{i.src=u;await i.decode();return await ocr([toCanvas(i,i.naturalWidth,i.naturalHeight)])}finally{URL.revokeObjectURL(u)}};
const SCAN_PAGES=8;
async function*scanPages(doc){for(let i=1;i<=Math.min(doc.numPages,SCAN_PAGES);i++){const p=await doc.getPage(i),v=p.getViewport({scale:1}),k=Math.min(3,Math.sqrt(10e6/(v.width*v.height))),vp=p.getViewport({scale:k}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;await p.render({canvas:c,canvasContext:c.getContext('2d'),viewport:vp}).promise;yield c}}

// Picks the sentences that look most like an update. It copies them as written and never rewords them.
const keyPoints=text=>{
  const parts=text.replace(/\r/g,'').split(/\n\s*\n/).flatMap(b=>{const o=[];for(const l of b.split('\n').map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean)){const p=o[o.length-1];
    if(p&&!/^[•●▪◦‣*\-–]/.test(l)&&!/[.!?:]$/.test(p)&&p.length>35&&(/^[a-z(₱\d]/.test(l)||/[,a-z]$/.test(p)&&p.length>60))o[o.length-1]=p+' '+l;else o.push(l)}return o});
  const seen=[],all=parts.flatMap(p=>p.replace(/^[•●▪◦‣*\-–\s]+/,'').split(/(?<=[.!?])\s+(?=[A-Z₱“"])/)).map((t,i)=>{t=t.trim();let s=0;
    if(t.length<30||t.length>320||t.includes('[?]')||/@|\(\+?\d{2}\)|\+63|\b09\d{2}|^(dear|sincerely|to:|from:|thank you)/i.test(t)||(t.match(/\p{L}/gu)||[]).length<t.length*.55)return null;
    if(/₱|php|%|\b(?:million|days?|months?|years?)\b/i.test(t))s+=2;if(/\d/.test(t))s++;
    s+=Math.min(3,(t.match(/\b(?:effective|starting|new|updated?|increas\w*|decreas\w*|repric\w*|renewal|premiums?|cover(?:s|age|ed)?|benefits?|valid|must|require\w*|claims?|redeem\w*|receive|choose|deadline|until|no longer|eligib\w*|discounts?|exclu\w*|limits?|email|policy)\b/gi)||[]).length);
    if(/[.!]$/.test(t))s++;return{t,i,s}}).filter(x=>x&&x.s>=3).sort((a,b)=>b.s-a.s||a.i-b.i);
  for(const x of all){const w=new Set(x.t.toLowerCase().match(/\p{L}{4,}/gu)||[]);if(seen.some(y=>{let n=0;for(const k of w)if(y.w.has(k))n++;return n>.6*Math.min(w.size,y.w.size)}))continue;seen.push({...x,w});if(seen.length===7)break}
  return seen.sort((a,b)=>a.i-b.i).map(x=>x.t)};

const readText=async file=>{const x=extOf(file.name);
  if(/^image/.test(KINDS[x]||''))return(await readPicture(file)).slice(0,MAX_TEXT);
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
  L.forEach((l,i)=>{if(l.includes('[?]'))L[i]=''});
  // Text from pictures has no reliable line below a heading, so only "label: value" is used there.
  const loose=!/\S[ \t]*\n[ \t]*\S/.test(text);
  const heading=s=>s.length<=60&&!/[.!?]$/.test(s)&&topicsOf(s).length>0;
  L.forEach((l,i)=>{if(!l||l.length>400)return;
    for(const[name,re]of TOPICS){const m=re.exec(l);if(!m||m.index>25)continue;
      let v='',score=0;const rest=l.slice(m.index+m[0].length),c=/^[^:]{0,25}:\s*(.+)$/.exec(rest);
      if(c){v=c[1];score=3}
      else if(l.length<=60&&!/[.!?]$/.test(l)&&m.index<=12){
        const inline=rest.replace(/^\s*[-–|]\s*/,'').replace(/^\(s\)/,'').trim();
        if(/\d/.test(inline)){v=inline;score=2}
        else if(!loose){const a=[];for(let j=i+1;j<L.length&&a.length<6;j++){if(!L[j]){if(a.length)break;if(j>i+2)break;continue}if(heading(L[j])||/^[^:]{2,40}:\s*\S/.test(L[j]))break;a.push(L[j])}v=a.join('\n');score=v?2:0}}
      else if(/\d/.test(l)&&l.length<=250&&m.index<=8){v=l;score=1}
      v=v.trim().slice(0,600);if(score&&v.length>1&&score>(best.get(name)?.score||0))best.set(name,{h:name,t:v,score})}});
  return[...best.values()].map(({h,t})=>({h,t}))};
