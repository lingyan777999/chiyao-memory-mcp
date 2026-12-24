import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {bygRecallRank} from '../src/white-moon-memory.js';
const {prepare,verify}=new Function(fs.readFileSync(new URL('../android/extract.js',import.meta.url),'utf8')+';return {prepare,verify}')();
test('Android: 事件引用、评分和同义召回',()=>{
 const row={memorySourceKey:'one',timestamp:Date.now(),text:'昨天拥抱时我特别开心'};
 assert.equal(prepare(row).length,2);
 const data={summary:'开心',events:[{stage:'已发生',coreText:'很愉快',ratings:{importance:10,emotion:8},ratingEvidence:{importance:'无此证据',emotion:'特别开心'},evidence:[{index:0,quote:row.text}],triggers:['拥抱','不存在'],eventTime:{index:0,expression:'昨天'}}]};
 const result=verify(JSON.stringify(data),row).events[0];
 assert.equal(result.ratings.importance,1);assert.equal(result.ratings.emotion,8);assert.deepEqual(result.triggers,['拥抱']);assert.ok(result.eventTimestamp<row.timestamp);
 assert.equal(bygRecallRank([result],'抱抱').length,1);
 data.events[0].evidence[0].quote='不存在';assert.throws(()=>verify(JSON.stringify(data),row));
});
