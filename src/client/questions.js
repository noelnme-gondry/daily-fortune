import { studentEdition } from '../content/student-editions.js';
import { editions, editionIds } from '../content/editions.js';
import { editionComparison } from '../domain/edition-comparison.js';
import { fortuneProduct, hasBook, bundleExtras } from '../domain/fortune-products.js';
import { buildChart } from '../engine/chart.js';
import { todayKST } from '../engine/core.js';
import { esc } from '../site/util.js';
import { sameProfile, toEngine } from './profile.js';
import { readForm } from './birth-form.js';
import { requestComparison, takeComparison } from './comparison-request.js';
import { mountComparisonSave } from './comparison-save.js';
import { worksheet } from '../domain/editions.js';
import { track } from './analytics.js';
import { laterLabel, laterText } from '../domain/later-voice.js';
import { lifeStage } from '../domain/life-stage.js';
import { productPath } from '../site/product-path.js';

const price = id => fortuneProduct(id).price.toLocaleString('ko-KR') + '원';
const link = (id, text, hash = '') => `<a href="${productPath(id,true)}${hash}" data-question-link="${id}">${text}<b>${price(id)}</b></a>`;

export function dailyQuestions(root, chart, today, person) {
  const stage = lifeStage(chart.birth, today);
  for (const key of editionIds) {
    const article = root.querySelector('#reading-' + key);
    if (!article) continue;
    const e = stage === 'student' ? studentEdition(key) : editions[key];
    const name = text => stage === 'later' ? laterLabel(key, text) : text;
    // 실제 무료 표의 첫 행만 보여 준다. 직장운은 달력 월 대신 절기 시작일이 기준이다.
    const { periods, dates } = editionComparison(key, chart, today);
    const trend = dates.map((date, i) => date + ' ' + periods[i].scores[0] + '점').join(' → ');
    article.insertAdjacentHTML('afterbegin', `<aside data-question-area="${key}">
      <a href="${productPath(key,true)}#report-start" data-question-link="${key}">
        <span>${esc(name(e.title))}</span><b>무료 비교 <span aria-hidden="true">→</span></b>
        <small>${esc(name(e.pair[0]))} · ${esc(trend)}</small>
      </a></aside>`);
    if (person) requestComparison(article.querySelector('[data-question-link]'), key, person);
  }
}

// 견본은 실제 판본의 가상 인물이다. 대상을 다시 고를 때는 기존 탭과 선택 상태를 복원한다.
const examples = new WeakMap();
function selectSamples(root, id, stage) {
  const states = examples.get(root);
  if (!states) return;
  const next = states[stage];
  states.picker.value = stage;
  if (states.current !== next) {
    states.current.replaceWith(next);
    states.current = next;
  }
  const spec = stage === 'student' ? studentEdition(id) : editions[id];
  const name = text => stage === 'later' ? laterLabel(id, text) : text;
  if (states.title) states.title.textContent = name(spec.title);
  if (states.intro) {
    if (spec.student) states.intro.textContent = '학생판은 ' + spec.pair.join(' · ') + ' 두 항목을 24개월 동안 비교해요. ' + (spec.guide ?? '함께 활동할 친구나 선생님에게 무엇을 물어볼지 살펴보세요.');
    else if (stage === 'later') states.intro.textContent = name(spec.pair.join(' · ') + ' 두 항목을 24개월간 비교해요. 함께 보는 내용은 ‘' + (id === 'career' ? '문의·방문 후보일' : spec.tool) + '’이에요.');
    else states.intro.replaceChildren(...states.original);
  }
  if (states.fine) states.fine.textContent = spec.student
    ? '이번 절기부터 24개 구간을 봐요. 활동을 고를 때는 학교 일정과 준비할 시간을 먼저 확인하세요.'
    : stage === 'later' ? '이번 절기부터 24개 구간의 흐름을 비교해요. 실제 약속과 생활 여건을 먼저 확인하세요.' : states.note;
}

export function mountSamples(root, id) {
  const student = root.querySelector('[data-student-samples]')?.content.firstElementChild;
  const later = root.querySelector('[data-later-samples]')?.content.firstElementChild;
  const picker = root.querySelector('[data-sample-stage]');
  if (student && later && picker) {
    const adult = root.querySelector('.q-example');
    const intro = root.querySelector('.rd-intro > p');
    const fine = id === 'career' && root.querySelector('.rd-sample .q-fine');
    examples.set(root, { adult, student, later, picker, current: adult, title: root.querySelector('[data-question-title]'),
      intro, original: intro && [...intro.childNodes], fine, note: fine?.textContent });
    picker.addEventListener('change', () => selectSamples(root, id, picker.value));
    root.querySelector('#purchase-form')?.addEventListener('preview-refresh', () => selectSamples(root, id, 'adult'));
    bindSamples(student, id);
    bindSamples(later, id);
  }
  bindSamples(root, id);
}

