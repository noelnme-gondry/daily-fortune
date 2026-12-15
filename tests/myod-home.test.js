import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, buildChart, day, isoDate, ttiDay } from '../src/engine/index.js';
import { myodHome } from '../src/site/myod.js';
import { homePick } from '../src/domain/myod-home.js';
import { EXAMPLE_INPUT } from '../src/site/public-examples.js';
import { FORTUNE_PRODUCTS } from '../src/domain/fortune-products.js';
import { chapterQuestions } from '../src/site/myod-shop.js';

test('홈 맛보기는 연말·월말에도 전날 선택과 5점 조건을 따르고 12월의 31개 원고를 모두 사용한다', () => {
  const chart = buildChart({ ...EXAMPLE_INPUT });
  const december = new Set();
  let last, before = 0, after = 0;
  for (let i = -1; i < 366; i++) {
    const date = addDays({ y: 2026, m: 12, d: 1 }, i);
    const reading = day(chart, date);
    const pick = homePick(chart, reading);
    const ranked = [...reading.cats].sort((a,b) => b.score - a.score);
    const highest = ranked[0];
    const expected = ranked.find(c => c.key !== last && highest.score - c.score <= 5) || highest;
    if (last) assert.equal(pick.key, expected.key, isoDate(date));
    assert.equal(pick.tag, pick.key !== highest.key ? '오늘의 픽' : ranked[1].score === highest.score ? '공동 최고점' : '최고점');
    assert.equal(pick.copy.split(/[.?!](?: |$)/).length, 3, pick.copy);
    assert.doesNotMatch(pick.copy, /입니다|undefined/);
    if (i >= 0 && i < 31) {
      december.add(pick.copy);
      before += Number(highest.key === 'move');
      after += Number(pick.key === 'move');
    }
    last = pick.key;
  }
  assert.deepEqual([before, after, december.size], [20, 15, 31]);
});

test('한국 날짜별 기존 순서와 상세 점수, 공동 3위까지 표시', () => {
  for (let d = 15; d <= 20; d++) {
    const today = { y: 2026, m: 12, d };
    const ranks = [...myodHome({ today }).matchAll(/href="\/tti\/today\/[a-z]+\/">(.*?)<\/a>/g)]
      .map(([, html]) => Number(html.match(/data-rank="(\d)"/)?.[1] || 0));
    const scores = Array.from({length:12}, (_, i) => ttiDay(i, today).score);
    assert.deepEqual(ranks, scores.map(score => {
      const rank = 1 + scores.filter(n => n > score).length;
      return rank <= 3 ? rank : 0;
    }));
    if (d === 19) assert.equal(ranks.filter(rank => rank === 3).length, 2);
  }
});

test('판매 상품의 실제 목차마다 질문 한 개씩', () => {
  const chapters = FORTUNE_PRODUCTS.flatMap(p => p.chapters);
  assert.equal(chapters.length, 11);
  for (const { id } of chapters) assert.match(chapterQuestions[id], /\?$/);
});
