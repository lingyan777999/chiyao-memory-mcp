const grade = (value, fallback = 1) => Math.max(1, Math.min(10, Math.round(Number(value) || fallback)));
const day = 86400000;
function ratings(mem) {
    const saved = mem.ratings || {};
    const text = String(mem.fullText || mem.rawText || mem.text || mem.summary || '');
    // Rules provide conservative initial estimates; only explicit ratings can reach 10.
    return {
        body: grade(saved.body, /条件反射|身体记得|肌肉记忆|下意识|本能反应/.test(text) ? 8 : /触摸|拥抱|疼痛|心跳|发抖|气味|声音/.test(text) ? 4 : 1),
        emotion: grade(saved.emotion, Math.min(9, Math.round(Math.max(Math.abs(mem.valence || 0), mem.arousal || 0) * 9) + 1)),
        importance: grade(saved.importance, Math.min(9, Math.round((mem.importance ?? 0.5) * 9) + 1))
    };
}
function state(mem, now = Date.now()) {
    const occurred = Number(mem.eventTimestamp || mem.sourceTimestamp || mem.createdAt) || now;
    const days = Math.max(0, (now - occurred) / day);
    const thresholds = [1, 2, 3, 7, 30, 90, 180, 365, 1095];
    const labels = ['最近1天', '最近2天', '最近3天', '最近7天', '最近一个月', '最近3个月', '最近半年', '最近一年', '最近3年', '3年以上'];
    const index = thresholds.findIndex(n => days <= n);
    const bucket = index < 0 ? 9 : index;
    const { body, emotion, importance } = ratings(mem);
    const time = 10 - bucket;
    const core = !!mem.pinned || [body, emotion, importance].includes(10);
    const clarity = days <= 90 ? 1 : Math.max(core ? 0.15 : 0, Math.exp(-(days - 90) / (30 + body * 18 + emotion * 10 + importance * 5)));
    return { body, emotion, importance, time, days, bucket: labels[bucket], core, clarity,
        forgotten: !!mem.forgotten || (!core && days > 1095),
        score: (body * 0.45 + emotion * 0.3 + importance * 0.2 + time * 0.05) / 10 * clarity };
}
const cache = new WeakMap();
const stopWords = new Set(['这个', '那个', '什么', '我们', '你们', '他们', '还是', '就是', '现在', '今天', '之前', '记得', '知道', '一下', '一个', '是不是']);
function tokens(value) {
    const chunks = String(value || '').toLowerCase().match(/[a-z0-9]{2,}|[\u4e00-\u9fff]+/g) || [];
    return [...new Set(chunks.flatMap(chunk => /^[a-z0-9]/.test(chunk) ? [chunk] : Array.from({ length: Math.max(0, chunk.length - 1) }, (_, i) => chunk.slice(i, i + 2))).filter(t => !stopWords.has(t)))];
}
function words(record, body) {
    const old = cache.get(record);
    if (old?.body === body) return old.words;
    const value = new Set(tokens(body)); cache.set(record, { body, words: value }); return value;
}
function rank(list, query, body) {
    const terms = tokens(query);
    if (!terms.length) return list.map(item => ({ item, score: 0, matched: [] }));
    const docs = list.map(item => ({ item, words: words(item, body(item)) }));
    const frequency = new Map(terms.map(t => [t, docs.reduce((sum, d) => sum + Number(d.words.has(t)), 0)]));
    const weight = t => Math.log(1 + list.length / (1 + frequency.get(t)));
    const total = terms.reduce((sum, t) => sum + weight(t), 0) || 1;
    return docs.map(d => {
        const matched = terms.filter(t => d.words.has(t));
        return { item: d.item, score: matched.reduce((sum, t) => sum + weight(t), 0) / total, matched };
    });
}
const cueSynonymGroups = [
    ['声音', '声响', '响声', '声'],
    ['气味', '味道', '香味', '香气', '气息'],
    ['急刹车', '紧急制动', '刹车'],
    ['汽车', '车辆', '车子', '轿车', '车'],
    ['摔跤', '摔倒', '跌倒'],
    ['拥抱', '抱住', '抱抱'],
    ['疼痛', '疼', '痛'],
    ['颤抖', '发抖', '哆嗦'],
    ['争吵', '吵架', '拌嘴'],
    ['欺骗', '撒谎', '说谎'],
    ['离开', '离去', '走掉']
];
const relationCuePatterns = [
    { label: '被冷落或失联', tests: [/不理(?:我|人)?/, /冷落/, /失联/, /联系不上/, /不回(?:我)?(?:消息|信息)/, /突然(?:消失|不见)/, /抛下/] },
    { label: '信任或承诺受损', tests: [/欺骗/, /骗了?我/, /撒谎/, /说谎/, /背叛/, /食言/, /失信/, /承诺.{0,12}(?:没|没有|未).{0,8}(?:做到|兑现)/, /答应.{0,12}(?:没|没有|未).{0,8}(?:做到|实现|来)/] },
    { label: '争执或冷战', tests: [/吵架/, /争吵/, /冷战/, /闹矛盾/, /发生矛盾/] },
    { label: '分离或关系中断', tests: [/不得不分开/, /被迫分开/, /离别/, /分别/, /异地/, /分手/, /离开了?我/] },
    { label: '陪伴与照顾', tests: [/陪(?:着)?我/, /照顾(?:着)?我/, /安慰(?:着)?我/, /保护(?:着)?我/, /站在我这边/, /没有丢下我/] },
    { label: '重逢或关系修复', tests: [/和好/, /复合/, /重归于好/, /重新联系/, /重逢/] }
];
function normalizeCue(value) {
    let text = String(value || '').toLowerCase();
    const placeholders = [];
    cueSynonymGroups.forEach((group, index) => {
        const marker = `\uE000${index}\uE001`;
        for (const word of [...group].sort((a, b) => b.length - a.length)) text = text.split(word).join(marker);
        placeholders.push([marker, group[0]]);
    });
    for (const [marker, canonical] of placeholders) text = text.split(marker).join(canonical);
    return text.replace(/[\s，。！？、；：,.!?;:'“”‘’「」『』（）()【】\[\]{}]/g, '').replace(/的/g, '');
}
function triggerMatchDetails(mem, query) {
    const input = String(query || '').toLowerCase();
    if (!input.trim()) return [];
    const evidence = (mem.evidence || []).map(e => String(e.quote || ''));
    const normalizedInput = normalizeCue(input);
    const matches = [];
    for (const trigger of mem.triggers || []) {
        if (typeof trigger !== 'string' || trigger.trim().length < 2 || !evidence.some(quote => quote.includes(trigger))) continue;
        const cue = trigger.trim();
        if (input.includes(cue.toLowerCase())) matches.push({ type: 'direct', label: cue });
        else {
            const normalizedTrigger = normalizeCue(cue);
            if (normalizedTrigger.length >= 2 && normalizedInput.includes(normalizedTrigger)) matches.push({ type: 'synonym', label: cue });
        }
    }
    const evidenceText = evidence.join('\n');
    for (const pattern of relationCuePatterns) {
        if (pattern.tests.some(test => test.test(evidenceText)) && pattern.tests.some(test => test.test(input))) {
            matches.push({ type: 'relation', label: pattern.label });
        }
    }
    const seen = new Set();
    return matches.filter(match => {
        const key = match.type + ':' + match.label;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    }).slice(0, 8);
}

function similarity(a,b) {
  if (!a?.length || a.length !== b?.length) return null;
  let dot=0, aa=0, bb=0;
  for(let i=0;i<a.length;i++){ dot+=a[i]*b[i]; aa+=a[i]**2; bb+=b[i]**2; }
  const value=dot/Math.sqrt(aa*bb);
  return Number.isFinite(value) ? Math.max(0,value) : null;
}

export function bygRecallRank(items, query, {now=Date.now(),limit=5,budget=30000,queryVector,opening=false}={}) {
  const docs=[];
  for(const m of items){
    const date=m.eventTimestamp ?? m.start ?? m.sourceTimestamp ?? m.createdAt;
    const stamp=typeof date==='number' ? date : Date.parse(date);
    const pinned=m.pinned || ['perm','core'].includes(m.tier);
    const source=m.parts?.map(p=>p.text).join('\n') || m.text;
    const s=state({...m,text:source,pinned,eventTimestamp:stamp,sourceTimestamp:null,createdAt:null},now);
    if(s.forgotten || (opening && !pinned && m.summarized)) continue;
    const brief=s.clarity<0.4 && m.coreText && !m.textEdited;
    const body=brief ? m.coreText : m.fullText || source;
    docs.push({m,pinned,s,body,brief,stamp:stamp||0});
  }
  const rows=rank(docs,query,d=>d.body).map(({item:d,score,matched})=>{
    const {m,pinned,s,body}=d;
    const cues=triggerMatchDetails({triggers:m.triggers,evidence:m.eventSchema && m.evidence?.length ? m.evidence : [{quote:body}]},query);
    const vector=s.clarity>=0.4 ? similarity(queryVector,m.vector) : null;
    const relevance=Math.max(vector===null ? score : .55*score+.45*vector,cues.length ? .5 : 0);
    const total=relevance*3+(pinned ? .3 : Math.min(1,s.score)*.2);
    return {...d,total,relevance,matched,cues};
  }).filter(d=>opening || d.pinned || d.relevance>.12);
  rows.sort((a,b)=>opening ? Number(b.pinned)-Number(a.pinned)||b.stamp-a.stamp : b.total-a.total);
  const result=[];
  let recent=0;
  for(const {m,pinned,body,brief,relevance,matched,cues} of rows){
    if(opening ? !pinned && recent>=limit : result.length>=limit) break;
    if(body.length>budget) continue;
    budget-=body.length;
    if(!pinned) recent++;
    const {id,tier,start,end,summarized}=m;
    const content=m.parts && !brief && !m.fullText ? {parts:m.parts} : {text:body};
    const hit={id,tier,start,end,summarized,...content};
    if(!opening) Object.assign(hit,{relevance,matchedTerms:matched,matchedRelation:cues.some(c=>c.type==='relation')});
    result.push(hit);
  }
  return result;
}
