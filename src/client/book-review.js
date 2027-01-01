import { bundleId, EDITION_EXTRA, fortuneProduct } from '../domain/fortune-products.js';
import { editions } from '../content/editions.js';
import { studentEdition } from '../content/student-editions.js';
import { laterLabel } from '../domain/later-voice.js';
import { lifeStage } from '../domain/life-stage.js';
import { solarOfLunar } from '../engine/calendar.js';
import { todayKST } from '../engine/core.js';
import T from '../content/text.js';
import { track } from './analytics.js';
import { won } from './bundle-purchase.js';

// 관심 분야는 미리보기만 정한다. 합계에는 사용자가 직접 체크한 책만 반영한다.
export function bookSample(root, review, origin) {
  const panel = review.querySelector('[data-preview-options]');
  const hint = panel.querySelector('.hint');
  const button = panel.querySelector('[data-preview-request]');
  const summary = panel.querySelector('[data-preview-summary]');
  const fieldKey = field => field?.dataset.bookField.replace('annual-', '');
  const linked = root.querySelector('[data-book-field][data-book-month]');
  const handed = fieldKey(root.querySelector('[data-book-field][aria-pressed=true]')) ||
    root.querySelector('.book-from-today')?.dataset.bookDefault?.replace('annual-', '');
  let area, observer;
  const lunar = root.querySelector('[data-lunar-entry]');
  if (lunar?.firstElementChild) {
    const first = document.createElement('details');
    first.className = 'lunar-review';
    first.innerHTML = '<summary>4부 토정비결 · 음력 1월 견본 보기</summary>';
    first.addEventListener('toggle', () => {
      if (first.open && lunar.firstElementChild) first.replaceChildren(first.querySelector('summary'), lunar.firstElementChild.cloneNode(true));
    });
    root.querySelector('#purchase-year').addEventListener('change', () => {
      first.open = false;
      first.hidden = !lunar.firstElementChild;
      first.replaceChildren(first.querySelector('summary'));
    });
    review.querySelector('[data-purchase-details]').after(first);
    first.after(panel);
  } else review.querySelector('[data-purchase-details]').after(panel);
  function select(key, month) {
    if (!Object.hasOwn(T.catName, key)) return;
    area = key;
    const name = T.catName[key];
    panel.querySelector('summary').textContent = month
      ? `${month}월 ${name} 선택 · 최고점인 달 무료로 보기`
      : `${root.dataset.readingYear}년 ${name} 한 쪽 무료로 보기`;
    hint.textContent = `운세책 3부에서 ${name}이 가장 높은 달을 찾아요. 동의하면 출생 정보를 서버로 보내요.`;
    button.textContent = `정보 처리에 동의하고 ${name} 보기`;
  }
  select(origin || handed || 'career', !origin && linked?.dataset.bookMonth);
  root.addEventListener('click', event => {
    if (!review.hidden) return;
    const field = event.target.closest('[data-book-field]');
    if (field) select(fieldKey(field), field.dataset.bookMonth);
    const reader = event.target.closest('.edition-months');
    if (reader && event.target.closest('button, .month-lock a')) {
      const active = root.querySelector('[data-book-field][aria-pressed=true]');
      if (active) select(fieldKey(active), reader.querySelector('[data-month][aria-pressed=true]')?.dataset.month);
    }
  });
  // 다른 사람을 선택하면 앞서 온 달을 주문 확인에 남기지 않는다.
  const resetMonth = () => {
    if (linked) delete linked.dataset.bookMonth;
    select(area);
  };
  root.querySelector('[data-purchase-person=a]')?.addEventListener('input', resetMonth);
  document.addEventListener('profile-selected', resetMonth);
  document.addEventListener('profiles-changed', resetMonth);
  return {
    get area() { return area; },
    reset() {
      observer?.disconnect();
      summary.classList.remove('m-excerpt');
      button.hidden = false;
      hint.hidden = false;
    },
    show(excerpt) {
      if (excerpt) {
        const frame = document.createElement('iframe');
        frame.title = `내 운세책 3부 · ${T.catName[area]} 미리보기`;
        frame.setAttribute('sandbox', 'allow-same-origin');
        frame.addEventListener('load', () => {
          const body = frame.contentDocument?.body;
          if (!frame.isConnected || !body) return;
          observer?.disconnect();
          observer = new window.ResizeObserver(() => {
            if (frame.isConnected) frame.style.height = Math.ceil(body.getBoundingClientRect().height) + 2 + 'px';
          });
          observer.observe(body);
        });
        frame.srcdoc = excerpt;
        summary.classList.add('m-excerpt');
        summary.replaceChildren(frame);
      }
      button.hidden = true;
      hint.hidden = true;
      summary.tabIndex = -1;
      summary.focus({ preventScroll: true });
    },
  };
}

