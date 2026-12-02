import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart, day, ttiDay, week } from '../src/engine/index.js';
import { READINGS } from '../src/content/tojeong-readings.js';
import { reportHead } from '../src/client/views.js';
import { CONCLUSION } from '../src/content/plain-reading.js';
import { plainBand } from '../src/domain/plain-reading.js';

const date = { y: 2026, m: 11, d: 22 };
const profile = { calendar: 'solar', gender: 'F', y: 1993, m: 1, d: 28, time: '03:40' };

test('직장운은 점수대에 맞는 결론을 먼저 말하고 월지·상관 근거는 이유 문장에 둔다', () => {
  const { reading, score } = day(buildChart(profile), date).cats.find(cat => cat.key === 'career');
  assert.ok(CONCLUSION.career[plainBand(score)].map(t => t.replaceAll('{U}', '날')).includes(reading.outlook));
  assert.doesNotMatch(reading.outlook, /월지|상관/);
  assert.match(reading.reason, /직장·사회 자리/);
  assert.match(reading.reason, /상관/);
});

test('주간 첫 문장은 종합 요일 흐름을 반영하고 띠별 조언은 같은 주제로 이어진다', () => {
  const report = week(buildChart(profile), date);
  assert.match(reportHead(report, ''), /주말보다 주초/);
  assert.match(report.overall.text, /최고점은 월요일/);
  const rabbit = ttiDay(3, date);
  assert.match(rabbit.outlook, /다음 사람/);
  assert.match(rabbit.advice, /이어받을 사람/);
  assert.doesNotMatch(rabbit.text, /물건|자리.*옮기/);
});

test('144괘 모두 각자 다른 현대어 총운을 원문과 함께 제공한다', () => {
  const readings = Object.values(READINGS);
  assert.equal(readings.length, 144);
  assert.equal(new Set(readings.map(r => r.interpretation)).size, 144);
  for (const r of readings) {
    assert.ok(r.interpretation.length > 25);
    assert.notEqual(r.interpretation, r.chongun);
  }
  assert.match(READINGS['111'].interpretation, /얼었던 땅/);
  assert.match(READINGS['232'].interpretation, /호랑이/);
});

test('내일 총운은 같은 날짜의 계산을 유지하며 오늘과 비교한 풀이를 제공한다', () => {
  const chart = buildChart(profile);
  const next = { ...date, d: date.d + 1 };
  const today = day(chart, date), sameDate = day(chart, next), tomorrow = day(chart, next, 'tomorrow');
  assert.deepEqual(tomorrow.cats, sameDate.cats);
  assert.equal(tomorrow.overall.score, sameDate.overall.score);
  // 대표 분야가 오늘보다 8점 이상 달라지면 그 방향을 먼저 말한다.
  const compared = /^내일 (\S+?)[은는] 오늘보다 (좋아집니다|조심해야 합니다)\./.exec(tomorrow.overall.outlook);
  assert.ok(compared, tomorrow.overall.outlook);
  const cat = tomorrow.cats.find(c => c.name === compared[1]), before = today.cats.find(c => c.name === compared[1]);
  assert.ok(compared[2] === '좋아집니다' ? cat.score - before.score >= 8 : before.score - cat.score >= 8);
  assert.ok(reportHead(tomorrow, '').includes(tomorrow.overall.outlook));
});
