import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../src/engine/chart.js';
import { editionIds } from '../src/content/editions.js';
import { careerBook } from '../src/server/career-book.js';
import { editionBook } from '../src/server/edition-book.js';
import { editionSheets, questionSamples } from '../src/site/questions.js';
import { monthEvidence } from '../src/domain/edition-evidence.js';
import { monthGuide } from '../src/server/edition-guidance.js';
import { editionPlan } from '../src/domain/editions.js';
import { stories } from '../src/site/reading-presentation.js';
import { questionCatalog } from '../src/site/reading-catalog.js';

const sample = { calendar: 'solar', y: 1991, m: 4, d: 22, gender: 'M', time: null };
const chart = buildChart(sample);

test('강화판 7종의 판매 견본은 같은 가상 인물의 유료 본문에서 근거·행동·상황별 풀이를 가져온다', () => {
  for (const today of [{y:2026,m:12,d:30}, {y:2027,m:4,d:1}]) {
    const catalog = questionCatalog(today);
    for (const id of editionIds) {
      const { html } = id === 'career' ? careerBook(chart, sample, today) : editionBook(id, chart, sample, today);
      const [[, flow], [, note]] = editionSheets(id, today);
      const detail = questionSamples({id}, today);
      assert.ok(catalog.includes(flow) && catalog.includes(note), id);
      assert.ok(detail.includes(flow) && detail.includes(note), id);
      const passages = [...(flow + note).matchAll(/<(p|blockquote|li)\b[^>]*>([^<]+)<\/\1>/g)].map(m => m[2]);
      assert.ok(passages.length >= 5, id);
      for (const text of passages) assert.ok(html.includes(text), id + ' ' + text);
      assert.match(detail, /가상 인물 예시/);
      for (const i of [0,1,2]) {
        assert.ok(detail.includes(`aria-controls="sheet-${id}-${i}"`));
        assert.ok(detail.includes(` id="sheet-${id}-${i}"`));
      }
    }
  }
});

test('상세에서 목록 소개를 되풀이하지 않고 영문에서도 일곱 상품을 구분한다', () => {
  const copies = editionIds.map(id => stories[id]);
  for (const story of copies) {
    assert.ok(story.detail && story.detailEn);
    assert.notEqual(story.copy, story.detail);
  }
  assert.equal(new Set(copies.map(story => story.detailEn)).size, copies.length);
});

test('같은 학업운 계열이라도 실제 기여 요인과 기초·실전 중 어느 쪽을 보는지에 따라 과제가 달라진다', () => {
  const found = new Map();
  const expect = {
    정인: [/해석이 처음 갈린 조건|반례를 만들면|부분 점수가 붙는 단계|두 공식을 혼동|정의와 예시|조건을 하나 가리고/, /생략한 풀이 단계/],
    편인: [/다른 가정/, /지울 수 있는 선택지/],
    화개: [/그림으로/, /소리 내/],
  };
  for (const [y,d] of [[1975,1],[1975,3],[1976,4]]) {
    const c = buildChart({...sample, y, m:6, d, gender:'F'});
    for (const m of editionPlan('study', c, { y:2026, m:12, d:28 }).months) {
      for (const [axis, [first]] of monthEvidence('study', c, m).entries()) {
        if (!expect[first?.key] || first.value <= 0) continue;
        const { action } = monthGuide('study', c, m, axis);
        assert.match(action, expect[first.key][axis]);
        found.set(first.key+axis, action);
      }
    }
  }
  assert.equal(new Set(found.values()).size,6);
});
