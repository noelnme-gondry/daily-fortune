import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, ttiDay } from '../src/engine/index.js';
import { zodiacDayDetail } from '../src/domain/zodiac-day-detail.js';
import { myodZodiacDetail } from '../src/domain/myod-zodiac.js';
import { ZODIAC_DAY_SCENES } from '../src/content/zodiac-day-scenes.js';
import { zodiacStories, conversationStories } from '../src/content/myod-zodiac.js';
import { zodiacAreaStories } from '../src/content/myod-zodiac-areas.js';
import { ttiDailyDetail } from '../src/site/tti-detail.js';
import { withLanguage } from '../src/i18n/runtime.js';

const ref = { y: 2026, m: 12, d: 15 };
const start = addDays(ref, -27);
test('한국어 B · 행동별 점수대 원고와 12월 15일 말띠 승인본', () => {
  const ids = Object.values(ZODIAC_DAY_SCENES).flat().flatMap(group => group.readings.map(x => x.id));
  assert.deepEqual(Object.keys(zodiacStories).sort(), ids.sort());
  for (const source of [zodiacStories, conversationStories]) {
    for (const [behavior, copy] of Object.entries(source)) {
      for (const score of [59, 60]) {
        const r = { ...ttiDay(0, ref), behavior, score, detailContext: { ...ttiDay(0, ref).detailContext, cycle: source === conversationStories ? 24 : 12 } };
        const result = myodZodiacDetail(r, ref, 'today', true);
        assert.equal(result.story, copy[score === 60 ? 'favorable' : 'careful'].story);
        assert.doesNotMatch(result.story, /undefined|습니다\.|세요\./);
        assert.ok(result.title && result.story.length > 40);
      }
    }
  }
  const r = ttiDay(6, ref);
  const b = myodZodiacDetail(r, ref, 'today');
  assert.equal(r.score, 50);
  assert.equal(b.title, '부탁할 게 있다면, 첫마디에');
  assert.match(b.story, /오늘 안에 둘 중 어느 쪽으로 갈지/);
  assert.match(b.areas.career, /처음 부탁받을 때/);
  assert.match(b.areas.health, /다음에 할 일 하나/);
  assert.match(b.context, /계\(癸\)와 해\(亥\)/);
  const html = ttiDailyDetail(6, ref);
  assert.ok(html.includes(b.story));
  assert.ok(!html.includes(zodiacDayDetail(r).story));
  assert.doesNotMatch(html,/data-myod-zodiac/);
  withLanguage('en', () => assert.doesNotMatch(ttiDailyDetail(6, ref), /data-myod-zodiac/));
  const tomorrow = myodZodiacDetail(r, ref, 'tomorrow');
  assert.doesNotMatch(JSON.stringify(tomorrow), /오늘/);
  assert.deepEqual(myodZodiacDetail(r, ref, 'today'), b);
});

test('한국어 B · 12띠 28일·90일·365일의 분야별 14일 중복과 문장 누락', t => {
  const areas = Object.keys(zodiacAreaStories);
  const seen = new Set();
  for (const [offset, size] of [[0, 28], [28, 90], [118, 365]]) {
    const history = Array.from({length: 12}, () => []);
    const counts = { days: size, oldAreas: 0, oldMain: 0, main: 0, behavior: 0, areas: 0 };
    for (let j = -14; j < size; j++) {
      const date = addDays(start, offset + j);
      const groups = new Set();
      for (const [sign, prior] of history.entries()) {
        const r = ttiDay(sign, date);
        const a = zodiacDayDetail(r);
        const b = myodZodiacDetail(r, date, 'today');
        assert.deepEqual(Object.keys(b.areas), areas);
        groups.add(JSON.stringify(b.areas));
        if (j >= 0) {
          if (prior.some(x => x.a.story === a.story)) counts.oldMain++;
          if (prior.some(x => x.b.story === b.story)) counts.main++;
          if (prior.some(x => x.behavior === r.behavior)) counts.behavior++;
          for (const [idx, key] of areas.entries()) {
            const body = b.areas[key];
            assert.ok(body && body.length > 25, key);
            assert.doesNotMatch(body, /undefined|습니다\.|세요\.|@\d/);
            seen.add(body);
            if (prior.some(x => x.a.areas[idx].text === a.areas[idx].text)) counts.oldAreas++;
            if (prior.some(x => x.b.areas[key] === body)) counts.areas++;
          }
        }
        prior.push({ a, b, behavior: r.behavior });
        if (prior.length > 14) prior.shift();
      }
      assert.equal(groups.size, 12);
    }
    assert.equal(counts.areas, 0);
    assert.ok(counts.main / (12 * size) <= 0.05);
    assert.ok(counts.behavior / (12 * size) <= 0.05);
    t.diagnostic(JSON.stringify(counts));
  }
  assert.equal(seen.size, Object.values(zodiacAreaStories).flat(2).length);
  const sentences = [...seen].map(body => body.split(/(?<=[.!?])\s+/));
  assert.equal(new Set(sentences.map(parts => parts[0])).size, seen.size);
  assert.equal(new Set(sentences.map(parts => parts.at(-1))).size, seen.size);
});
