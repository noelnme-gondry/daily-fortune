import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart, day, week, bandOf, addDays, CATS } from '../src/engine/index.js';
import { myodWeekText } from '../src/domain/myod-week.js';
import { weekRhythm } from '../src/domain/reading.js';
import { myodDailyReadings, chooseDailyStory, myodVoice } from '../src/domain/myod-daily.js';
import { dailyStories } from '../src/content/myod-daily.js';
import { dayView } from '../src/client/views.js';
import { withLanguage } from '../src/i18n/runtime.js';
import { reasonText, ACTION } from '../src/content/plain-reading.js';
const people = [
  [1990, 5, 14, 'F', '14:30'],
  [1990, 5, 8, 'M', '14:30'],
  [1993, 6, 21, 'M', '06:30'],
  [1984, 8, 2, 'F', '09:10'],
  [1988, 4, 20, 'F', '21:15'],
  [1999, 11, 7, 'M', '17:20'],
  [2001, 3, 15, 'F', '02:45'],
  [2003, 10, 9, 'M', '11:40'],
  [1977, 9, 27, 'M', '13:45'],
  [1967, 2, 19, 'F', '20:05'],
  [1997, 12, 24, 'F', null],
  [1994, 7, 17, 'M', null],
];
function chartAt([y, m, d, gender, time]) {
  return buildChart({ y, m, d, gender, time, calendar: 'solar', leap: false });
}
const start = { y: 2026, m: 11, d: 18 };

test('B 주간 · 일곱 분야의 요일과 점수를 보존하고 원래 보고서와 분리한다', () => {
  const c = chartAt(people[0]), date = { y: 2026, m: 12, d: 15 };
  const original = week(c, date);
  const next = week(c, date, { formatWeek: myodWeekText });
  assert.match(original.cats[0].text, /공유하세요/);
  assert.equal(next.cats[0].score, 68);
  assert.match(next.cats[0].text, /수요일은 85점.*일요일은 44점.*수요일엔 동료/);
  assert.match(next.cats[4].text, /월요일·화요일\(69점\)/);
  assert.deepEqual(next.days, original.days);
  for (const [i, cat] of next.cats.entries()) {
    assert.ok(cat.focus.endsWith('하기') && cat.text.includes(cat.focus.slice(0,-2)));
    assert.deepEqual({ ...cat, focus: original.cats[i].focus, text: original.cats[i].text }, original.cats[i]);
    assert.doesNotMatch(cat.text, /니다\.|세요\.|오늘|이번 주은/);
  }
});

test('B 주간 · 다른 분야와 겹치는 근거는 남기고 뚜렷한 요인이 없으면 한계를 밝힌다', () => {
  const get = (i, d) => week(chartAt(people[i]), { y: 2026, m: 1, d }, { formatWeek: myodWeekText }).cats;
  assert.match(get(1, 12).find(cat => cat.key === 'social').text, /삼합을 이뤄 힘을 모아 주는 사람이 생겨/);
  assert.match(get(0, 5)[0].text, /한 가지 기운만으로 설명하긴 어려워/);
});

test('B 주간 · 전 요일 동점과 모든 행동 원고의 말투를 검사한다', () => {
  const rhythm = weekRhythm(Array.from('월화수목금토일', label => ({ label, score: 50 })));
  for (const [cat, bands] of Object.entries(ACTION)) {
    for (const action of Object.values(bands).flat()) {
      const text = myodWeekText({ conclusion: '', reason: '', action }, rhythm, cat);
      assert.match(text, /매일 50점으로 같아\. .+/);
      assert.doesNotMatch(text, /요일|니다\.|세요\.|오늘|이번 주은/);
    }
  }
});
const keys = ['scene', 'action', 'topic', 'advice'];
const normalize = (t) => t.normalize('NFKC').replace(/[\s\p{P}]/gu, '');

test('금전운 · 비슷한 제안보다 다른 행동을 고르고 안정적인 수입은 정재 근거가 있을 때만 언급한다', () => {
  const chart = chartAt(people[0]);
  const money = (offset) => myodDailyReadings(chart, day(chart, addDays(start, offset)))[CATS.indexOf('money')];
  const later = money(3);
  const earlier = money(-7);
  assert.deepEqual([earlier.score, later.score], [44, 58]);
  assert.notEqual(earlier.topic, later.topic);
  assert.notEqual(earlier.advice, later.advice);
  assert.ok(!earlier.evidence.some(e => e.id === '정재' && e.value > 0));
  assert.doesNotMatch(earlier.scene, /수입이 안정|들어올 돈이 분명/);
  assert.ok(later.evidence.some(e => e.id === '정재' && e.value > 0));
  assert.match(later.scene, /들어올 돈이 분명할 때/);
  assert.match(later.action, /확정된 수입에서 필수 지출을 제외/);
  const idea = money(0);
  assert.equal(idea.score, 66);
  assert.match(idea.headline, /늘 하던 일에서 작은 수입/);
  assert.match(idea.scene, /솜씨를 눈여겨본 사람.*비슷한 일을 부탁/);
  assert.doesNotMatch(idea.scene, /[“”]/);
  assert.match(idea.action, /어디까지 해 줄 수 있는지/);
});

