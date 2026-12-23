import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'memory-http-'));
import { spawn } from 'node:child_process';

const token = `smoke-${'x'.repeat(40)}`;
const port = 18787;
const child = spawn(process.execPath, ['src/server.js'], {
  cwd: process.cwd(),
  env: { ...process.env, CHIYAO_MCP_TRANSPORT: 'http', CHIYAO_MCP_TOKEN: token, CHIYAO_MCP_HOST: '127.0.0.1', CHIYAO_MCP_PORT: String(port), CHIYAO_MEMORY_DIR: dir },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
child.stderr.on('data', data => { log += data.toString(); });
const url = `http://127.0.0.1:${port}/mcp`;
const baseHeaders = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
async function waitReady() {
  for (let i = 0; i < 50; i++) {
    try {
      const response = await fetch(url, { method: 'POST', headers: baseHeaders, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '1' } } }) });
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`HTTP MCP did not start. ${log}`);
}
try {
  await waitReady();
  const headers = { ...baseHeaders, 'MCP-Protocol-Version': '2025-06-18' };
  const call = async (id, method, params) => {
    const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) });
    const body = await response.json();
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${JSON.stringify(body)} ${log}`);
    return body;
  };
  const tools = await call(2, 'tools/list', {});
  if (tools.result.tools.length !== 9) throw new Error(`Expected 9 tools, found ${tools.result.tools.length}`);
  const added = await call(3, 'tools/call', { name: 'add_memory', arguments: { personId: 'p1', item: { tier: 'perm', text: 'HTTP 连续请求测试' } } });
  if (added.result.isError) throw new Error('HTTP add_memory failed');
  const found = await call(4, 'tools/call', { name: 'search_memories', arguments: { personId: 'p1', query: 'HTTP 连续请求测试' } });
  if (!found.result.content[0].text.includes('HTTP 连续请求测试')) throw new Error('HTTP search did not find entry');
  const isolated = await call(5, 'tools/call', { name: 'search_memories', arguments: { personId: 'p2', query: 'HTTP 连续请求测试' } });
  if (isolated.result.content[0].text.includes('HTTP 连续请求测试')) throw new Error('HTTP person isolation failed');
  const started = await call(6, 'tools/call', { name: 'session_start', arguments: { personId: 'p1' } });
  if (!started.result.content[0].text.includes('HTTP 连续请求测试')) throw new Error('HTTP session_start failed');
  const written=await call(7,'tools/call',{name:'write_memory',arguments:{personId:'p1',text:'海边散步'}});
  if(written.result.isError) throw new Error('write_memory failed');
  for(const name of ['session_start','search_memories']) {
    const reply=await call(8,'tools/call',{name,arguments:{personId:'p1',query:'海边'}});
    if(!reply.result.content[0].text.includes('海边散步')) throw new Error(name);
  }
  console.log('PASS: Streamable HTTP initialize, tools/list, add, search, session_start and person isolation');
} finally {
  child.kill();
  await rm(dir,{recursive:true,force:true});
}
