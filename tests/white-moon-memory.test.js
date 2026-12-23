import test from 'node:test';
import assert from 'node:assert/strict';
import { bygRecallRank } from '../src/white-moon-memory.js';

test('白月光式召回支持中文二元词和触发词', () => {
  const rows = [
    { id: 'trigger', tier: 'long', text: '周末两人一起散步见面', triggers: ['散步'] },
    { id: 'none', tier: 'long', text: '吃苹果' },
  ];
  const result = bygRecallRank(rows, '周末散步', { limit: 5 });
  assert.equal(result[0].id, 'trigger');
  assert.deepEqual(result[0].matchedTerms, ['周末', '散步']);
  assert.ok(!result.some(item => item.id === 'none'));
});

test('固定记忆优先，普通短记忆长期衰减后不再浮现', () => {
  const old = new Date(Date.now() - 5 * 365 * 86400000).toISOString();
  const result = bygRecallRank([
    { id: 'ordinary', tier: 'short', text: '旧日聚餐', createdAt: old },
    { id: 'perm', tier: 'perm', text: '旧日聚餐', createdAt: old, pinned: true },
  ], '旧日聚餐', { limit: 5 });
  assert.equal(result[0].id, 'perm');
  assert.ok(!result.some(item => item.id === 'ordinary'));
});

test('支持换说法、证据触发和数字时间戳', () => {
  const result = bygRecallRank([{ id: 'care', tier: 'long', text: '她照顾我并陪伴我', evidence: [{ quote: '她一直照顾我' }], createdAt: Date.now() }], '她保护我', { limit: 5 });
  assert.equal(result[0].id, 'care');
  assert.equal(result[0].matchedRelation, true);
});


