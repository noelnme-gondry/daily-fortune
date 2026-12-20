import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart, yearMonths } from '../src/engine/index.js';
import { bookPreview } from '../src/domain/book-preview.js';
import { createFortuneReport } from '../src/server/fortune-report.js';
import { periodReading } from '../src/domain/plain-reading.js';

test('운세책과 무료 최고점 미리보기는 두 자리의 같은 충을 한 번만 풀이한다', () => {
  const person = { name: '하늘', calendar: 'solar', y: 1990, m: 5, d: 17, gender: 'M', noTime: true, timeMode: 'exact' };
  const months = yearMonths(buildChart(person), 2027, { areaReadings: true });
  const peak = bookPreview(months, 'move');
  assert.deepEqual([peak.m, peak.score], [12, 82]);
  assert.match(peak.text, /배우자·내 몸 자리/);
  assert.match(peak.text, /집안·바깥 자리/);
  assert.equal(peak.text.split('떠나고 옮기는 일이 시원하게 풀립니다').length - 1, 1);
  const { reports } = createFortuneReport({ productId: 'bundle', people: [person], privacyConsent: true, targetYear: 2027, tojeongYear: 2027 }, { y: 2026, m: 12, d: 20 });
  assert.ok(reports.book.includes(peak.text));
});

test('다른 분야의 같은 관계도 합치되 다른 관계와 상반된 근거는 유지한다', () => {
  const reason = (main, extra) => periodReading('money', 51, { main, ...extra, unit: '달', seed: 42 }).reason;
  const merged = reason(['시지충', -1], { support: ['월지충', -0.8] });
  assert.match(merged, /자녀·아랫사람 자리.*직장·사회 자리/);
  assert.equal(merged.split('예상 못 한 지출').length - 1, 1);
  assert.match(reason(['일지합', 1], { support: ['년지충', 0.8] }), /합을 이뤄.*또 .*부딪혀/);
  assert.match(reason(['일지충', 1], { counter: ['년지충', -0.8] }), /묶여 있던 돈.*다만 .*예상 못 한 지출/);
});
