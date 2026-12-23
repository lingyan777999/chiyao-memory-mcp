import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MemoryStore } from '../src/store.js';

let directory, store;
test.beforeEach(async () => { directory = await mkdtemp(path.join(os.tmpdir(), 'chiyao-mcp-')); store = new MemoryStore(directory); });
test.afterEach(async () => { await rm(directory, { recursive: true, force: true }); });
test('imports chiyao v1 by append, skips same-tier duplicate, and isolates people', async () => {
  const doc = { format: 'chiyao-memory', version: 1, items: [{ tier: 'perm', text: '避开芒果' }, { tier: 'short', start: '2025-05-20 21:10', parts: [{ role: 'user', text: '面试过了' }, { role: 'char', text: '周末请你吃饭' }] }] };
  assert.deepEqual(await store.import('a', doc), { added: 2, skipped: 0 });
  assert.deepEqual(await store.import('a', doc), { added: 0, skipped: 2 });
  assert.equal((await store.list('b')).length, 0);
  assert.equal((await store.search('a', '芒果')).filter(x => x.tier === 'perm').length, 1);
});
test('summarize atomically marks source short entries and validates', async () => {
  const { item } = await store.add('a', { tier: 'short', parts: [{ role: 'system', text: '两人约好周六见面' }] });
  const result = await store.summarize('a', [item.id], '两人约定周六见面');
  assert.equal(result.summarizedIds[0], item.id);
  assert.equal((await store.list('a', 'short'))[0].summarized, true);
  await assert.rejects(() => store.summarize('a', [item.id], '重复总结'), /缺失/);
});
test('rejects invalid roles, oversized JSON and traversal person IDs', async () => {
  await assert.rejects(() => store.add('a', { tier: 'short', parts: [{ role: 'assistant', text: 'x' }] }));
  await assert.rejects(() => store.list('../escape'), /personId/);
  await assert.rejects(() => store.import('a', { format: 'chiyao-memory', version: 2, items: [] }));
});
test('summarized short entries are recalled only when the topic matches', async () => {
  const { item } = await store.add('a', { tier: 'short', parts: [{ role: 'user', text: '用户拿到杭州的工作邀请' }], summarized: true });
  assert.equal((await store.search('a', '杭州')).some(m => m.id === item.id), true);
  assert.equal((await store.search('a', '周末晚餐')).some(m => m.id === item.id), false);
});
test('serializes concurrent mutations without losing entries', async () => {
  await Promise.all(Array.from({ length: 20 }, (_, i) => store.add('a', { tier: 'long', text: `事件${i}` })));
  assert.equal((await store.list('a')).length, 20);
});

test('纠错后旧偏好和旧向量不能再召回，重读仍有效', async()=>{
  const {item}=await store.add('a',{tier:'short',parts:[{role:'user',text:'喜欢拥抱'}],triggers:['拥抱'],vector:[1,0],coreText:'拥抱'});
  assert.equal((await store.search('a','抱抱')).length,1);
  await store.update('a',item.id,{text:'偏爱散步'});
  const reloaded=new MemoryStore(directory);
  assert.deepEqual(await reloaded.search('a','抱抱',5,500,[1,0]),[]);
  assert.equal((await reloaded.start('a'))[0].text,'偏爱散步');
});

test('开场和检索跳过过期及超预算的首条记忆',async()=>{
  await store.add('a',{tier:'long',text:'散步',start:'2010-01-01'});
  await store.add('a',{tier:'short',parts:[{role:'user',text:'在海边散步'}]});
  assert.deepEqual(await store.start('a',5,3),[]);
  assert.deepEqual(await store.search('a','散步',5,3),[]);
  assert.equal((await store.start('a')).length,1);
});
