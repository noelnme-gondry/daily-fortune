import { BUNDLE_DISCOUNT_FROM, BUNDLE_MAX_QUANTITY, bundleId, EDITION_EXTRA, fortuneProduct, hasBook, purchasePrice } from '../domain/fortune-products.js';
import { knownOrderYear, requestedTojeongYear } from '../domain/book-edition.js';
import { updateLanguageLinks } from './language.js';

export const won = amount => `${amount.toLocaleString('ko-KR')}원`;

// 구판에 없는 연도는 현재 판매 연도나 다른 부의 연도로 보충하지 않는다.
export function bookOrderTerms(order) {
  if (!order.credits && !hasBook(order.productId)) return '';
  const year = value => knownOrderYear(value) ? `${value}년` : '연도 확인 불가';
  if (order.legacyBundle) return `토정비결 ${year(order.tojeongYear)} · 평생 사주 · 신년운세 ${year(order.targetYear)}`;
  if (!order.credits) return `3부 연간 운세 ${year(order.targetYear)} · 4부 토정비결 ${year(order.tojeongYear)}`;
  const count = Number.isInteger(order.quantity) && order.quantity > 0 ? `${order.quantity}명` : '인원 확인 불가';
  return `${count} · 연간 운세 ${year(order.targetYear)} · 토정비결 ${year(order.tojeongYear)}`;
}

// 상세에서 보고 온 강화판을 찾는 링크다. 선택과 실제 결제액은 기존 체크박스로만 바꾼다.
export function linkEditionOffer(form, extra, options) {
  const query = new URLSearchParams(location.search);
  if (query.has('fresh') || query.getAll('extra').length !== 1) return;
  const origin = query.get('extra');
  const recheck = location.hash === '#order-review' && history.state?.readingReview === true &&
    history.state.editionOrigin === origin;
  if (location.hash !== '#report-start' && !recheck) return;
  const option = options.find(field => field.value === origin);
  const note = form.querySelector('.q-extra-note');
  if (!option || !note) return;
  const edition = fortuneProduct(option.value);
  const price = fortuneProduct(bundleId([edition.id])).price;
  note.dataset.extraOffer = edition.id;
  const book = won(fortuneProduct('bundle').price);
  const guide = recheck
    ? `새로고침 후에는 운세책 한 권(${book})만 담겨요. 다음 화면에서 ${edition.name}을 다시 선택하면`
    : `운세책 단독 ${book}이에요. 다음 화면에서 ${edition.name}을 선택하면`;
  note.textContent = `${guide} +${won(EDITION_EXTRA)}, 두 권 합계 ${won(price)}이에요.`;
  form.querySelector('h2').after(note);
  const jump = document.createElement('a');
  option.id = `extra-${edition.id}`;
  jump.href = '#' + option.id;
  jump.dataset.extraJump = '';
  jump.textContent = edition.name;
  jump.setAttribute('aria-label', `${edition.name} 선택란으로 이동 (+${won(EDITION_EXTRA)})`);
  jump.addEventListener('click', event => {
    event.preventDefault();
    option.focus({ preventScroll: true });
    option.scrollIntoView({block:'center',behavior:'instant'});
  });
  // 조회 중·실패·판매 중단 때는 대상 선택란과 이동 링크가 함께 숨겨져야 한다.
  return { note, option, jump };
}

// 출처가 잘못돼도 주문서에서 직접 연도를 고르는 동작은 유지한다.
function yearSourceNote(form, field, warning) {
  const note = document.createElement('p');
  note.className = 'note';
  note.dataset.yearSource = '';
  note.id = 'book-year-note';
  field.setAttribute('aria-describedby', note.id);
  form.querySelector('h2').after(note);
  if (warning) field.closest('[data-year-options]').open = true;
  const root = form.closest('[data-fortune-product]');
  const summary = document.createElement('p');
  summary.className = 'hint';
  root.querySelector('.book-product-format')?.after(summary);
  return selected => {
    if (warning && !selected) {
      note.textContent = warning;
      summary.hidden = true;
      return;
    }
    const text = `3부 연간 운세 ${root.dataset.readingYear}년 · 4부 토정비결 ${field.value}년`;
    summary.hidden = false;
    summary.textContent = text;
    note.textContent = `${text}. 운세책은 성별과 출생 시각도 함께 봐요. 주문할 사람의 생일을 확인하고 빈칸을 채워 주세요. 시각은 ‘모름’을 선택할 수 있어요.`;
  };
}

