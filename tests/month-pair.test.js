import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart, yearMonths } from '../src/engine/index.js';
import { editionIds } from '../src/content/editions.js';
import { pairedMonth } from '../src/domain/month-pair.js';

const pairs = editionIds.flatMap((first, i) => editionIds.slice(i + 1).map(second => [first, second]));
const field = (row, key) => row.cats.find(cat => cat.key === key);

// 정렬 구현과 별개로 두 점수가 모두 충족하는 최고 기준선을 구한다. 같은 기준선에서는 합계가 큰 달이 앞선다.
function expected(months, keys, from) {
  const rows = months.filter(row => row.m >= from);
  const scores = row => keys.map(key => field(row, key).score);
  const floor = Math.max(...rows.map(row => Math.min(...scores(row))));
  const eligible = rows.filter(row => scores(row).every(score => score >= floor));
  const sum = row => scores(row).reduce((a, b) => a + b);
  const max = Math.max(...eligible.map(sum));
  const [best, ...tied] = eligible.filter(row => sum(row) === max);
  const peaks = keys.map(key => {
    const highest = Math.max(...rows.map(row => field(row, key).score));
    return rows.filter(row => field(row, key).score === highest).map(row => row.m);
  });
  return { month: best.m, pair: keys.map(key => field(best, key)), peaks, tied: tied.map(row => row.m) };
}

test('실제 연간 풀이 21개 조합과 모든 시작 월에서 두 분야 순서를 바꿔도 같은 달을 추천한다', () => {
  assert.equal(pairs.length, 21);
  const chart = buildChart({ y: 1992, m: 6, d: 20, gender: 'F', calendar: 'solar', time: null });
  const months = yearMonths(chart, 2027, { areaReadings: true });
  for (const [a, b] of pairs) {
    for (let from = 1; from <= 12; from++) {
      const label = `${a} / ${b} · ${from}월부터`;
      const result = pairedMonth(months, a, b, from);
      assert.deepEqual(result, expected(months, [a, b], from), label);
      assert.deepEqual(pairedMonth(months, b, a, from), {
        ...result, pair: [...result.pair].reverse(), peaks: [...result.peaks].reverse(),
      }, label);
    }
  }
});

function calendar(overrides = {}) {
  return Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const [money, career] = overrides[m] ?? [50, 50];
    return { m, cats: [{ key: 'money', score: money }, { key: 'career', score: career }] };
  });
}
const pick = (months, from) => pairedMonth(months, 'money', 'career', from);

test('낮은 점수, 높은 점수, 이른 달 순으로 고르고 분야별 최고점은 추천 달과 구별한다', () => {
  const months = calendar({ 1: [100, 0], 2: [60, 60], 3: [60, 80], 5: [80, 60], 6: [59, 100], 9: [60, 80] });
  assert.deepEqual(pick(months), {
    month: 3, pair: months[2].cats, tied: [5, 9], peaks: [[1], [6]],
  });
  assert.deepEqual(pick(months, 5), {
    month: 5, pair: months[4].cats, tied: [9], peaks: [[5], [6]],
  });
  assert.deepEqual(pick(months, 7), {
    month: 9, pair: months[8].cats, tied: [], peaks: [[9], [9]],
  });
});

test('낮은 점수가 같을 때 높은 점수까지 일치하는 달만 공동 추천한다', () => {
  const months = calendar({ 1: [70, 72], 2: [80, 70], 4: [70, 80], 6: [80, 69], 8: [69, 80] });
  assert.deepEqual(pick(months), {
    month: 2, pair: months[1].cats, tied: [4], peaks: [[2, 6], [4, 8]],
  });
});

test('모든 달이 동점이면 첫 달만 대표로 고르고 각 분야의 최고점은 빠짐없이 남긴다', () => {
  const months = calendar();
  const all = months.map(row => row.m);
  assert.deepEqual(pick(months), {
    month: 1, pair: months[0].cats, tied: all.slice(1), peaks: [all, all],
  });
  assert.deepEqual(pick(months, 12), {
    month: 12, pair: months[11].cats, tied: [], peaks: [[12], [12]],
  });
});

test('두 분야를 고를 때 원본 달과 분야 순서, 점수는 변경하지 않는다', () => {
  const months = calendar({ 8: [70, 90], 9: [90, 70] });
  for (const row of months) {
    row.cats.forEach(Object.freeze);
    Object.freeze(row.cats);
    Object.freeze(row);
  }
  Object.freeze(months);
  assert.equal(pairedMonth(months, 'career', 'money').month, 8);
  assert.deepEqual(months, calendar({ 8: [70, 90], 9: [90, 70] }));
});

test('잘못된 월 범위, 달력, 분야 또는 점수가 있으면 일부 달만으로 추천하지 않는다', () => {
  const months = calendar();
  for (const from of [0, 13, -1, 1.5, '1', null, NaN]) assert.equal(pick(months, from), null);
  for (const rows of [null, undefined, {}, [], Array(12), months.slice(1), [...months, months[0]]]) assert.equal(pick(rows), null);
  for (const key of ['money', 'unknown', undefined, null]) assert.equal(pairedMonth(months, 'money', key), null);
  for (const invalid of [null, { ...months[11], m: 11 }, { m: 12, cats: null }, { m: 12, cats: [null] }]) {
    assert.equal(pick([...months.slice(0, 11), invalid]), null);
  }
  for (const score of [NaN, Infinity, -1, 101, '80', undefined, null]) {
    assert.equal(pick(calendar({ 12: [score, 50] })), null);
    assert.equal(pick(calendar({ 12: [50, score] })), null);
  }
});
