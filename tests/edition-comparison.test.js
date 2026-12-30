import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editions, editionIds } from '../src/content/editions.js';
import { editionAdvice } from '../src/content/edition-advice.js';
import { buildChart, addDays } from '../src/engine/index.js';
import { careerMonths } from '../src/domain/career-score.js';
import { editionMonths } from '../src/domain/editions.js';
import { compareEditionScores, editionComparison } from '../src/domain/edition-comparison.js';

const chart = buildChart({y:1993,m:6,d:7,gender:'F',calendar:'solar',timeMode:'exact',noTime:true});
const date = {y:2026,m:12,d:28};

test('무료 비교 두 칸은 유료판 첫 두 구간과 같고 직장운은 절입일에 바뀐다', () => {
  assert.deepEqual(Object.keys(editionAdvice).sort(),[...editionIds].sort());
  const preview=editionComparison('career',chart,date);
  assert.match(preview.summary,/1월 5일부터 인정받기가 4점 앞서요/);
  for (const id of editionIds) {
    for (const d of [date, {y:2027,m:1,d:1}, {y:2027,m:1,d:4}, {y:2027,m:1,d:5}]) {
      const data=editionComparison(id,chart,d);
      const scores = id==='career'
        ? careerMonths(chart,d).map(row=>[row.move,row.rise])
        : editionMonths(id,chart,d).map(row=>row.scores);
      assert.deepEqual(data.periods.map(r=>r.scores),scores.slice(0,2));
      assert.deepEqual(data, editionComparison(id,chart,addDays(data.periods[1].start,-1)));
      assert.deepEqual(editionComparison(id,chart,data.periods[1].start).periods[0].scores,scores[1]);
    }
  }
});

test('모든 상품의 우위 전환·근소한 차이·동점·동반 등락을 구분한다', () => {
  const advice = new Set();
  for (const id of editionIds) {
    const examples = [[72,60],[70,69],[65,74]];
    for (const now of examples) for (const next of examples) {
      const row=compareEditionScores(id,now,next);
      assert.ok(row.advice && !advice.has(row.advice),id+' '+row.advice);
      advice.add(row.advice);
    }
    const up=compareEditionScores(id,[50,62],[58,72]);
    const down=compareEditionScores(id,[58,72],[50,62]);
    assert.match(up.outlook,/모두 올라요/);
    assert.match(down.outlook,/모두 내려가요/);
    assert.ok(up.advice && down.advice && up.advice!==down.advice);
    assert.match(compareEditionScores(id,[60,74],[72,72]).outlook,/72점으로 같아요/);
    assert.match(compareEditionScores(id,[50,50],[55,50]).outlook,new RegExp(editions[id].pair[0]));
    assert.match(compareEditionScores(id,[86,44],[60,59]).outlook,/42점에서 1점으로 줄어요/);
    assert.match(compareEditionScores(id,[86,44],[86,44]).outlook,/그대로/);
    assert.throws(()=>compareEditionScores(id,[null,50],[99,20]));
  }
});
