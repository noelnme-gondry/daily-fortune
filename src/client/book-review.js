import { bundleId, EDITION_EXTRA, fortuneProduct } from '../domain/fortune-products.js';
import { editions } from '../content/editions.js';
import T from '../content/text.js';
import { track } from './analytics.js';
import { won } from './bundle-purchase.js';

// 관심 분야는 미리보기만 정한다. 합계에는 사용자가 직접 체크한 책만 반영한다.
export function bookSample(root, review, origin) {
  const panel = review.querySelector('[data-preview-options]');
  const hint = panel.querySelector('.hint');
  const button = panel.querySelector('[data-preview-request]');
  const summary = panel.querySelector('[data-preview-summary]');
  const handed = root.querySelector('.book-from-today')?.dataset.bookDefault?.replace('annual-', '');
  let area, observer;
  function select(key) {
    if (!Object.hasOwn(T.catName, key)) return;
    area = key;
    const name = T.catName[key];
    panel.querySelector('summary').textContent = `${root.dataset.readingYear}년 ${name} 한 쪽 무료로 보기`;
    hint.textContent = `운세책 3부에서 ${name}이 가장 높은 달을 찾아요. 동의하면 출생 정보를 서버로 보내요.`;
    button.textContent = `정보 처리에 동의하고 ${name} 보기`;
  }
  select(origin || handed || 'career');
  root.addEventListener('click', event => {
    const field = event.target.closest('[data-book-field]');
    if (field && review.hidden) select(field.dataset.bookField.replace('annual-', ''));
  });
  review.querySelector('[data-purchase-details]').after(panel);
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

export function featureEdition(extra, option, jump) {
  const list = extra.querySelector('.q-extra-list');
  const row = option.closest('.q-extra-row');
  const more = document.createElement('details');
  more.dataset.moreEditions = '';
  const heading = document.createElement('summary');
  heading.textContent = `다른 ${list.children.length - 1}개 분야 보기 · 권당 +${won(EDITION_EXTRA)}`;
  extra.querySelector('legend').replaceChildren(jump);
  extra.querySelector('p').hidden = true;
  row.classList.add('q-featured');
  row.querySelector('b').textContent = '24개월 비교';
  option.setAttribute('aria-label', jump.textContent + ' 함께 담기');
  list.before(row, more);
  more.append(heading, list);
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
  return function reset(visible) {
    if (more) more.open = false;
    for (const option of options) option.checked = false;
    if (visible) track('edition_extra_view', { product_id: 'bundle' });
    return render();
  };
}