// 주문 대상이 정해지면 나이별 안내 예시를 실제로 받는 판본의 질문으로 바꾼다.
function editionStage(person, today) {
  const birth = person.calendar === 'lunar' ? solarOfLunar(person.y, person.m, person.d, person.leap) : person;
  return lifeStage(birth, today);
}
export function editionQuestionsFor(person, today = todayKST()) {
  const stage = editionStage(person, today);
  return id => {
    if (stage === 'student') return studentEdition(id).title;
    const title = editions[id].title;
    return stage === 'later' ? laterLabel(id, title) : title;
  };
}

export function featureEdition(extra, options, origin) {
  const list = extra.querySelector('.q-extra-list');
  const rows = options.map(option => option.closest('.q-extra-row'));
  const more = document.createElement('details');
  more.dataset.moreEditions = '';
  const heading = document.createElement('summary');
  heading.textContent = `다른 ${rows.length - 1}개 분야 보기 · 권당 +${won(EDITION_EXTRA)}`;
  extra.querySelector('p').hidden = true;
  list.before(more);
  more.append(heading, list);
  if (origin) {
    extra.querySelector('legend').replaceChildren(origin.jump);
    origin.option.closest('.q-extra-row').querySelector('b').textContent = '24개월 비교';
    origin.option.setAttribute('aria-label', origin.jump.textContent + ' 함께 담기');
  } else {
    extra.querySelector('legend').textContent = '선택 추가 · 24개월 강화판 PDF';
  }
  // 검토 단계에 다시 들어올 때, 마지막으로 본 분야만 먼저 배치한다. 선택값은 매번 초기화한다.
  return (area, person) => {
    const today = todayKST();
    const stage = editionStage(person, today);
    const question = editionQuestionsFor(person, today);
    for (const input of options) {
      const label = input.closest('label').querySelector('span');
      const line = document.createElement('small');
      line.textContent = question(input.value);
      const spec = stage === 'student' ? studentEdition(input.value) : editions[input.value];
      const tool = input.value === 'career' && !spec.student ? '지원·면접 후보일' : spec.tool;
      const detail = document.createElement('small');
      const overlap = spec.axes && !spec.student ? `같은 달의 ${spec.pair.join('·')} 점수는 기본 책과 같아요. ` : '';
      const text = overlap + '24개월 비교 · ' + tool + (spec.fields ? ' · 직접 입력은 웹에서만' : '');
      detail.textContent = stage === 'later' ? laterLabel(input.value, text) : text;
      label.replaceChildren(label.querySelector('b'), line, detail);
    }
    const option = origin?.option || options.find(field => field.value === area) || options[0];
    const featured = option.closest('.q-extra-row');
    for (const row of rows) row.classList.toggle('q-featured', row === featured);
    more.before(featured);
    list.replaceChildren(...rows.filter(row => row !== featured));
  };
}

export function editionChoices(extra, review, options, changed) {
  const pay = review.querySelector('[data-purchase-pay]');
  const price = review.querySelector('.m-payment-price');
  const selected = review.querySelector('[data-selected-books]');
  const total = extra.querySelector('[data-edition-total]');
  const more = extra.querySelector('[data-more-editions]');
  const base = won(fortuneProduct('bundle').price);
  function render() {
    const keys = options.filter(option => option.checked).map(option => option.value);
    const product = fortuneProduct(bundleId(keys));
    const amount = won(product.price);
    review.querySelector('#purchase-title').textContent = product.name;
    review.querySelector('[data-order-name]').textContent = product.name;
    review.querySelector('[data-order-price]').textContent = amount;
    if (price) price.textContent = `PDF ${keys.length + 1}권 · ${amount} 1회 결제`;
    selected.hidden = keys.length < 2;
    selected.textContent = keys.length > 1 ? keys.map(id => editions[id].name.replace(/ 강화판$/, '')).join(' · ') : '';
    total.textContent = keys.length
      ? `운세책 ${base} + 강화판 ${keys.length}권 ${won(keys.length * EDITION_EXTRA)} = 총 ${amount}`
      : `운세책만 구매 · 총 ${base}`;
    pay.textContent = `동의하고 ${amount} 결제하기`;
    return product.id;
  }
  extra.addEventListener('change', ({ target }) => {
    if (!options.includes(target) || extra.disabled) return;
    changed(render());
    track('edition_extra_change', { product_id: target.value, selected: target.checked ? 'yes' : 'no' });
  });
  return function reset(visible, restored = []) {
    for (const option of options) option.checked = restored.includes(option.value);
    if (more) more.open = options.some(option => option.checked && more.contains(option));
    if (visible) track('edition_extra_view', { product_id: 'bundle' });
    return render();
  };
}
