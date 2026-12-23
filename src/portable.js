import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

async function start() {
  const home = join(import.meta.dirname, '..', 'private');
  const keyFile = join(home, 'key.txt');
  await mkdir(home, {recursive:true, mode:0o700});
  try {
    await writeFile(keyFile, randomBytes(32).toString('hex'), {flag:'wx',mode:0o600});
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
  }
  const key = (await readFile(keyFile, 'utf8')).trim();
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('密钥文件损坏，请关闭程序，将 private/key.txt 改名后重启。');
  Object.assign(process.env, {
    CHIYAO_MCP_TRANSPORT:'http', CHIYAO_MCP_TOKEN:key,
    CHIYAO_MCP_HOST:'127.0.0.1', CHIYAO_MCP_PORT:'8787',
    CHIYAO_MEMORY_DIR:join(home,'data')
  });
  await import('./server.js');
  console.log('\n银时金忆  |  已启动，仅限本机\n\nMCP 地址\nhttp://127.0.0.1:8787/mcp\n\nAuthorization（若客户端自动添加 Bearer，只复制后面的密钥）\nBearer '+key);
  console.log('\n开场 session_start    检索 search_memories    写入 write_memory');
  console.log('同一角色的三个 personId 填相同值，例如 role01。不同角色请换 ID。');
  console.log('请保持窗口打开。关闭窗口即停止服务。请勿分享窗口截图或 private 文件夹。');
}
start().catch(err=>{
  console.error(err.code==='EADDRINUSE' ? '端口 8787 已占用，请检查是否已经打开银时金忆。' : '启动失败，请确认已完整解压且文件夹可写。'+err.message);
  process.exitCode=1;
});