function bindExercise(exercise) {
  if (!exercise) return;
  const stage = exercise.dataset.exercise;
  const spec = stage === 'student' ? studentEdition('move') : editions.move;
  const inputs = [...exercise.querySelectorAll('input')];
  const labels = exercise.querySelectorAll('b');
  function render() {
    const values = inputs.map((input, i) => {
      const amount = Number(input.value);
      labels[i].textContent = amount.toLocaleString('ko-KR') + spec.units[i];
      input.setAttribute('aria-valuetext', labels[i].textContent);
      return amount;
    });
    const result = worksheet('move', values, null, spec)?.join(' · ') || '가상 값을 확인해 주세요.';
    exercise.querySelector('output').textContent = stage === 'later' ? laterLabel('move', result) : result;
  }
  exercise.addEventListener('input', render);
  render();
}

function bindSamples(root, id) {
  bindExercise(root.querySelector('[data-exercise]'));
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

export function openRequestedComparison(root, id, person) {
  const form = root.querySelector('#purchase-form');
  if (!takeComparison(id, person) || !sameProfile(readForm(form, 'a'), person)) return;
  const panel = document.createElement('div');
  panel.className = 'q-personal';
  panel.dataset.initialComparison = '';
  const submit = form.querySelector('[data-purchase-submit]');
  const original = submit.textContent;
  const hint = form.querySelector('.score-privacy');
  const steps = form.querySelectorAll('.rd-step li');
  const showStep = current => steps.forEach((step, i) => {
    if (i === current) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
  });
  const stop = new AbortController();
  const remove = () => {
    stop.abort();
    panel.remove();
    showStep(0);
    if (hint) hint.hidden = false;
    submit.textContent = original;
  };
  showStep(1);
  if (hint) hint.hidden = true;
  submit.before(panel);
  submit.textContent = '24개월 PDF ' + price(id) + ' · 주문 내용 확인';
  for (const event of ['input', 'change', 'preview-refresh', 'submit']) form.addEventListener(event, remove, { signal: stop.signal });
  for (const event of ['profile-selected', 'profiles-changed']) document.addEventListener(event, remove, { signal: stop.signal });
  window.addEventListener('pagehide', remove, { signal: stop.signal });
  personalSample(root, id, person, panel);
}

export function personalSample(root, id, person, target = root.querySelector('[data-question-preview]')) {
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
  const spec = lifeStage(chart.birth, today) === 'student' ? studentEdition(id) : editions[id];
  selectSamples(root, id, spec.student ? 'student' : later ? 'later' : 'adult');
  const scope = id === 'career' ? '절기별' : '월별';
  const contents = id === 'career' && !spec.student ? '지원·면접 후보일' : spec.tool;
  target.innerHTML = `<strong class="q-outlook">${esc(summary)}</strong>
    <table class="q-periods">
      <caption>${years} · ${scope} 무료 비교</caption>
      <thead><tr><th scope="col">항목</th>${dates.map(date => `<th scope="col">${date}</th>`).join('')}</tr></thead>
      <tbody>${spec.pair.map((label,i) => `<tr><th scope="row">${esc(name(label))}</th>
        <td><b>${periods[0].scores[i]}점</b></td><td><strong>${periods[1].scores[i]}점</strong></td></tr>`).join('')}
      </tbody>
    </table>
    ${cause ? `<p>${esc(cause)}</p>` : ''}<p>${esc(advice)}</p><small>전체판 · 24개월 비교표와 ${esc(name(contents))}</small>`;
  if (target.isConnected) {
    mountComparisonSave(target, id, person);
    if (target.hasAttribute('data-initial-comparison') || !root.querySelector('[data-initial-comparison]')) track('question_preview', { product_id: id });
  }
}

export function nextQuestion(next, order, reading) {
  const id = order.productId;
  const owned = bundleExtras(id);
  const target = hasBook(id) ? editionIds.find(key => !owned.includes(key)) : editions[id]?.next || 'love';
  if (!target) return;
  const panel = document.createElement('div');
  panel.className = 'q-next';
  if (target === 'compatibility') next.querySelector('[data-after=compatibility]')?.remove();
  const question = editions[target] && reading?.hasAttribute('data-student') ? studentEdition(target).title : editions[target]?.title;
  panel.innerHTML = link(target,question || '우리 둘의 대화 방식은 얼마나 닮았을까?',target==='compatibility'?'#report-start':'');
  next.querySelector('h2').after(panel);
  panel.addEventListener('click', event => {
    const target = event.target.closest('[data-question-link]');
    if (target) track('next_question_click', { product_id: id, next_product: target.dataset.questionLink });
  });
}
