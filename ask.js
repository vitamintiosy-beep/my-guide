// Answers questions from the guide, the owner's details and notes, and the text of the owner's files.
// It runs in this browser, sends nothing anywhere, and only quotes what it finds. It never writes its own facts.
const ALIAS={'global-health-access':['gha','global health'],'health-care-access':['hca','healthcare access'],'health-max-elite':['hme','max elite','healthmax elite'],'health-max':['healthmax'],'health-start':['healthstart','health start family'],'health-start-lite':['healthstart lite','start lite'],'allshield':['all shield'],'flexiprotect':['flexi protect','flexi'],'mylifechoice':['my life choice','mlc'],'vision-achiever':['va plan'],'asset-master':[],'income-funds':['fund guide','income fund','gain fund','equip fund','reit fund','variable income'],'asset-protect':[],'axa-secure-future':['secure future'],'axa-secure-lifetime':['secure lifetime'],'goal-getter':['goalgetter'],'legacy-steward':['legacy'],'car-insurance':['car insurance','comprehensive car','motor insurance'],'ctpl':['compulsory third party'],'connected-toyota':['toyota'],'smart-traveller':['smart traveler','travel insurance','traveller'],'home-security':['home insurance','homesecurity'],'msme-secure':['msme','sme package'],'group-life':['group life','sme secure','employee protexion','employee benefits'],'property-insurance':['property insurance','fire insurance'],'liability-insurance':['liability insurance','casualty insurance'],'marine-insurance':['marine','cargo insurance'],'engineering-insurance':['engineering','contractor all risk'],'surety-bonds':['surety','bonds']};
// [question pattern, label pattern, text pattern]. The first patterns that match say what is being asked.
const INTENTS=[
 ['entry',/\b(entry|issue|enrol\w*|application) ages?\b|\bhow old\b|\b(max\w*|min\w*|oldest|youngest) ages?\b|\bages?\b.*\b(apply|buy|enrol|enter|get|avail|qualif\w*|accepted|insured|eligible)\b|\b(apply|buy|enrol|avail|qualif\w*|eligible)\b.*\bages?\b|\bedad\b.*\b(pwede|kumuha|apply)|\b(pwede|puwede)\b.*\bedad\b/i,/\b(entry ages?|issue ages?|ages?|maximum entry age|eligib\w*)\b/i,/\b(entry ages?|issue ages?|insured \d|ages? \d+ to \d+|\d+ to \d+ years old|\d+ and up need|not over \d+ years)\b/i],
 ['until',/\b(until|till|up to|hanggang)\b.*\b(age|when|kailan|edad|what|taon|years?)\b|\b(coverage|cover|policy|protection) (period|term|duration)\b|\bhow long\b.*\b(cover\w*|protect\w*|insured|valid|last)\b|\bages?\b.*\bcover\w*|\bcover\w*.*\b(ages?|edad|until)\b|\b(ilang taon|hanggang)\b.*\b(cover\w*|sakop|protekt\w*)|\brenew\w*\b/i,/\b(coverage period|renewal|term|validity|trip length|cover until|maturity at \d+)\b/i,/\b(to|until|till|up to|at) age \d+|\brenewable\b|\b\d+ years?, renewable|\bcoverage period\b|\bwhole life cover\b/i],
 ['pay',/\bhow long\b.*\b(pay|payment|premium)|\bpay\w* (term|period|years?)\b|\b(years?|ilang taon)\b.*\b(pay|bayad\w*|magbabayad|hulog\w*)|\b(limited|regular|single) pay\b|\bpayment (options?|modes?)\b/i,/\b(payment term|payment mode|payment|premium payment)\b/i,/\b(\d+-pay|regular pay|single-pay|pay(?:ing|ment)? (?:for|term)|\d+ years, \d+ years)\b/i],
 ['price',/\bhow much\b(?!.*\b(cover\w*|benefit|limit|paid out|payout|get|receive|claim)\b)|\b(price|cost|premiums?|magkano|budget|cheapest|affordable|minimum (premium|investment|amount))\b/i,/\b(starting price|sample premium|sample|minimum premium|minimum total|start|tier 1|premium|quote)\b/i,/(₱|php ?)[\d,.]+(k|m)? (?:a|per) (month|year|quarter|day)|\bstarting (?:price|at)\b|\bpremium(?:s)? (?:of|from|starts?)\b/i],
 ['amount',/\b(annual|yearly|coverage|benefit|maximum|max) (limit|amount|benefit|cover\w*)\b|\bhow much\b.*\b(cover\w*|benefit|limit|payout|get|receive|claim)\b|\b(sum (insured|assured)|death benefit|face amount|life cover|limit)\b|\bmagkano\b.*\b(cover\w*|makukuha|benefit)/i,/\b(annual limit|cover|life cover|coverage limit|death benefit|total payout|international medical|limit|sum insured|minimum premium)\b/i,/(₱|\$)[\d,.]+ ?(k|m|million)?|\b\d+(?:x|%) (?:of|annual|basic|to)/i],
 ['wait',/\bwaiting\b|\bhow soon\b.*\bclaim|\bwhen can\b.*\bclaim/i,/\bwaiting period\b/i,/\bwaiting period\b|\b\d+ days from (?:the )?effective/i],
 ['grace',/\bgrace\b|\b(late|missed?|delay\w*) (pay\w*|premium)|\blapse\w*/i,/\bgrace period\b/i,/\bgrace period|\blapse|missed premium/i],
 ['exclude',/\b(not cover\w*|exclu\w*|isn'?t cover\w*|limitations?|hindi (?:kasama|covered|sakop)|disadvantage\w*|bawal)\b/i,/\b(limit or exclusion|exclusions?)\b/i,/\b(not covered|excluded|exclusions?|does not|no cover)\b/i],
 ['benefits',/\b(special|unique|stands? out|selling points?|why (?:should|would|choose|buy|get|this)|good about|best (?:thing|part|feature)s?|(?:ano(?:ng)?|bakit).*(?:maganda|espesyal|ito)|benefits?|what (?:does|do|is|are) .*\bcovers?\b|what'?s covered|inclusions?|included|includes?|kasama|sakop|features?|advantages?)\b/i,/\bbenefit\b/i,/$^/],
 ['fit',/\b(who (?:is|should|can)|suit\w*|good for|ideal|best for|target (?:client|market)|para kanino|bagay)\b/i,/\bgood fit\b/i,/$^/],
 ['claim',/\b(claims?|mag-?claim|paano.*claim)\b/i,/\bclaims?\b/i,/\bclaims?\b/i],
 ['charge',/\b(charges?|fees?|surrender\w*|early termination|terminate|cancel\w*)\b/i,/\b(surrender charge|charges?|fees?|tier \d)\b/i,/\b(surrender|charges?|fee)\b/i],
 ['cash',/\b(pay ?outs?|cash ?back|yearly cash|dividends?|guaranteed|maturity|return of premium|income|kita|tubo)\b/i,/\b(yearly payout|maturity|yearly cash|fund bonus|start-up bonus)\b/i,/\b(guaranteed|payouts?|maturity|return of premium)\b/i],
 ['contact',/\b(contact|hotline|phone|number|email|call|tawag\w*|customer service)\b/i,/\bcontact\b/i,/@|\(\+63/],
 ['network',/\b(hospitals?|network|clinics?|doctors?|providers?|accredited)\b/i,/\bnetwork\b/i,/\b(hospitals?|providers?|network)\b/i],
 ['discount',/\b(discounts?|promo|tipid)\b/i,/\bdiscount\b/i,/\bdiscount\b/i],
 ['currency',/\b(currenc\w*|dollars?|pesos?|usd)\b/i,/\bcurrency\b/i,/\b(dollar|peso)\b/i],
 ['explain',/\b(explain|present|pitch|offer this|sell this|i-?offer|ibenta|simple terms|how (?:do|can|should) i (?:say|present|pitch)|ipaliwanag)\b/i,/\bexplain it to a client\b/i,/$^/],
 ['objection',/\b(objections?|client says?|says? (?:it is|it's|that)|too expensive|mahal|ayaw)\b/i,/\bobjection\b/i,/$^/]];
const STOP=new Set('a an the is are was be been do does did can could will would should i you he she it its this that these those my your his her their our we they me them of in on at to for from by with and or if as so what which who whom whose when where why how much many long there here have has had about any some all please tell know ask need want get give good po ba ang ng sa na ko mo siya sila ito yung may ano ilan paano kung lang din rin ay mga client clients customer product products plan plans policy insurance axa until till up hanggang anong ilang kailan saan sino bakit paano too very also just only then than let me when once ba nito niyan ito dito diyan ko akong pwede puwede kasama sakop'.split(' '));
const SYN={kids:'child',children:'child',anak:'child',baby:'maternity',pregnan:'maternity',pregnancy:'maternity',pregnant:'maternity',buntis:'maternity',childbirth:'maternity',teeth:'dental',ngipin:'dental',glasses:'optical',eye:'optical',baha:'flood',flooding:'flood',sunog:'fire',lindol:'earthquake',nakaw:'theft',stolen:'theft',steal:'theft',carnap:'theft',abroad:'worldwide',overseas:'worldwide',international:'worldwide',ospital:'hospital',hospitalization:'hospital',confinement:'hospital',checkup:'physical',die:'death',dies:'death',dead:'death',patay:'death',namatay:'death',kanser:'cancer',illness:'illness',sakit:'illness',disease:'illness',illnesses:'illness',withdraw:'withdrawal',asawa:'spouse',wife:'spouse',husband:'spouse',disabled:'disability',visa:'schengen',luggage:'baggage',bagahe:'baggage',preexisting:'pre-existing',upgrade:'upgrade',ofw:'ofw'};
const stem=w=>{w=SYN[w]||w;if(w.length>4)w=w.replace(/(?:ies)$/,'y').replace(/(?:ing|ed|es|s)$/,'');return SYN[w]||w};
const toks=s=>(s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/pre[- ]existing/g,'preexisting').replace(/cooling[- ]off/g,'coolingoff').match(/[\p{L}\p{N}₱%][\p{L}\p{N}%.,-]*/gu)||[]).map(x=>x.replace(/[.,-]+$/,'')).filter(Boolean);
const words=s=>[...new Set(toks(s).filter(x=>!STOP.has(x)&&x.length>1).map(stem))];
const plain=s=>' '+s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';

// Splits file text into short passages. A short line above a passage is kept as its label.
const passages=text=>{const out=[];let head='',buf='';
  const push=()=>{const b=buf.trim();buf='';if(b.length<8||b.includes('[?]'))return;for(const t of b.length>320?b.split(/(?<=[.!?])\s+(?=[A-Z₱“"])/):[b]){const c=/^([^:]{2,40}):\s+(.+)$/s.exec(t);out.push(c?{k:c[1],t:c[2]}:{k:head,t})}};
  for(const raw of text.split('\n')){const l=raw.replace(/\s+/g,' ').replace(/^[•●▪◦‣*\-–\s]+/,'').trim(),bullet=/^\s*[•●▪◦‣*–-]\s/.test(raw);
    if(!l){push();continue}
    if(l.length<=50&&!/[.!?;,:]$/.test(l)&&!/[₱\d]/.test(l)&&/^[A-Z]/.test(l)&&(!buf||/[.!?:]$/.test(buf))){push();head=l;continue}
    if(buf&&(bullet||/[.!?:;]$/.test(buf)||buf.length<=45||/^[A-Z][^:]{1,38}:\s/.test(l)))push();
    buf=buf?buf+' '+l:l;if(buf.length>600)push()}
  push();return out};
const unit=(p,k,t,kind,src)=>({p,k,t,kind,src,w:words(k+' '+t),kw:words(k)});
const fileCache=new Map();
// p: {id,name,s,f,b,x,fit,no,say,o,vs,q}; v: {note,details,done}; files: [{id,name,text}]
const unitsOf=(p,v,files)=>{const a=[];
  if(p.s)a.push(unit(p.id,'Summary',p.s,'guide'));
  for(const[k,t]of p.f||[])a.push(unit(p.id,k,t,'guide'));
  for(const t of p.b||[])a.push(unit(p.id,'Benefit',t,'guide'));for(const t of p.x||[])a.push(unit(p.id,'Limit or exclusion',t,'guide'));
  if(p.fit)a.push(unit(p.id,'Good fit',p.fit,'tip'));if(p.no)a.push(unit(p.id,'Not a good fit',p.no,'tip'));if(p.say)a.push(unit(p.id,'Explain it to a client',p.say,'tip'));
  for(const[k,t]of p.o||[])a.push(unit(p.id,'Objection: '+k,t,'tip'));if(p.vs)a.push(unit(p.id,'How it compares',p.vs,'tip'));
  for(const d of v.details)for(const t of d.t.split('\n').filter(x=>x.trim()))a.push(unit(p.id,d.h,t.trim(),'mine',d.src));
  for(const t of v.note.split('\n').filter(x=>x.trim()))a.push(unit(p.id,'My note',t.trim(),'mine'));
  for(const f of files){if(typeof isGuide==='function'&&isGuide(f)){const k='g'+f.id+f.text.length;if(!fileCache.has(k))fileCache.set(k,guideUnits(f.text).map(x=>({...unit(p.id,x.k,x.t,'study',f.name),q:x.q})));a.push(...fileCache.get(k));continue}const k=f.id+f.text.length;if(!fileCache.has(k))fileCache.set(k,passages(f.text).map(x=>unit(p.id,x.k,x.t,'file',f.name)));a.push(...fileCache.get(k))}
  return a};
const findProducts=(q,list)=>{let s=plain(q);const hits=[];
  const names=list.flatMap(p=>[p.name,p.id.startsWith('own-')?'':p.id.replace(/-/g,' '),...(ALIAS[p.id]||[])].filter(Boolean).map(n=>({id:p.id,n:plain(n)}))).filter(x=>x.n.length>4).sort((a,b)=>b.n.length-a.n.length);
  for(const x of names)if(s.includes(x.n)){if(!hits.includes(x.id))hits.push(x.id);s=s.split(x.n).join(' # ')}
  return{ids:hits,rest:s}};
// list: products with .units; extra: units with no product (riders, contacts, needs)
const answer=(q,list,extra,scope,last)=>{
  if(last&&!scope){if(/\b(contact|hotline|call|email|tawag\w*)\b/i.test(q))last=null;
    else{const a=answerIn(q,list,extra,scope,last);if(a.kind!=='none'||a.gaps.length||findProducts(q,list).ids.length||/\b(it|its|this|that|they|ito|yan|yun|how about|what about)\b/i.test(q))return a;last=null}}
  return answerIn(q,list,extra,scope,last)};
const answerIn=(q,list,extra,scope,last)=>{
  const found=findProducts(q,list),any=/\b(which|any|all|what (?:plans?|products?)|compare all|list|alin|anong (?:plan|product))\b/i.test(q);
  let ids=found.ids.length?found.ids:scope?[scope]:!any&&last?[last]:[];
  let rest=found.ids.length?found.rest:q;
  // “Can I get this for my son, age 12?” is a question about entry age.
  const KIN=/\b(sons?|daughters?|child|children|kids?|baby|anak|apo|grand(?:son|daughter|child|children)|mother|father|mom|dad|parents?|nanay|tatay|lol[ao]|wife|husband|asawa|sister|brother|kapatid|friend|client)\b/gi,AGE=/\b(?:age[ds]?|edad)\s*(?:is|of|na)?\s*\d{1,3}\b|\b\d{1,3}[ -]?(?:years?[ -]old|y\/?o|yrs? old|taong gulang|months? old|days? old)\b/gi;
  if((rest.search(AGE)>=0||new RegExp(KIN.source,'i').test(rest)&&/\b(can|could|pwede|puwede|allowed|eligible|qualif\w*)\b/i.test(rest))&&/\b(can|could|pwede|puwede|allowed|eligible|qualif\w*|get|buy|apply|avail|kumuha|enrol\w*|accept\w*|insure|for my|para sa)\b/i.test(rest)&&!/\b(cover (?:my|the)|covered|withdraw|claim|benefits?|premium|how much|magkano|convert)\b/i.test(rest))rest='entry age '+rest.replace(AGE,' ').replace(KIN,' ').replace(/\b(bought|taken|insure\w*|enrol\w*|avail\w*|kumuha|allowed|accept\w*)\b/gi,' ');
  const int=INTENTS.filter(i=>i[1].test(rest.replace(/[#]/g,' ').trim()||q));
  let I=int;const has=n=>I.some(i=>i[0]===n);
  if(has('entry')&&!/\b(until|hanggang|cover\w*)\b/i.test(rest))I=I.filter(i=>i[0]!=='until');else if(has('until')&&!/\b(apply|buy|enrol|entry|issue|eligible|qualif\w*)\b/i.test(rest))I=I.filter(i=>i[0]!=='entry');
  if(has('pay')){I=I.filter(i=>i[0]!=='until'&&i[0]!=='price')}if(has('exclude'))I=I.filter(i=>i[0]!=='benefits');
  if(has('wait')||has('grace'))I=I.filter(i=>['wait','grace'].includes(i[0]));if(has('amount'))I=I.filter(i=>i[0]!=='price'&&i[0]!=='benefits');if(has('contact'))I=I.filter(i=>i[0]==='contact');
  const generic=/^(special|unique|stand|selling|point|choose|thing|part|maganda|espesyal|edge|entry|age|annual|yearly|magbabayad|bayad|babayaran|hulog|sum|available|cover|coverage|covered|benefit|period|limit|amount|year|pay|payment|premium|price|cost|month|include|feature|maximum|minimum|magkano|edad|taon|exclusion|exclud|not|renew|renewal|claim|waiting|wait|grace|explain|present|pitch|offer|sell|ibenta|i-?offer|between|difference|compare|versus|vs|best|contact|number|term|old|discount|network|insur|insured|eligible|apply|buy|charge|fee|let|say|says|said|expensive|worldwid)$/;
  const qw=words(rest),key=qw.filter(w=>!generic.test(w)),compare=found.ids.length>1||/\b(compare|difference|versus|vs)\b/i.test(q);
  const pool=ids.length?list.filter(p=>ids.includes(p.id)):list,all=pool.flatMap(p=>p.units);if(!ids.length||has('contact')||/\brider|waiver\b/i.test(q))all.push(...extra);
  const N=all.length||1,df=new Map();for(const u of all)for(const w of u.w)df.set(w,(df.get(w)||0)+1);
  const near=(w,u)=>u.w.includes(w)?1:w.length>4&&u.w.some(x=>x.length>4&&(x.startsWith(w)||w.startsWith(x)))?.8:0;
  const score=u=>{let s=0,hit=0;for(const w of qw){const n=near(w,u);if(!n)continue;const idf=Math.log(1+N/(1+(df.get(w)||1)));s+=n*idf*(generic.test(w)?.35:1.3)/(1+u.w.length/60);if(!generic.test(w))hit++}
    let i=0;for(const[,,lab,txt]of I){if(lab.test(u.k))i=Math.max(i,txt.test(u.t)?6:5);else if(txt.test(u.t))i=Math.max(i,2.6)}
    // How long the client pays is not how long the client is covered, and the reverse.
    if(has('until')&&/\bpay|premium/i.test(u.k)||has('pay')&&/\bcoverage|renewal/i.test(u.k))return{u,s:0,hit:0,i:0};
    if(key.length&&!hit)i*=I.length&&key.length<=1&&!/^[\p{L}-]{4,}$/u.test(key[0])?1:.25;
    // A heading that names the whole question is the best place to look.
    if(u.kind==='study'&&key.length&&key.every(w=>u.kw.some(x=>x===w||w.length>4&&(x.startsWith(w)||w.startsWith(x)))))s+=(u.q?4:3)*(.4+.6*key.length/Math.max(1,u.kw.length))+(u.q&&/^\s*(?:what|ano)\b/i.test(q)&&/^what (?:is|are)\b/i.test(u.k)?8:0);
    return{u,s:(s+i)*({mine:1.25,study:1.15,file:.85,tip:.75,guide:1}[u.kind]||1),hit,i}};
  const ok=x=>key.length?x.hit>=Math.max(1,Math.ceil(key.length*.5)):x.i>=2.6;
  const rank=us=>us.map(score).filter(ok).sort((a,b)=>b.s-a.s);
  const dedupe=(r,n)=>{const o=[];for(const x of r){if(o.length&&x.s<.5*o[0].s)break;if(o.some(y=>plain(y.u.t)===plain(x.u.t)))continue;o.push(x);if(o.length===n)break}return o.map(x=>x.u)};
  const open=ids.length===1?pool[0]:null;
  // What the guide already knows is missing for this question.
  const gaps=open?(open.gaps||[]).filter(g=>{const gw=words(g);return key.length?key.some(w=>gw.includes(w)):I.some(i=>i[2].test(g)||i[1].test(g))||topicsOf(rest).some(t=>topicsOf(g).includes(t))}):[];
  if(compare&&ids.length>1){const rows=pool.map(p=>({p:p.id,us:I.length||key.length?dedupe(rank(p.units),2):p.units.filter(u=>u.kind==='guide'&&u.k!=='Benefit'&&u.k!=='Limit or exclusion').slice(0,5)}));return{kind:'compare',ids,rows,gaps:[]}}
  if(open&&!I.length&&!key.length){const g=n=>open.units.filter(u=>u.k===n);return{kind:'about',ids,us:[...g('Summary'),...open.units.filter(u=>u.kind==='guide'&&!['Summary','Benefit','Limit or exclusion'].includes(u.k)).slice(0,4)],gaps:[]}}
  if(open){const lists={benefits:'Benefit',exclude:'Limit or exclusion'},l=!key.length&&I.length&&lists[I[0][0]];
    const r=rank(open.units),us=l?[...open.units.filter(u=>l==='Benefit'&&u.k==='Summary'&&!/benefit|inclu|kasama|sakop/i.test(rest)),...open.units.filter(u=>u.k===l),...r.map(x=>x.u).filter(u=>u.k!==l&&u.kind!=='tip').slice(0,2)]:dedupe(r,3);return{kind:us.length?'one':'none',ids,us,gaps}}
  if(!I.length&&!key.length)return{kind:'none',ids,us:[],gaps:[]};
  const r=rank(all),by=new Map(),top=r[0]?.s||0;for(const x of r){if(x.s<.45*top)break;const k=x.u.p||'*'+x.u.k;if(!by.has(k))by.set(k,x.u);if(by.size===6)break}
  return{kind:by.size?'many':'none',ids,us:[...by.values()],gaps:[]}};
