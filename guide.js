// Study guides and premium tables that the owner adds as a private file. This code holds no product facts or prices of its own.
const GUIDE_MARK=/^\uFEFF?\s*<!--\s*axa-study-guide\b/;
const isGuide=f=>GUIDE_MARK.test(f?.text||'');
const gCache=new Map();
// "# title", "## part", "### question or heading", "- list", "Label :: value", "| a | b |" and one premium table in JSON.
const parseGuide=text=>{if(gCache.has(text))return gCache.get(text);
  let rates=null;const blocks=[];let title='',p=null;
  const body=text.replace(/^\uFEFF?\s*<!--[\s\S]*?-->/,'').replace(/```rates\s*([\s\S]*?)```/,(_,j)=>{try{rates=okRates(JSON.parse(j))}catch{}return''});
  for(const raw of body.replace(/\r/g,'').split('\n')){const l=raw.trim();let m;
    if(!l){p=null;continue}
    if(m=/^#\s+(.+)/.exec(l)){title=title||m[1];p=null;continue}
    if(m=/^##\s+(.+)/.exec(l)){blocks.push({k:'h2',t:m[1]});p=null;continue}
    if(m=/^###\s+(.+)/.exec(l)){blocks.push({k:/\?$/.test(m[1])?'q':'h3',t:m[1]});p=null;continue}
    if(m=/^-\s+(.+)/.exec(l)){blocks.push({k:'li',t:m[1]});p=null;continue}
    if(l.startsWith('|')){const c=l.replace(/^\||\|$/g,'').split('|').map(x=>x.trim());if(c.every(x=>/^:?-+:?$/.test(x)))continue;const b=blocks[blocks.length-1];if(b?.k==='table')b.rows.push(c);else blocks.push({k:'table',rows:[c],head:true});p=null;continue}
    if(m=/^(.{2,60}?)\s+::\s+(.+)$/.exec(l)){blocks.push({k:'kv',a:m[1],t:m[2]});p=null;continue}
    if(p)p.t+=' '+l;else{p={k:'p',t:l};blocks.push(p)}}
  const g={title:title||'Study guide',blocks,rates,parts:blocks.filter(b=>b.k==='h2').map(b=>b.t)};
  if(gCache.size>20)gCache.clear();gCache.set(text,g);return g};
// Small pieces for the chat. Each one keeps its heading so the right one can be found.
const guideUnits=text=>{const o=[];let h2='',h3='',q=null;let part=0;const add=(k,t)=>o.push({k,t});
  // The first part is a short summary of the others, so the chat skips it.
  for(const b of parseGuide(text).blocks){if(b.k==='h2')part++;if(part<2&&b.k!=='h2')continue;
    if(b.k==='h2'){h2=b.t;h3='';q=null}else if(b.k==='h3'){h3=b.t;q=null}
    else if(b.k==='q'){q={k:b.t,t:'',q:1};o.push(q);h3=''}
    else if(q&&b.k!=='table')q.t+=(q.t?'\n':'')+(b.k==='li'?'• ':'')+(b.k==='kv'?b.a+': ':'')+b.t;
    else if(b.k==='kv')add(b.a,b.t);
    else if(b.k==='table'){const[h,...r]=b.rows;for(const c of r)add(`${h3||h2}: ${c[0]}`,c.slice(1).map((x,i)=>`${h[i+1]}: ${x}`).join('; '))}
    else add(h3||h2,b.t)}
  return o.filter(x=>x.t)};

// Premium tables. x = life cover for each peso of yearly premium, one number per age. r = yearly price of the rider by sex and age.
const okRates=R=>{const nums=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(x=>Number.isFinite(x)&&x>=0),n=R.to-R.from+1;
  const ok=R&&Number.isInteger(R.from)&&n>0&&n<130&&Array.isArray(R.plans)&&R.plans.length&&R.plans.length<9&&R.plans.every(p=>typeof p.k==='string'&&nums(p.x,n)&&p.x.every(x=>x>0)&&Array.isArray(p.min)&&(!p.r||['m','f'].every(s=>Array.isArray(p.r[s])&&nums(p.r[s],p.r[s].length)&&p.r[s].length<=n)));
  return ok?R:null};
const band=(a,age)=>(a.find(([to])=>age<=to)||a[a.length-1]||[0,0])[1];
const MONTH=0.083334;
// want: {age, sex:'m'|'f', cover} or {budget}; ci: with the rider
const priceFor=(R,p,w)=>{const i=w.age-R.from,x=p.x[i];if(!x)return null;const min=band(p.min,w.age);
  const rate=p.r?.[w.sex]?.[i],ci=w.ci&&rate?{y:rate,cover:band(p.rc,w.age)}:null,base=w.budget?w.budget-(ci?.y||0):w.cover/x;
  const y=base+(ci?.y||0);return{p,x,min,ci,noCi:!!(w.ci&&p.r&&!rate),base,cover:w.budget?base*x:w.cover,y,low:base<min-.005,minCover:min*x}};
const peso=(n,d=2)=>'₱'+n.toLocaleString('en-PH',{minimumFractionDigits:d,maximumFractionDigits:d});
const priceTable=(R,w,esc)=>{const row=p=>{const c=priceFor(R,p,w);if(!c)return'';
    if(c.low){const need=c.min+(c.ci?.y||0);return`<div class="pr"><h4>${esc(p.k)}</h4><small>${esc(p.sub||'')}</small><p><b>${w.budget?'Budget is too low':'Below the minimum'}</b></p><p>The lowest yearly premium for the base plan at age ${w.age} is <b>${peso(c.min,0)}</b>, which gives about <b>${peso(c.minCover,0)}</b> life cover${c.ci?`. With the rider that is ${peso(need)} a year`:''}.</p></div>`}
    return`<div class="pr"><h4>${esc(p.k)}</h4><small>${esc(p.sub||'')}</small><p class="py">${peso(c.y)}<small> a year</small></p><p>About ${peso(c.y*(R.month||MONTH))} a month, ${peso(c.y/365,0)} a day</p><ul><li>Life cover: <b>${peso(c.cover,0)}</b></li><li>Base plan: ${peso(c.base)}</li>${c.ci?`<li>${esc(R.rider)}: ${peso(c.ci.y)} for ${peso(c.ci.cover,0)} cover</li>`:c.noCi?`<li>${esc(R.rider)}: not offered at this age</li>`:''}</ul></div>`};
  return`<div class="prs">${R.plans.filter(p=>!w.plan||p.id===w.plan).map(row).join('')}</div><p><small>${esc(R.as||'')} For study only. Give clients an official proposal.</small></p>`};
const priceForm=R=>`<h3>Premium finder</h3><p>${R.intro?`${R.intro}`:'Enter the client’s age and the amount.'}</p><form id="rf"><div class="rg"><div><label for="ra">Age, nearest birthday</label><input id="ra" type="number" inputmode="numeric" min="${R.from}" max="${R.to}" required></div><div><label for="rsex">Sex</label><select id="rsex"><option value="f">Female</option><option value="m">Male</option></select></div><div><label for="rb">Start from</label><select id="rb"><option value="cover">Life cover</option><option value="budget">Yearly budget</option></select></div><div><label for="rm">Amount in pesos</label><input id="rm" inputmode="numeric" required></div></div>${R.rider?`<label class="ck"><input type="checkbox" id="rc" checked> Include ${R.rider} (critical illness)</label>`:''}</form><div id="ro" role="status"></div>`;
// "How much for a 35 year old female, 2 million cover, 10-Pay?" Returns null when the question is not about a price at an age.
const priceAsk=(q,R)=>{const s=q.toLowerCase().replace(/[₱,]/g,x=>x===','?'':' php ');
  if(!/\b(how much|magkano|premiums?|price|cost|rates?|quote|pay|hulog|budget|bayad|compute|quotation)\b/.test(s))return null;
  if(/\b(entry age|until what age|hanggang|charges?|withdraw\w*|top[- ]?ups?|bonus|commission)\b/.test(s))return null;
  const lowest=/\b(?:minimum|min|lowest|smallest)\b.*\b(?:premium|price|pay|hulog)/.test(s)&&!/\bcover/.test(s);const pay=/\b(7|10|seven|ten)[ -]?(?:pay|years? (?:to )?pay|years? payment)\b/.exec(s),t=s.replace(/\b(?:7|10)[ -]?(?:pay|years? (?:to )?pay|years? payment)\b/g,' ');
  const a=/\b(?:age[ds]?|edad)\s*(?:is|of|na|:)?\s*(\d{1,2})\b/.exec(t)||/\b(\d{1,2})[ -]*(?:years?[ -]*old|y\/?o|yrs?(?: old)?|taong gulang|anyos)\b/.exec(t)||/\b(\d{1,2})[ -]*(?:male|female|m|f|babae|lalaki|woman|man)\b/.exec(t)||/\b(?:male|female|babae|lalaki|woman|man)[ ,]*(\d{1,2})\b(?! *(?:m\b|k\b|mil))/.exec(t);
  if(!a||+a[1]<R.from||+a[1]>R.to)return null;
  const m=/\b(\d+(?:\.\d+)?)\s*(m|mn|mil|million|milyon|k|thousand)\b/.exec(t.replace(a[0],' ')),n=/(?:php\s*)(\d{4,9})\b|\b(\d{5,9})\b/.exec(t.replace(a[0],' '));
  let amt=m?+m[1]*(/^k|^th/.test(m[2])?1e3:1e6):n?+(n[1]||n[2]):0;const fem=/\b(female|f|woman|girl|babae|she|her|wife|mother|mom|nanay|daughter|sister|lola|ate)\b/.test(t),male=/\b(male|m|man|boy|lalaki|he|his|husband|father|dad|tatay|son|brother|lolo|kuya)\b/.test(m?t.replace(m[0],' '):t);
  const budget=amt&&(/\bbudget|can (?:only )?(?:pay|afford)|kaya\b/.test(t)||amt<200000&&!/\bcover/.test(t));
  const plan=pay?(/7|seven/.test(pay[1])?'7':'10'):/\bregular[ -]?pay\b/.test(s)?'r':'';
  return{lowest,age:+a[1],sex:fem?'f':male?'m':'',plan,ci:true,...(budget?{budget:amt}:{cover:amt||R.cover||1e6}),given:!!amt}};
