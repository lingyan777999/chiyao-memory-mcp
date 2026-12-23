import os from 'node:os';
import path from 'node:path';
import { createServer as createHttpServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { MemoryStore } from './store.js';

const directory = process.env.CHIYAO_MEMORY_DIR || (process.platform === 'win32' ? 'D:/Codex测试专用/chiyao-memory-mcp/data' : path.join(process.cwd(), 'data'));
const store = new MemoryStore(directory);
const person = z.string().min(1).max(128).describe('当前小手机人物的稳定 ID');
const tier = z.enum(['perm','core','long','short']);
const output = value => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] });
const fail = error => ({ isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }] });
function createMemoryMcpServer() {
  const server = new McpServer({ name: 'chiyao-memory-local', version: '0.2.0' });
  const tool = (name, description, schema, fn) => server.registerTool(name, { description, inputSchema: schema }, async input => { try { return output(await fn(input)); } catch (e) { return fail(e); } });
  tool('import_memories', '追加导入 chiyao-memory v1 JSON 或 JSON 数组。相同人物、层级、正文的重复条目跳过。', { personId: person, document: z.record(z.string(), z.unknown()).or(z.array(z.unknown())), defaultTier: tier.optional() }, x => store.import(x.personId, x.document, x.defaultTier));
  tool('list_memories', '列出某人物的记忆，可按层级筛选。', { personId: person, tier: tier.optional() }, x => store.list(x.personId, x.tier));
  tool('search_memories', '按人物和当前话题召回记忆。未总结 short 与 perm 优先，总长度受预算控制。', { personId: person, query: z.string().default(''), limit: z.number().int().min(1).max(100).default(20), budgetChars: z.number().int().min(100).max(30000).default(30000) }, x => store.search(x.personId, x.query, x.limit, x.budgetChars));
  tool('session_start', '开场读取某人物的常驻记忆和最近记忆，供吃药机开场环节使用。', { personId: person, recentLimit: z.number().int().min(1).max(20).default(5), budgetChars: z.number().int().min(100).max(30000).default(12000) }, async x => { const all = await store.list(x.personId); const ordered = all.filter(m => m.tier === 'perm' || m.tier === 'core').concat(all.filter(m => m.tier !== 'perm' && m.tier !== 'core').slice(-x.recentLimit)); let used = 0; return ordered.filter(m => { const cost = JSON.stringify(m).length; if (used + cost > x.budgetChars && used) return false; used += cost; return true; }); });
  tool('add_memory', '给人物新增一条分层记忆。', { personId: person, item: z.object({ tier, start: z.string().optional(), end: z.string().optional(), text: z.string().optional(), parts: z.array(z.object({ role: z.enum(['char','user','system']), text: z.string() })).optional(), summarized: z.boolean().optional() }) }, x => store.add(x.personId, x.item));
  tool('update_memory', '更新人物的一条记忆。', { personId: person, id: z.string(), patch: z.object({ tier: tier.optional(), start: z.string().optional(), end: z.string().optional(), text: z.string().optional(), parts: z.array(z.object({ role: z.enum(['char','user','system']), text: z.string() })).optional(), summarized: z.boolean().optional() }) }, x => store.update(x.personId, x.id, x.patch));
  tool('delete_memory', '按记忆 ID 删除一条记忆。', { personId: person, id: z.string() }, x => store.remove(x.personId, x.id).then(deleted => ({ deleted, id: x.id })));
  tool('summarize_short_memories', '保存调用方生成的 long 摘要，并原子标记来源 short 条目为已总结。', { personId: person, ids: z.array(z.string()).min(1), summaryText: z.string().min(1).max(300), start: z.string().optional(), end: z.string().optional() }, x => store.summarize(x.personId, x.ids, x.summaryText, x.start, x.end));
  return server;
}
const transportMode = process.env.CHIYAO_MCP_TRANSPORT || 'stdio';
if (transportMode === 'stdio') {
  await createMemoryMcpServer().connect(new StdioServerTransport());
} else if (transportMode === 'http') {
  const token = process.env.CHIYAO_MCP_TOKEN || '';
  if (token.length < 32) throw new Error('HTTP 模式必须设置至少 32 字符的 CHIYAO_MCP_TOKEN');
  const host = process.env.CHIYAO_MCP_HOST || '127.0.0.1';
  const port = Number(process.env.CHIYAO_MCP_PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('CHIYAO_MCP_PORT 无效');
  const httpServer = createHttpServer(async (req, res) => {
    if (req.url?.split('?')[0] !== '/mcp') { res.writeHead(404).end('Not found'); return; }
    if (req.method !== 'POST' && req.method !== 'GET' && req.method !== 'DELETE' && req.method !== 'OPTIONS') { res.writeHead(405, { Allow: 'POST, GET, DELETE, OPTIONS' }).end(); return; }
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id', 'Access-Control-Max-Age': '600' }).end(); return; }
    const authorization = req.headers.authorization || '';
    const supplied = Buffer.from(authorization.startsWith('Bearer ') ? authorization.slice(7) : '');
    const expected = Buffer.from(token);
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) { res.writeHead(401, { 'WWW-Authenticate': 'Bearer' }).end('Unauthorized'); return; }
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const server = createMemoryMcpServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      transport.onerror = error => console.error('MCP HTTP transport error:', error.message);
      await server.connect(transport);
      await transport.handleRequest(req, res);
    }
    catch (error) { if (!res.headersSent) res.writeHead(400, { 'Content-Type': 'application/json' }); if (!res.writableEnded) res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: error instanceof Error ? error.message : String(error) }, id: null })); }
  });
  await new Promise((resolve, reject) => { httpServer.once('error', reject); httpServer.listen(port, host, resolve); });
  console.error(`chiyao-memory MCP HTTP listening on http://${host}:${port}/mcp`);
} else {
  throw new Error('CHIYAO_MCP_TRANSPORT 必须是 stdio 或 http');
}
