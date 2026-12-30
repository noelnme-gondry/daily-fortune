import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../src/engine/chart.js';
import { CATS, dayReadingFactors } from '../src/engine/fortune.js';
import { addDays } from '../src/engine/core.js';
import { monthParts, dayParts, rawOf, QUESTIONS } from '../src/domain/career-score.js';
import { models } from '../src/domain/edition-models.js';
import { editionIds } from '../src/content/editions.js';
import { STEPS } from '../src/content/career.js';
import { contributions, dayEvidence } from '../src/domain/edition-evidence.js';
import { editionBook } from '../src/server/edition-book.js';
import { careerBook } from '../src/server/career-book.js';
import { monthGuide } from '../src/server/edition-guidance.js';
import { editionJudgment } from '../src/domain/edition-judgment.js';
import { editionMonths } from '../src/domain/editions.js';

const date = {y:2026, m:12, d:28};
const sample = (y,m,d,gender,time) => ({y,m,d,gender,time,calendar:'solar'});
function matchesScore(parts,q) {
  const signals = contributions(parts,q);
  const total = signals.reduce((sum,f)=>sum+f.value,0);
  assert.ok(Math.abs(rawOf(parts,{sig:{},...q})-total)<1e-10);
  for (const f of signals) assert.ok(parts[f.source][0].acc.some(a=>a.has(f.key)));
}

test('월·일 기여의 부호와 합은 실제 채점에 쓴 원점수와 맞고 시각 미입력 시 시지가 없다',()=>{
  for (const time of [null,'00:10','14:30','23:59']) {
    const chart = buildChart(sample(1993,6,7,'F',time));
    for (let i=0;i<24;i++) {
      const d = addDays(date,i*31);
      const months = monthParts(chart,d);
      for (const q of [...Object.values(QUESTIONS.career),...Object.values(models).flat(),...CATS.map(k=>({mix:{[k]:1}}))]) {
        matchesScore(months,q);
        if (!time) assert.ok(!contributions(months,q).some(f=>f.key.startsWith('시지')));
      }
      for (const step of Object.values(STEPS)) matchesScore(dayParts(chart,d),step);
      for (const {key,drivers} of dayReadingFactors(chart,d,true)) {
        const map = new Map(drivers.map(row=>[row.id,row.value]));
        for (const f of dayEvidence(chart,d,key)) assert.equal(f.value,map.get(f.key));
      }
    }
  }
});

function render(id,person) {
  const c = buildChart(person);
  const job = id==='career';
  const book = job ? careerBook(c,person,date) : editionBook(id,c,person,date);
  const m = job ? book.r.main : editionMonths(id,c,date,1)[0];
  const scores = job ? [m.move,m.rise] : m.scores;
  const hint = monthGuide(id,c,m,job ? Number(m.move>=62) : Number(scores[1]>scores[0]),undefined,undefined,
    job ? undefined : editionJudgment(id,c,m));
  const body = book.html.split('id="answer"')[1];
  assert.ok(body.includes(hint.reason) && body.includes(hint.action));
  return {body:body.replace(/<div class="ed-cover">.*?<\/div><img [^>]*><\/div>/s,''),hint,scores,month:m.start??m.label};
}

test('표시 이름이나 표지 변경으로 권장 행동이 달라지지 않는다',()=>{
  const p = sample(1993,6,7,'F',null);
  for (const id of editionIds) assert.deepEqual(render(id,p),render(id,{...p,name:'가을'}));
});

const pairs = {
  career: [sample(1964,3,27,'F',null), sample(1964,3,7,'F','07:10')],
  money: [sample(1957,6,12,'M','03:10'), sample(1999,4,10,'M','21:10')],
  study: [sample(1999,12,22,'M','07:10'), sample(1999,4,10,'M','21:10')],
  love: [sample(1971,12,14,'M','21:10'), sample(1971,4,18,'M','07:10')],
  move: [sample(1971,4,18,'M','07:10'), sample(1957,10,28,'M','15:10')],
  social: [sample(1999,12,22,'M','07:10'), sample(1971,12,14,'M','21:10')],
  health: [sample(1999,12,6,'M','03:10'), sample(1957,10,28,'M','15:10')],
};

test('같은 달에 같은 두 점수라도 근거가 다른 일곱 쌍은 행동 자체가 다르다',()=>{
  for (const id of editionIds) {
    const [a,b]=pairs[id].map(p=>render(id,p));
    assert.deepEqual(a.month,b.month,id);
    assert.deepEqual(a.scores,b.scores,id);
    assert.notEqual(a.hint.label,b.hint.label,id);
    assert.notEqual(a.hint.action.replace(/[0-9\s]/g,''),b.hint.action.replace(/[0-9\s]/g,''),id);
  }
});
