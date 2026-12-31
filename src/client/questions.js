import { editions, editionIds } from '../content/editions.js';
import { editionComparison } from '../domain/edition-comparison.js';
import { fortuneProduct, hasBook, bundleExtras } from '../domain/fortune-products.js';
import { buildChart } from '../engine/chart.js';
import { todayKST } from '../engine/core.js';
import { esc } from '../site/util.js';
import { toEngine } from './profile.js';
import { track } from './analytics.js';
import { laterLabel, laterText } from '../domain/later-voice.js';
import { lifeStage } from '../domain/life-stage.js';
import { productPath } from '../site/product-path.js';

const price = id => fortuneProduct(id).price.toLocaleString('ko-KR') + '원';
const link = (id, text, hash = '') => `<a href="${productPath(id,true)}${hash}" data-question-link="${id}">${text}<b>${price(id)}</b></a>`;

export function dailyQuestions(root, chart, today) {
  for (const key of editionIds) {
    const article = root.querySelector('#reading-' + key);
    if (!article) continue;
    const e = editions[key];
    const { summary } = editionComparison(key,chart,today);
    const later = lifeStage(chart.birth, today) === 'later', name = text => later ? laterLabel(key, text) : text;
    article.insertAdjacentHTML('beforeend', `<aside class="q-next" data-question-area="${key}">
      <img src="/myod/${e.image}.webp" width="64" height="64" alt="">
      <strong>${name(e.title)}</strong><p>${esc(name(summary))}</p><b class="q-offer-price">24개월 PDF ${price(key)}</b>
      <a href="${productPath(key,true)}#report-start" data-question-link="${key}">${name(e.pair.join(' · '))} 무료 비교<span aria-hidden="true">→</span></a></aside>`);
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
  // 자동 입력 후 주문서를 견본 앞으로 옮기면 브라우저가 처음 찾은 앵커 위치가 달라진다.
  const start = root.querySelector('#report-start');
  const entering = location.hash === '#report-start' && [document.body, start].includes(document.activeElement);
  root.querySelector('.rd-sample').before(root.querySelector('.rd-check'));
  if (entering) {
    start.focus({ preventScroll: true });
    start.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}

export function personalSample(root, id, person) {
  const target = root.querySelector('[data-question-preview]');
  const today = todayKST();
  const chart = buildChart(toEngine(person));
  const compared = editionComparison(id,chart,today), {periods,dates,years} = compared;
  const later = lifeStage(chart.birth, today) === 'later';
  const name = text => later && text ? laterLabel(id, text) : text;
  // 만 65세부터는 비교 화면도 책과 같은 항목 이름을 쓰고, 직장·시험을 전제한 조언을 바꾼다.
  // 원인은 유료판의 첫 장과 같은 계산 결과다. 항목 이름만 바꾸고 조언만 생활에 맞게 고친다.
  const summary = name(compared.summary), cause = name(compared.cause);
  const advice = later ? laterText(name(compared.advice), {
    key: id, tg: compared.tg, up: compared.up, seed: chart.key, used: new Set([cause]),
  }) : compared.advice;
  const spec = editions[id];
  const scope = id === 'career' ? '절기별' : '월별';
  const contents = id === 'career' ? '지원·면접 후보일' : spec.tool;
  target.innerHTML = `<strong class="q-outlook">${esc(summary)}</strong>
    <table class="q-periods">
      <caption>${years} · ${scope} 비교</caption>
      <thead><tr><th scope="col">항목</th>${dates.map(date => `<th scope="col">${date}</th>`).join('')}</tr></thead>
      <tbody>${spec.pair.map((label,i) => `<tr><th scope="row">${esc(name(label))}</th>
        <td><b>${periods[0].scores[i]}점</b></td><td><strong>${periods[1].scores[i]}점</strong></td></tr>`).join('')}
      </tbody>
    </table>
    ${cause ? `<p>${esc(cause)}</p>` : ''}<p>${esc(advice)}</p><small>전체판 · 24개월 비교표와 ${esc(name(contents))}</small>`;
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
