import test from 'node:test';
import assert from 'node:assert/strict';
import {compareReadings} from '../scripts/reading-regression.mjs';

test('기존 상한 안에서도 2026 동일 표본의 악화·누락·분모 변경을 차단한다',()=>{
  const rows=compareReadings(new Map(),new Map(),new Map());
  const actual=new Map(rows.map(r=>[r.key,{hits:r.limit,n:r.n}]));
  const check=()=>compareReadings(actual,new Map(),new Map());
  assert.ok(check().every(r=>r.status==='OK'));
  for (const [key,hits] of [['일간 14일 scene',150],['일간 14일 action',150],['주간 해석',8723],['월간 해석',5494]]) {
    actual.get(key).hits=hits;
  }
  actual.delete('일간 14일 similar');
  actual.get('주간 도입·행동 조합').n--;
  assert.equal(check().filter(r=>r.status==='REGRESSION').length,4);
  assert.equal(check().filter(r=>r.status==='MISSING').length,2);
});
