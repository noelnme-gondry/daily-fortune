import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart, year, yearMonths } from '../src/engine/index.js';
import { yearView } from '../src/client/views.js';
import { lockedLine } from '../src/domain/book-preview.js';
import { createSite } from '../src/site/render.js';

const today = { y: 2027, m: 1, d: 1 };
const people = [
  { y: 1992, m: 7, d: 14, hour: 9, min: 20, gender: 'F' }, { y: 1985, m: 2, d: 3, gender: 'M' },
  { y: 2001, m: 11, d: 30, hour: 23, min: 50, gender: 'F' }, { y: 1968, m: 5, d: 8, hour: 4, min: 5, gender: 'M' },
];

test('책을 파는 해의 무료 화면은 가장 좋은 분야와 달만 전문으로 보인다', () => {
  for (const person of people) {
    const chart = buildChart(person), annual = year(chart, 2027), months = yearMonths(chart, 2027);
    const html = yearView(annual, months, today, { detailed: true, locked: true });
    const best = rows => rows.reduce((a, b) => a.score >= b.score ? a : b);
    assert.ok(html.includes(annual.overall.text), '총운은 그대로 무료');
    for (const [rows, name] of [[annual.cats, '분야'], [months, '달']]) for (const row of rows) {
      const open = row === best(rows);
      assert.equal(html.includes(`<p>${row.text}</p>`), open, `${name} ${row.name || row.m}`);
      if (!open) assert.ok(html.includes(`<p>${lockedLine(row.text)}</p>`));
      assert.ok(html.includes(String(row.score)));
    }
    assert.equal(html.match(/class="month-lock"/g).length, 2);
    assert.equal(html.match(/href="\/shop\/bundle\/#report-start"/g).length, 2);
    const full = yearView(annual, months, today, { detailed: true });
    assert.doesNotMatch(full, /month-lock/);
    for (const row of [...annual.cats, ...months]) assert.ok(full.includes(row.text));
  }
});

test('무료 범위를 줄인 동안에는 안내도 같은 범위를 말한다', () => {
  const at = now => createSite({ site: 'https://example.org', assets: {}, now: Date.parse(now) }).render('/year/2027/');
  const locked = at('2027-01-01T00:00:00+09:00'), open = at('2027-07-01T00:00:00+09:00');
  assert.match(locked, /전문은 990원 운세책에 있습니다/);
  assert.match(locked, /class="year-book"/);
  assert.doesNotMatch(locked, /월별 운세를 점수와 해설로 알려 드립니다/);
  assert.doesNotMatch(open, /전문은 990원 운세책에 있습니다/);
  assert.match(open, /월별 운세를 점수와 해설로 알려 드립니다/);
});