function wireTojeongYear(form, field) {
  const query = new URLSearchParams(location.search);
  const fresh = query.has('fresh');
  const years = Array.from(field.options, option => option.value);
  const from = requestedTojeongYear(location.search, years);
  const linked = !fresh && query.has('tojeongYear');
  // 새 주문에서는 일반 주문의 주소와 방문 기록을 무시하고, 초기화 후 직접 고른 해만 이어받는다.
  const key = fresh ? 'freshTojeongChoice' : 'tojeongChoice';
  const saved = history.state?.[key];
  let choice = years.includes(saved) ? saved : null;
  const reselect = fresh && history.state?.reselectTojeongYear === true;
  const yearState = () => choice ? { [key]: choice } : reselect ? { reselectTojeongYear: true } : {};
  field.autocomplete = 'off';
  field.value = choice ?? from ?? field.querySelector('option[selected]')?.value ?? field.value;
  const warning = reselect
    ? `언어를 바꾸기 전에 고른 해를 확인할 수 없어 4부를 기본값 ${field.value}년으로 표시했어요. 주문 전에 토정비결 연도를 다시 선택해 주세요.`
    : !from && linked && '링크에서 토정비결 연도를 확인할 수 없어요. 주문 전 4부에서 원하는 해를 골라 주세요.';
  let showSource;
  const label = form.querySelector('[data-year-label]');
  const update = () => {
    label.textContent = field.value + '년';
    if (linked || choice || reselect) {
      showSource ??= yearSourceNote(form, field, !choice && warning);
      showSource(choice);
    }
  };
  update();
  const remember = () => {
    if (choice && history.state?.[key] !== choice) {
      const state = { ...history.state, ...yearState() };
      delete state.reselectTojeongYear;
      history.replaceState(state, '');
    }
    updateLanguageLinks();
  };
  field.addEventListener('change', () => {
    if (!years.includes(field.value)) return;
    choice = field.value;
    update();
    remember();
  });
  // 표지·목차에서 앵커로 이동한 직후 새로고침하면 hashchange보다 먼저 문서가 닫힐 수 있다.
  window.addEventListener('popstate', remember);
  window.addEventListener('hashchange', remember);
  return yearState;
}

// 표지와 목차는 같은 주문서로 이동한다. 1인으로 돌아올 때 각 화면의 원래 문구와 화살표를 유지한다.
function bookPriceLabels(form) {
  const root = form.closest('[data-fortune-product]');
  const price = root.querySelector('.book-product-price, [data-book-price]');
  const single = price?.textContent;
  // 월별 견본은 달을 바꿀 때만 새 링크를 만든다. 수량만 고칠 때는 기존 링크의 문구를 복원한다.
  const singleLabels = new WeakMap();
  return (quote, scope = root) => {
    const one = quote?.quantity === 1;
    const amount = quote && won(quote.total);
    if (scope === root && price) price.textContent = one ? single : quote ? `${quote.quantity}명 합계 ${amount}` : '인원을 확인해 주세요';
    for (const link of scope.querySelectorAll('[data-head-purchase], [data-start-purchase], .month-lock a[href="#report-start"], [data-sample-order]')) {
      if (!singleLabels.has(link)) singleLabels.set(link, link.firstChild.textContent);
      link.firstChild.textContent = one ? singleLabels.get(link) : quote ? `${quote.quantity}명 주문서 · ${amount}` : '인원 수정하기';
      link.toggleAttribute('data-group-quote', !one);
    }
  };
}

