import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart, birthPillars, daeunAt, daeunThrough } from '../src/engine/chart.js';
import { utcOffset } from '../src/engine/calendar.js';
import { pillarH } from '../src/engine/core.js';
import { lifetime } from '../src/engine/lifetime.js';
import { lifeView } from '../src/client/life-tool.js';
import { chartBasis } from '../src/client/chart-basis.js';
import { manseView } from '../src/client/views.js';
import { bundleBook } from '../src/server/bundle-book.js';
import { careerDeep } from '../src/server/career-book.js';

const today = { y: 2027, m: 1, d: 10 };
const person = { y: 1931, m: 5, d: 17, calendar: 'solar', gender: 'M', time: '14:30' };

test('아홉 구간 이후의 순행과 역행이 만세력 원자료와 맞고 처음 아홉 구간을 바꾸지 않는다', () => {
  for (const gender of ['M','F']) for (const y of [1900,1930,1931,1933,1945]) {
    const chart = buildChart({ ...person, y, gender });
    const { ecA } = birthPillars(chart.birth, utcOffset(chart.birth).off, 14 * 60 + 30);
    const source = ecA.getYun(gender === 'M' ? 1 : 0).getDaYun(17).slice(1);
    const extended = daeunThrough(chart, source.at(-1).getEndYear());
    assert.equal(chart.daeun.length, 9);
    assert.equal(extended.length, source.length);
    assert.deepEqual(extended.slice(0,9), chart.daeun);
    for (const [i, step] of source.entries()) {
      const d = extended[i];
      assert.equal(d.startYear, step.getStartYear());
      assert.equal(d.age, step.getStartYear() - y);
      assert.equal(pillarH(d), step.getGanZhi());
      assert.deepEqual(daeunAt(chart, step.getStartYear()), d);
      assert.deepEqual(daeunAt(chart, step.getEndYear()), d);
    }
    assert.equal(daeunAt(chart, extended[0].startYear-1), null);
    assert.equal(daeunAt({daeun:chart.daeun}, extended[9].startYear), null);
  }
});

test('고령자 무료 풀이·견본·운세책 목차와 본문은 같은 현재 대운을 가리킨다', () => {
  const chart = buildChart(person);
  const current = daeunAt(chart, today.y);
  assert.equal(current.startYear, 2024);
  const life = lifetime(chart, today);
  assert.deepEqual(life.daeun.filter(d=>d.current).map(d=>d.startYear), [2024]);
  assert.match(chartBasis(chart, today), /2024~2033년 구간/);
  assert.match(lifeView(life, chart, today, {preview:true}), /2024~2033년/);
  assert.match(manseView(chart, today), /2024년~/);
  const career = careerDeep(chart, today);
  assert.equal(career.cur.startYear, 2024);
  assert.equal(career.next.startYear, 2034);
  const { html, cycles } = bundleBook({chart,person,today,targetYear:2027,tojeongYear:2027});
  assert.deepEqual(cycles.filter(d=>d.current).map(d=>d.startYear), [2024]);
  assert.ok(cycles.every(d => !d.current || (!d.past && d.startYear <= today.y && d.endYear >= today.y)));
  assert.match(html, /href="#cycle-2024"[^]*?지금/);
  assert.match(html, /id="cycle-2024"><header><p>노년기 · 2024~2033년 · <b>지금 이 시기/);
  assert.match(html, /id="cycle-2014"><header><p>노년기 · 2014~2023년 · 지나온 시기/);
  assert.equal((html.match(/<b>지금 이 시기<\/b>/g) || []).length,1);
});
