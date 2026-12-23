const stopWords = new Set(['这个','那个','什么','我们','你们','他们','还是','就是','现在','今天','之前','记得','知道','一下','一个','是不是']);
export function bygTokens(value) {
  const chunks = String(value || '').toLocaleLowerCase().match(/[a-z0-9]{2,}|[\u4e00-\u9fff]+/g) || [];
  return [...new Set(chunks.flatMap(chunk => /^[a-z0-9]/.test(chunk) ? [chunk] : Array.from({ length: Math.max(0, chunk.length - 1) }, (_, i) => chunk.slice(i, i + 2))).filter(t => !stopWords.has(t)))];
}
const toMillis = value => { if (typeof value === 'number' && Number.isFinite(value)) return value; if (!value) return NaN; const n = Date.parse(String(value).replace(' ', 'T')); return Number.isNaN(n) ? NaN : n; };
const textOf = m => [m.fullText, m.coreText, m.summary, m.text, ...(m.parts || []).map(p => p.text), ...(m.tags || []), ...(m.triggers || [])].filter(Boolean).join(' ');
function memoryState(m, now) {
  const stamp = toMillis(m.eventTimestamp ?? m.start ?? m.sourceTimestamp ?? m.createdAt), days = Number.isFinite(stamp) ? Math.max(0, (now - stamp) / 86400000) : 0;
  const source = textOf(m), rating = (v, f=1) => Math.max(1, Math.min(10, Math.round(Number(v) || f))), r = m.ratings || {};
  const body = rating(r.body, /条件反射|身體記得|身体记得|肌肉記憶|肌肉记忆|本能反應|本能反应|疼痛|擁抱|拥抱|氣味|气味|心跳|發抖|发抖/.test(source) ? 4 : 1);
  const emotion = rating(r.emotion, Math.min(9, Math.round(Math.max(Math.abs(Number(m.valence)||0), Number(m.arousal)||0)*9)+1));
  const importance = rating(r.importance, Math.min(9, Math.round((Number(m.importance)||0.5)*9)+1));
  const pinned = m.pinned === true || m.tier === 'perm' || m.tier === 'core' || [body,emotion,importance].includes(10);
  const clarity = days <= 90 ? 1 : Math.max(pinned ? .15 : 0, Math.exp(-(days-90)/(30+body*18+emotion*10+importance*5)));
  return { pinned, forgotten: m.forgotten === true || (!pinned && days > 1095), decay: (body*.45+emotion*.3+importance*.2+.5)/10*clarity };
}
function cosine(a,b) { if (!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length||!a.length) return 0; let d=0,aa=0,bb=0; for(let i=0;i<a.length;i++){d+=Number(a[i])*Number(b[i]);aa+=Number(a[i])**2;bb+=Number(b[i])**2;} return aa&&bb?Math.max(0,d/Math.sqrt(aa*bb)):0; }
const relations = [[/不理|冷落|失聯|失联|不回/,/不理|冷落|失聯|失联|不回/],[/欺騙|欺骗|撒謊|撒谎|背叛|食言/,/欺騙|欺骗|撒謊|撒谎|背叛|食言/],[/吵架|爭吵|争吵|冷戰|冷战/,/吵架|爭吵|争吵|冷戰|冷战/],[/分手|離開|离开|分別|分别|異地|异地/,/分手|離開|离开|分別|分别|異地|异地/],[/陪伴|照顧|照顾|安慰|保護|保护/,/陪伴|照顧|照顾|安慰|保護|保护/],[/和好|復合|复合|重逢|修復|修复/,/和好|復合|复合|重逢|修復|修复/]];
export function bygRecallRank(items, query, options={}) {
 const terms=bygTokens(query), input=String(query||'').toLocaleLowerCase(), now=options.now??Date.now();
 return items.map(memory=>{ const body=textOf(memory), available=new Set(bygTokens(body)), matched=terms.filter(t=>available.has(t)); const direct=(memory.triggers||[]).filter(t=>String(t).length>=2&&input.includes(String(t).toLocaleLowerCase())); const evidence=(memory.evidence||[]).map(x=>x?.quote).filter(Boolean).join(' '); const relation=relations.some(([q,b])=>q.test(input)&&b.test(body+' '+evidence)); const state=memoryState(memory,now), keyword=terms.length?matched.length/terms.length:0, vector=options.queryVector&&memory.vector?cosine(options.queryVector,memory.vector):0; const relevance=Math.max(options.queryVector&&memory.vector?.55*keyword+.45*vector:keyword,direct.length?.5:0,relation?.5:0); return {memory,state,matched,direct,relation,relevance,total:relevance*3+(memory.pinned?.3:Math.min(1,state.decay)*.2)}; }).filter(x=>!x.state.forgotten&&(x.memory.pinned||x.relevance>.12)).sort((a,b)=>b.total-a.total).slice(0,Math.max(1,Math.min(12,options.limit||6))).map(x=>({...x.memory,relevance:Math.round(x.relevance*1000)/1000,decayScore:Math.round(x.state.decay*1000)/1000,matchedTerms:[...new Set([...x.matched,...x.direct])],matchedRelation:x.relation}));
}

