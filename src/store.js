import { z } from 'zod';
const grade=z.number().int().min(1).max(10).optional();
const timestamp=z.union([z.number().finite(),z.string().refine(v=>Number.isFinite(Date.parse(v)))]);
export const vector=z.array(z.number().finite()).min(1).max(8192);
export const metadata=z.object({
  pinned:z.boolean(), forgotten:z.boolean(), importance:z.number().min(0).max(1),
  valence:z.number().min(-1).max(1), arousal:z.number().min(0).max(1),
  ratings:z.object({body:grade,emotion:grade,importance:grade}),
  triggers:z.array(z.string().max(100)).max(64), vector,
  eventTimestamp:timestamp, sourceTimestamp:timestamp, coreText:z.string().min(1).max(400),
  fullText:z.string().min(1).max(4000)
}).partial();
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { bygRecallRank } from './white-moon-memory.js';

const tiers = new Set(['perm', 'core', 'long', 'short']);
const roles = new Set(['char', 'user', 'system']);
const stamp = value => {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2})?$/.test(value) || Number.isNaN(Date.parse(value.replace(' ', 'T')))) throw new Error('时间必须为 YYYY-MM-DD 或 YYYY-MM-DD HH:mm');
  return value;
};
const normalize = (raw, defaultTier) => {
  if (typeof raw === 'string') raw = { tier: defaultTier, text: raw };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('记忆条目格式无效');
  const tier = raw.tier ?? defaultTier;
  if (!tiers.has(tier)) throw new Error('tier 必须是 perm、core、long 或 short');
  if (tier === 'short') {
    if (raw.parts !== undefined) {
      if (!Array.isArray(raw.parts) || raw.parts.some(p => !p || !roles.has(p.role) || typeof p.text !== 'string')) throw new Error('short.parts 格式无效');
    } else if (typeof raw.text !== 'string') throw new Error('short 需要 parts 或 text');
  } else if (typeof raw.text !== 'string') throw new Error(`${tier} 记忆需要 text`);
  if (typeof raw.text === 'string' && raw.text.length > (tier === 'perm' ? 4000 : tier === 'core' ? 400 : tier === 'long' ? 300 : 800)) throw new Error(`${tier} 记忆超过导入说明规定篇幅`);
  if (raw.parts && raw.parts.reduce((n, p) => n + p.text.length, 0) > 800) throw new Error('short 记忆超过 800 字');
  const start = stamp(raw.start), end = stamp(raw.end);
  if (start && end && Date.parse(end.replace(' ', 'T')) < Date.parse(start.replace(' ', 'T'))) throw new Error('end 不能早于 start');
  if(raw.parts && (tier!=='short'||raw.text!==undefined||!raw.parts.some(p=>p.text.trim()))) throw new Error('parts 仅用于非空 short，不能与 text 并用');
  if(!raw.parts && !raw.text.trim()) throw new Error('正文不能为空');
  const extras=metadata.extend({createdAt:timestamp.optional()}).parse(raw);
  return { ...extras, id: typeof raw.id === 'string' && raw.id ? raw.id : randomUUID(), tier, ...(start ? { start } : {}), ...(end ? { end } : {}), ...(raw.parts ? { parts: raw.parts.map(p => ({ role: p.role, text: p.text })) } : { text: raw.text }), ...(tier === 'short' ? { summarized: raw.summarized === true } : {}), createdAt: raw.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
};
const bodyOf = m => m.parts ? m.parts.map(p => `${p.role}:${p.text}`).join('\n') : m.text;
export class MemoryStore {
  constructor(directory) { this.directory = path.resolve(directory); this.locks = new Map(); }
  file(personId) { if (!/^[\p{L}\p{N}_.-]{1,128}$/u.test(personId)) throw new Error('personId 格式无效'); return path.join(this.directory, `${Buffer.from(personId).toString('base64url')}.json`); }
  async load(personId) { try { const parsed = JSON.parse(await fs.readFile(this.file(personId), 'utf8')); if(parsed.personId!==personId) throw new Error('人物文件不匹配'); return Array.isArray(parsed.items) ? parsed.items : []; } catch (e) { if (e.code === 'ENOENT') return []; throw e; } }
  async save(personId, items) { await fs.mkdir(this.directory, { recursive: true }); const target = this.file(personId), tmp = `${target}.${randomUUID()}.tmp`; await fs.writeFile(tmp, JSON.stringify({ format: 'chiyao-memory-store', version: 1, personId, items }, null, 2), 'utf8'); await fs.rename(tmp, target); }
  async mutate(personId, fn) { const prev = this.locks.get(personId) || Promise.resolve(); let release; const next = new Promise(r => { release = r; }); const tail = prev.then(() => next); this.locks.set(personId, tail); await prev; try { const items = await this.load(personId); const result = await fn(items); await this.save(personId, items); return result; } finally { release(); if (this.locks.get(personId) === tail) this.locks.delete(personId); } }
  async import(personId, document, defaultTier) {
    if (Buffer.byteLength(JSON.stringify(document), 'utf8') > 200 * 1024 * 1024) throw new Error('导入内容超过 200 MB');
    let rows;
    if (document?.format === 'chiyao-memory') { if (document.version !== 1 || !Array.isArray(document.items)) throw new Error('chiyao-memory version 1 格式无效'); rows = document.items; }
    else if (Array.isArray(document)) rows = document.map(x => typeof x === 'string' ? x : { tier: defaultTier, text: x?.memory ?? x?.text ?? x?.content ?? x?.fact, start: x?.created_at ?? x?.timestamp ?? x?.date });
    else throw new Error('文件必须是 chiyao-memory v1 或数组 JSON');
    if (!rows.length) return { added: 0, skipped: 0 };
    const normalized = rows.map(row => normalize(row, defaultTier));
    return this.mutate(personId, items => { let added = 0, skipped = 0; for (const item of normalized) { const key = bodyOf(item); if (items.some(old => old.tier === item.tier && bodyOf(old) === key)) skipped++; else { items.push(item); added++; } } return { added, skipped }; });
  }
  async add(personId, raw) { const item = normalize(raw); return this.mutate(personId, items => { if (items.some(m => m.tier === item.tier && bodyOf(m) === bodyOf(item))) return { item: items.find(m => m.tier === item.tier && bodyOf(m) === bodyOf(item)), duplicate: true }; items.push(item); return { item, duplicate: false }; }); }
  async list(personId, tier) { if (tier && !tiers.has(tier)) throw new Error('tier 无效'); const items = await this.load(personId); return items.filter(m => !tier || m.tier === tier); }
  async search(personId, query, limit=5, budget=30000, queryVector) {
    return bygRecallRank(await this.load(personId),query,{limit,budget,queryVector});
  }
  async start(personId,limit=5,budget=12000) {
    return bygRecallRank(await this.load(personId),'',{opening:true,limit,budget});
  }
  async update(personId,id,patch) {
    return this.mutate(personId,items=>{
      const i=items.findIndex(m=>m.id===id);
      if(i<0) throw new Error('记忆不存在');
      const base={...items[i]};
      if(patch.text!==undefined || patch.parts!==undefined){
        for(const key of ['text','parts','fullText','summary','coreText','triggers','evidence','vector','tags']) delete base[key];
      }
      return items[i]=normalize({...base,...patch,id},base.tier);
    });
  }
  async remove(personId, id) { return this.mutate(personId, items => { const i=items.findIndex(m=>m.id===id); if(i<0) return false; items.splice(i,1); return true; }); }
  async summarize(personId, ids, summaryText, start, end) { if (!Array.isArray(ids) || !ids.length) throw new Error('ids 不能为空'); const summary=normalize({tier:'long',text:summaryText,start,end}); return this.mutate(personId, items => { const selected=items.filter(m=>ids.includes(m.id)&&m.tier==='short'&&!m.summarized); if(selected.length!==ids.length) throw new Error('存在缺失、已总结或非 short 的来源记忆'); for(const m of selected) m.summarized=true; items.push(summary); return { summary, summarizedIds: ids }; }); }
}
