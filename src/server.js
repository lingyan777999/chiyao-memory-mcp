import os from 'node:os';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { MemoryStore } from './store.js';

const directory = process.env.CHIYAO_MEMORY_DIR || path.join(os.homedir(), '.chiyao-memory-mcp', 'data');
const store = new MemoryStore(directory);
const server = new McpServer({ name: 'chiyao-memory-local', version: '0.1.0' });
const person = z.string().min(1).max(128).describe('当前小手机人物的稳定 ID');
const tier = z.enum(['perm','core','long','short']);
const output = value => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] });
const fail = error => ({ isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }] });
const tool = (name, description, schema, fn) => server.registerTool(name, { description, inputSchema: schema }, async input => { try { return output(await fn(input)); } catch (e) { return fail(e); } });

tool('import_memories', '追加导入 chiyao-memory v1 JSON 或 JSON 数组。相同人物、层级和正文的重复条目会跳过。', { personId: person, document: z.record(z.string(), z.unknown()).or(z.array(z.unknown())), defaultTier: tier.optional() }, x => store.import(x.personId, x.document, x.defaultTier));
tool('list_memories', '列出某人物的记忆，可选按层级筛选。', { personId: person, tier: tier.optional() }, x => store.list(x.personId, x.tier));
tool('search_memories', '按人物和当前话题召回记忆。未总结 short 记忆与 perm 优先提供，总长度受预算控制。', { personId: person, query: z.string().default(''), limit: z.number().int().min(1).max(100).default(20), budgetChars: z.number().int().min(100).max(30000).default(30000) }, x => store.search(x.personId, x.query, x.limit, x.budgetChars));
tool('add_memory', '给人物新增一条分层记忆。', { personId: person, item: z.object({ tier, start: z.string().optional(), end: z.string().optional(), text: z.string().optional(), parts: z.array(z.object({ role: z.enum(['char','user','system']), text: z.string() })).optional(), summarized: z.boolean().optional() }) }, x => store.add(x.personId, x.item));
tool('update_memory', '更新人物的一条记忆。', { personId: person, id: z.string(), patch: z.object({ tier: tier.optional(), start: z.string().optional(), end: z.string().optional(), text: z.string().optional(), parts: z.array(z.object({ role: z.enum(['char','user','system']), text: z.string() })).optional(), summarized: z.boolean().optional() }) }, x => store.update(x.personId, x.id, x.patch));
tool('delete_memory', '删除人物的一条记忆，必须提供记忆 ID。', { personId: person, id: z.string() }, x => store.remove(x.personId, x.id).then(deleted => ({ deleted, id: x.id })));
tool('summarize_short_memories', '将调用方已生成的 long 摘要写入，并原子标记其来源 short 条目为已总结。', { personId: person, ids: z.array(z.string()).min(1), summaryText: z.string().min(1).max(300), start: z.string().optional(), end: z.string().optional() }, x => store.summarize(x.personId, x.ids, x.summaryText, x.start, x.end));
await server.connect(new StdioServerTransport());