test('B 개인 일간 · 점수 경계와 원고 완결성', () => {
  for (const key of CATS) {
    const ids = new Set();
    for (const [span, affinity, id, ...parts] of dailyStories[key]) {
      assert.ok(!ids.has(id) && affinity && parts.length === 3 && parts.every((s) => s.trim()), key + id);
      assert.ok(/^(0[012]|1[123]|2[23]|33)$/.test(span));
      ids.add(id);
    }
    for (const [score, band] of [
      [44, 'low'],
      [45, 'mid'],
      [59, 'mid'],
      [60, 'good'],
      [74, 'good'],
      [75, 'high'],
    ]) {
      const input = { score, key, band, cycle: 1, evidence: [] };
      assert.ok(chooseDailyStory(input, [], 'test').allowed.includes(band));
      assert.throws(() => chooseDailyStory({ ...input, band: 'invalid' }, [], 'test'));
    }
  }
  assert.match(myodVoice(reasonText('편재', 1, 'money')), /제안을 주고받을 수 있어/);
});

test('B 개인 일간 · 12명 × (28일 + 90일) × 7분야의 점수, 근거, 14일 반복', (t) => {
  const counts = [28, 90].map(() => CATS.map(() => [0, 0, 0, 0]));
  for (const input of people) {
    const chart = chartAt(input);
    const history = CATS.map(() => []);
    for (let i = -14; i < 118; i++) {
      const report = day(chart, addDays(start, i));
      const result = myodDailyReadings(chart, report);
      assert.equal(result.length, 7);
      for (const [j, x] of result.entries()) {
        const cat = report.cats[j];
        assert.equal(x.score, cat.score);
        assert.ok(x.allowed.includes(bandOf(cat.score)));
        assert.equal(x.clauses.length, x.evidence.length);
        assert.ok(x.reason && x.clauses.every((c) => x.reason.includes(c)));
        for (const part of [x.headline, x.scene, x.action]) assert.ok(part.trim());
        if (x.scene.includes('평소 수입이 안정적이더라도')) {
          assert.ok(x.evidence.some((e) => e.id === '정재' && e.value > 0));
          assert.ok(x.evidence.some((e) => e.id === '비견' && e.value < 0));
        }
        assert.doesNotMatch(x.reason, /습니다\.|입니다\./);
        assert.equal(x.change, cat.reading.change.replace('점입니다.', '점이야.'));
        const signature = JSON.stringify([
          x.score,
          x.evidence.map((e) => [e.slot, e.id, Math.sign(e.value)]),
          x.clauses,
        ]);
        const values = keys.map((k) => normalize(x[k]));
        const recent = history[j];
        if (i >= 0)
          values.forEach((v, k) => {
            if (recent.some((p) => p.signature !== signature && p.values[k] === v)) counts[i < 28 ? 0 : 1][j][k]++;
          });
        recent.push({ signature, values });
        if (recent.length > 14) recent.shift();
      }
    }
    const date = addDays(start, 3);
    const cold = chartAt(input);
    assert.deepEqual(myodDailyReadings(chart, day(chart, date)), myodDailyReadings(cold, day(cold, date)));
  }
  for (const [i, period] of counts.entries()) {
    const size = people.length * [28, 90][i];
    t.diagnostic(
      JSON.stringify({
        size: size * 7,
        keys,
        totals: keys.map((k, j) => period.reduce((n, row) => n + row[j], 0)),
        period,
      }),
    );
    for (const [j, row] of period.entries())
      for (const [k, n] of row.entries())
        assert.ok(n / size <= 0.05, CATS[j] + ' ' + keys[k] + ' ' + n + '/' + size);
  }
});
test('개인 일간 · A와 영어는 유지하고 B 한국어에만 7개 완성된 풀이를 표시한다', () => {
  const saved = globalThis.document;
  try {
    const chart = chartAt(people[3]);
    const date = addDays(start, 23);
    const report = day(chart, date);
    const render = (r) => dayView(r, { chart, scope: 'reading' });
    globalThis.document = { documentElement: { dataset: { design: 'A' } } };
    assert.equal(render(report), dayView(report, { scope: 'reading' }));
    globalThis.document.documentElement.dataset.design = 'B';
    const html = render(report);
    assert.equal((html.match(/class="m-symbols"/g) || []).length, 7);
    assert.equal((html.match(/class="daily-outlook"/g) || []).length,7);
    assert.doesNotMatch(html, /주근거|함께 먹|끼니|골라 봐|해 봐\./);
    for (const [dayType,word] of [['tomorrow','내일의'], ['dated',date.m+'월 '+date.d+'일']]) {
      const result = dayView(report, {chart, dayType});
      assert.ok(result.includes(word+' 행운 조합'));
      assert.doesNotMatch(result, /오늘의 행운 조합|주근거|골라 봐/);
    }
    assert.equal(render(report), html);
    assert.doesNotMatch(html, /이럴 땐 이렇게/);
    withLanguage('en', () =>
      assert.doesNotMatch(render(day(chart, date)), /m-symbols|m-daily-scene|오늘의 행운 조합/),
    );
  } finally {
    if (saved) globalThis.document = saved;
    else delete globalThis.document;
  }
});
