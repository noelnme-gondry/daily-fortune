import { editions, editionIds } from '../content/editions.js';
import { editionMonths } from '../domain/editions.js';
import { careerMonths } from '../domain/career-score.js';
import { fortuneProduct, hasBook, bundleExtras } from '../domain/fortune-products.js';
import { buildChart } from '../engine/chart.js';
import { todayKST } from '../engine/core.js';
import { scoreBars } from '../site/score-bars.js';
import { toEngine } from './profile.js';
import { track } from './analytics.js';
import { productPath } from '../site/product-path.js';

const price = id => fortuneProduct(id).price.toLocaleString('ko-KR') + '원';
const link = (id, text, hash = '') => `<a href="${productPath(id,true)}${hash}" data-question-link="${id}">${text}<b>${price(id)}</b></a>`;

export function dailyQuestions(root) {
  for (const key of editionIds) {
    const article = root.querySelector('#reading-' + key);
    if (!article) continue;
    const e = editions[key];
    article.insertAdjacentHTML('beforeend', `<aside class="q-next" data-question-area="${key}">
      <img src="/myod/${e.image}.webp" width="64" height="64" alt="">
      <strong>${e.title}</strong><p>${e.tool} · 24개월</p>
      ${link(key, '내 흐름 먼저 보기')}</aside>`);
  }
}

export function mountSamples(root, id) {
  const buttons = [...root.querySelectorAll('[data-sample-index]')];
  const sheets = [...root.querySelectorAll('[data-sample-sheet]')];
  function show(i) {
    buttons.forEach((button, j) => button.setAttribute('aria-pressed', String(i === j)));
    sheets.forEach((sheet, j) => { sheet.hidden = i !== j; });
  }
  buttons.forEach((button, i) => button.addEventListener('click', () => {
    show(i);
    track('product_sample_read', { product_id: id, sample_reading: 'sheet_' + (i + 1) });
  }));
}

export function putReaderFirst(root) {
  root.querySelector('.rd-sample').before(root.querySelector('.rd-check'));
}

export function personalSample(root, id, person) {
  const target = root.querySelector('[data-question-preview]');
  const today = todayKST();
  const chart = buildChart(toEngine(person));
  if (id === 'career') {
    const month = careerMonths(chart, today, 1)[0];
    const note = month.move === month.rise ? '두 흐름이 같아요. 현재 역할과 새 자리의 조건을 나란히 적어 보세요.' :
      month.move > month.rise ? '옮기기 점수가 더 높아요. 관심 있는 팀에서 맡을 일을 먼저 확인해 보세요.' :
      '인정받기 점수가 더 높아요. 지금 맡은 일의 성과를 정리해 면담을 준비해 보세요.';
    target.innerHTML = `<b>이번 절기 · ${month.term}부터 ${month.end.m}월 ${month.end.d}일까지</b>
      ${scoreBars([['옮기기', month.move], ['인정받기', month.rise]])}
      <p>${note}</p><small>결제하면 이번 절기부터 24개월의 두 점수와 단계별 후보일을 볼 수 있어요.</small>`;
  } else {
    const spec = editions[id], m = editionMonths(id,chart,today,1)[0];
    const [a,b] = m.scores;
    const copy = Math.abs(a-b) < 5 ? '차이가 작아 어느 한쪽을 고르기 어려워요. 실제 일정과 여건부터 확인하세요.' : spec.focus[a>b?0:1];
    target.innerHTML = `<b>${m.label} · ${spec.title}</b>${scoreBars(spec.pair.map((name,i)=>[name,m.scores[i]]))}
      <p>${copy}</p><small>한 권에 24개월 비교표, ${spec.tool}, 4주 일정이 들어 있어요.</small>`;
  }
  track('question_preview', { product_id: id });
}

export function nextQuestion(next, order) {
  const id = order.productId;
  const owned = bundleExtras(id);
  const target = hasBook(id) ? editionIds.find(key => !owned.includes(key)) : editions[id]?.next || 'love';
  if (!target) return;
  const panel = document.createElement('div');
  panel.className = 'q-next';
  if (target === 'compatibility') next.querySelector('[data-after=compatibility]')?.remove();
  panel.innerHTML = link(target,editions[target]?.title || '우리 둘의 대화 방식은 얼마나 닮았을까?',target==='compatibility'?'#report-start':'');
  next.querySelector('h2').after(panel);
  panel.addEventListener('click', event => {
    const target = event.target.closest('[data-question-link]');
    if (target) track('next_question_click', { product_id: id, next_product: target.dataset.questionLink });
  });
}