// 1명은 기존처럼 출생 정보를 입력하고 결제한다. 2명 이상은 수량만 고르고 바로 결제해 선택권을 받는다.
export function wireBundlePurchase(form, restoredQuantity) {
  const quantity = form.querySelector('#purchase-quantity');
  const person = form.querySelector('[data-purchase-person="a"]');
  const checkout = form.querySelector('[data-bundle-checkout]');
  const submit = form.querySelector('[data-purchase-submit]');
  const method = form.querySelector('#bundle-method');
  const year = form.querySelector('#purchase-year');
  const yearState = wireTojeongYear(form, year);
  const family = quantity.closest('details');
  const toggle = family?.querySelector('summary');
  const decrease = form.querySelector('[data-quantity-decrease]');
  const increase = form.querySelector('[data-quantity-increase]');
  const product = fortuneProduct('bundle');
  const price = () => purchasePrice(product, quantity.valueAsNumber);
  const many = () => price()?.quantity > 1;
  const total = form.querySelector('[data-quantity-price]');
  const saving = form.querySelector('[data-quantity-saving]');
  const offer = purchasePrice(product, BUNDLE_DISCOUNT_FROM);
  const showBookPrice = bookPriceLabels(form);
  // 첫 진입에서만 경로의 기본값을 쓴다. 가족 2명 그대로 주문서로 이동해도 견적을 유지한다.
  let group = restoredQuantity > 1 ? { quantity: restoredQuantity, closed: false } :
    history.state?.bookGroup ?? (location.hash === '#family' ? { quantity: 2, closed: false } : null);
  const twoPeople = form.querySelector('[data-family-quote]');
  let personEdited = false;
  person.addEventListener('input', () => { personEdited = true; });
  // 같은 문서에서 해시만 바뀌거나 방문 기록을 이동해도 수량을 덮어쓰지 않는다.
  function openFamilyQuote(event) {
    event.preventDefault();
    if (locked || form.hidden || form.inert || submit.disabled) return;
    const hasDetails = personEdited || person.querySelector('#a-y').value || person.querySelector('#a-name').value;
    if (quantity.value !== '2' && (hasDetails || quantity.value !== '1') &&
        !window.confirm('두 사람의 선택권 견적으로 바꿀까요? 한 사람 주문에 입력한 정보는 그대로 두고, 결제 후 두 사람을 등록해요.')) return;
    if (family) family.open = true;
    quantity.value = '2';
    quantity.dispatchEvent(new window.Event('input', { bubbles: true }));
    quantity.focus({ preventScroll: true });
    keepQuantityVisible();
  }
  twoPeople.addEventListener('click', openFamilyQuote);
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target) return;
    const url = new URL(link.href);
    if (url.origin === location.origin && url.pathname === location.pathname && url.search === location.search && url.hash === '#family') {
      openFamilyQuote(event);
    }
  });
  const orderState = () => ({ ...yearState(), ...(group && { bookGroup: group }) });
  function rememberGroup() {
    const count = price()?.quantity ?? null;
    group = { quantity: count, closed: count === 1 && family?.open === false };
    history.replaceState({ ...history.state, ...orderState() }, '');
  }
  function restoreGroup() {
    if (locked) return;
    const count = group ? purchasePrice(product, group.quantity ?? null)?.quantity : 1;
    quantity.value = count ? String(count) : '';
    if (family) family.open = count !== 1 || group?.closed === false;
    update();
  }
  let locked;
  toggle?.addEventListener('click', event => {
    if (locked) event.preventDefault();
  });
  family?.addEventListener('toggle', () => {
    if (locked) { family.open = true; return; }
    if (!family.open) {
      quantity.value = '1';
      quantity.dispatchEvent(new window.Event('input', { bubbles: true }));
    } else if (group?.closed) rememberGroup();
  });
  function setLocked(quote) {
    if (quote) {
      locked = { quantity: String(quote.quantity), year: year.value };
      if (family) family.open = true;
      toggle?.setAttribute('aria-disabled','true');
    } else {
      if (locked) {
        quantity.value = locked.quantity;
        year.value = locked.year;
      }
      locked = null;
      toggle?.removeAttribute('aria-disabled');
    }
    year.disabled = quantity.disabled = Boolean(locked);
    update();
  }
  function update() {
    if (locked) quantity.value = locked.quantity;
    const quote = price();
    showBookPrice(quote);
    const credits = quote?.quantity > 1;
    person.hidden = credits;
    checkout.hidden = !credits;
    twoPeople.disabled = Boolean(locked);
    twoPeople.hidden = quote?.quantity === 2;
    decrease.disabled = Boolean(locked) || !(quantity.valueAsNumber > 1);
    increase.disabled = Boolean(locked) || quantity.valueAsNumber >= BUNDLE_MAX_QUANTITY;
    total.textContent = quote
      ? `${quote.quantity}명 × ${won(quote.unit)}${quote.discount ? ' (' + quote.discount + '% 할인)' : ''} = ${won(quote.total)}`
      : `${quantity.value === '' ? '인원을 확인할 수 없어요. ' : ''}구매 수량은 1~${BUNDLE_MAX_QUANTITY}명 사이의 정수로 입력해 주세요.`;
    const cheaper = credits && offer && quote.quantity < offer.quantity && offer.total < quote.total;
    saving.hidden = !cheaper;
    saving.textContent = cheaper
      ? `${offer.quantity}명을 선택하면 전체 ${offer.discount}% 할인으로 총 ${won(offer.total)}에 구매할 수 있어요. 지금 고른 ${quote.quantity}명보다 ${won(quote.total - offer.total)} 저렴해요.`
      : '';
    if (credits) checkout.querySelector('[data-bundle-credits-note]').textContent = `결제하면 선택권 ${quote.quantity}개가 생겨요. 한 사람을 등록할 때마다 선택권이 1개씩 줄어듭니다.`;
    submit.textContent = !quote ? '구매 수량 확인' : credits ? `동의하고 ${won(quote.total)} 결제하기` : `${won(quote.total)} · 주문 내용 확인`;
  }
  // 1인 입력란이 접히거나 다시 열릴 때 수량과 합계가 고정 메뉴 뒤로 밀릴 수 있다.
  let pendingFrame;
  function keepQuantityVisible() {
    if (pendingFrame || locked) return;
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = null;
      if (locked || !quantity.getClientRects().length) return;
      const active = document.activeElement;
      if (active !== document.body && !quantity.parentElement.contains(active)) return;
      const amount = total.hidden ? form.querySelector('[data-purchase-error]') : total;
      const covered = el => {
        const rect = el.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        return [rect.top + 1, rect.bottom - 1].some(y => !el.contains(document.elementFromPoint(x, y)));
      };
      if ([decrease, quantity, increase, amount].some(covered)) {
        quantity.closest('.field').scrollIntoView({block:'center', behavior:'instant'});
      }
    });
  }
  quantity.addEventListener('input', event => {
    if (!locked) rememberGroup();
    update();
    if (event.isTrusted) keepQuantityVisible();
  });
  for (const [button, delta] of [[decrease, -1], [increase, 1]]) {
    button.addEventListener('click', event => {
      if (locked) return;
      const keyboard = event.detail === 0 && document.activeElement === button;
      const value = quantity.valueAsNumber || 0;
      const next = delta > 0 ? Math.floor(value) + 1 : Math.ceil(value) - 1;
      quantity.value = String(Math.min(BUNDLE_MAX_QUANTITY, Math.max(1, next)));
      quantity.dispatchEvent(new window.Event('input', { bubbles: true }));
      if (keyboard && button.disabled) quantity.focus({preventScroll:true});
      if (event.isTrusted) keepQuantityVisible();
    });
  }
  restoreGroup();
  window.addEventListener('pageshow', event => {
    if (event.persisted) restoreGroup();
  });
  // 같은 문서의 앵커를 오가도 주문서는 하나다. 이전 방문 항목의 수량으로 되돌리지 않는다.
  function syncOrderEntry() {
    const prior = history.state?.bookGroup;
    if (group && !locked && (prior?.quantity !== group.quantity || prior?.closed !== group.closed)) {
      history.replaceState({ ...history.state, ...orderState() }, '');
    }
  }
  syncOrderEntry();
  window.addEventListener('popstate', syncOrderEntry);
  window.addEventListener('hashchange', syncOrderEntry);
  const labelPreview = scope => showBookPrice(price(), scope);
  return { quantity, price, many, method, total, submit, year, setLocked, orderState, keepQuantityVisible, labelPreview };
}
