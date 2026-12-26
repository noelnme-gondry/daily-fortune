import { isEdition } from '../content/editions.js';
import { birthTimesFor } from '../engine/chart.js';
import { resolveBirthTime } from '../domain/birth-time.js';
import { todayKST } from '../engine/core.js';
import { track } from './analytics.js';
import { wireProductSamples } from './product-samples.js';
import { myodEnabled } from '../domain/design-experiment.js';
import { wireBundlePurchase, won } from './bundle-purchase.js';
import { mountCredits } from './bundle-credits.js';
import { mountSamples, personalSample, putReaderFirst, nextQuestion } from './questions.js';
import { mountReadingCatalog } from './reading-catalog.js';
import { mountWorksheet } from './edition-reader.js';
import { LEGACY_BUNDLE_READINGS, fortuneProduct, bundleId, bundleExtras, isQuestionProduct, EDITION_EXTRA } from '../domain/fortune-products.js';
import { birthDateError } from '../domain/birth-input.js';
import { readForm, fillForm, wireBirthForm, syncTime, check } from './birth-form.js';
import { listPeople, profileLabel, sessionLoad, sessionSave, load, withProfileReference } from './profile.js';
import { esc } from '../site/util.js';
import { NICEPAY_PAYMENT_METHODS } from '../domain/payment-methods.js';
import { trackCommerceStep, trackPurchase, trackCheckoutError } from './purchase-analytics.js';
import { requestWithRecovery } from './payment-window.js';
import { rememberPurchase } from './book-popup.js';
import T from '../content/text.js';

const $ = s => document.querySelector(s);
async function api(path, body, signal) {
  const response = await fetch(`/api/commerce${path}`, { credentials: 'same-origin', signal, ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.message || '요청을 처리하지 못했습니다. 다시 시도해 주세요.'), { status: response.status });
  return data;
}
const error = message => { const el = $('[data-purchase-error]'); el.textContent = message; el.hidden = !message; };
// 입력 오류는 그 사람의 입력칸 바로 아래에, 결제 오류는 원래 자리에 보여 준다.
let errorHome;
function placeError(panel) {
  const el = $('[data-purchase-error]');
  errorHome ??= el.previousElementSibling;
  if (panel) panel.querySelector('summary').after(el); else errorHome.after(el);
}
const errorCode = e => e.status >= 500 ? 'http_5xx' : e.status >= 400 ? 'http_4xx' : 'request_failed';
let sdkPromise;
function nicepaySdk() {
  if (window.AUTHNICE) return Promise.resolve(window.AUTHNICE);
  if (!sdkPromise) sdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = 'https://pay.nicepay.co.kr/v1/js/';
    const timeout = setTimeout(() => { script.remove(); sdkPromise = null; reject(new Error('나이스페이를 불러오지 못했습니다. 다시 시도해 주세요.')); }, 15000);
    script.onload = () => { clearTimeout(timeout); if (window.AUTHNICE) resolve(window.AUTHNICE); else { sdkPromise = null; reject(new Error('나이스페이를 불러오지 못했습니다.')); } };
    script.onerror = () => { clearTimeout(timeout); script.remove(); sdkPromise = null; reject(new Error('나이스페이 연결을 확인한 뒤 다시 시도해 주세요.')); };
    document.head.append(script);
  });
  return sdkPromise;
}
async function readPaymentConfig() {
  const result = await api('/config', undefined, AbortSignal.timeout(10000));
  if (typeof result?.enabled !== 'boolean' || (result.enabled && !Array.isArray(result.methods))) {
    throw new Error('결제수단 응답 오류');
  }
  const methods = result.enabled ? result.methods : [];
  return { ...result, methods, enabled: NICEPAY_PAYMENT_METHODS.some(m => methods.includes(m.id)) };
}
function fillPaymentMethods(select, config) {
  const methods = NICEPAY_PAYMENT_METHODS.filter(m => config.methods?.includes(m.id));
  select.innerHTML = methods.length ? methods.map(m => `<option value="${m.id}">${m.label}</option>`).join('') : '<option value="">결제 준비 중</option>';
  select.disabled = !config.enabled || !methods.length;
}
async function payOrder(id, method, productId, quantity = 1) {
  let stage = 'sdk_load';
  try {
    const sdk = await nicepaySdk();
    stage = 'payment_prepare';
    const payment = await api(`/orders/${encodeURIComponent(id)}/payment`, { method });
    stage = 'payment_window';
    trackCommerceStep('add_payment_info', productId, method, quantity);
    // SDK에 결제수단을 넘긴 시점이다. 결제창 표시 성공이나 승인으로 간주하지 않는다.
    return await requestWithRecovery(sdk, payment,
      () => api(`/orders/${encodeURIComponent(id)}`, undefined, AbortSignal.timeout(10000)),
      code => trackCheckoutError(productId, stage, code), error);
  } catch (e) {
    trackCheckoutError(productId, stage, errorCode(e));
    throw e;
  }
}
async function mountProduct(root) {
  const id = root.dataset.fortuneProduct;
  const pair = id === 'compatibility';
  const detail = root.classList.contains('rd-page');
  const question = isEdition(id);
  if (question) mountSamples(root, id);
  const extra = root.querySelector('[data-edition-options]');
  const options = Array.from(root.querySelectorAll('[data-edition-extra]'));
  const slots = pair ? ['a', 'b'] : ['a'];
  const form = $('#purchase-form'), review = $('[data-purchase-review]');
  const pay = $('[data-purchase-pay]'), preview = $('[data-preview-request]'), summary = $('[data-preview-summary]');
  const careerPreview = id === 'bundle' && myodEnabled();
  const previewOptions = $('[data-preview-options]');
  const status = $('[data-purchase-status]');
  let excerptObserver, previewRequest;
  // 일일 운세에서 이어 온 분야나 목차에서 마지막으로 고른 분야로 한 쪽을 보여 준다.
  let previewArea = 'career';
  function labelPreview() {
    const name = T.catName[previewArea];
    previewOptions.querySelector('summary').textContent = `${root.dataset.readingYear}년 ${name} 한 쪽 무료로 보기`;
    previewOptions.querySelector('.hint').textContent = `${name}이 가장 높은 달을 찾기 위해 출생 정보를 서버에서 처리해요.`;
    preview.textContent = `정보 처리에 동의하고 ${name} 보기`;
  }
  if (careerPreview) {
    review.classList.add('m-payment');
    const heading = document.createElement('header');
    heading.className = 'm-payment-head';
    heading.append($('#purchase-title'), $('[data-purchase-edit]'));
    review.insertBefore(heading, review.querySelector('.book-delivery'));
    review.append(previewOptions);
    labelPreview();
    form.querySelector('h2').textContent = '내 운세책 주문';
    const quantityNote = form.querySelector('#purchase-discount');
    const bulkDetails = document.createElement('details');
    bulkDetails.className = 'm-bulk-note';
    bulkDetails.innerHTML = '<summary>여러 명 구매 · 할인 안내</summary>';
    quantityNote.after(bulkDetails);
    bulkDetails.append(quantityNote);
    const field = form.querySelector('#purchase-quantity').closest('.field');
    const group = document.createElement('details');
    group.className = 'order-group';
    group.innerHTML = '<summary>가족 것까지 함께 주문하기</summary>';
    form.querySelector('[data-bundle-checkout]').before(group);
    group.append(field);
    group.addEventListener('toggle', () => {
      if (!group.open && !busy) {
        const input = field.querySelector('input');
        input.value = '1';
        input.dispatchEvent(new window.Event('input',{bubbles:true}));
      }
    });
    // 결제가 끝난 화면의 '가족 운세책 만들기'에서 오면 두 명으로 열어 둔다.
    if (location.hash === '#family') {
      group.open = true;
      field.querySelector('input').value = '2';
      $('#report-start').scrollIntoView({ block: 'start' });
    }
    form.querySelector('#purchase-year').closest('.field').nextElementSibling.textContent = `이 선택은 4부 토정비결에만 적용돼요. 일곱 분야를 담은 3부는 ${root.dataset.readingYear}년 기준이에요.`;
    const price = document.createElement('strong');
    price.className = 'm-payment-price';
    price.textContent = `PDF · ${won(fortuneProduct(id).price)} 1회 결제`;
    heading.querySelector('h2').after(price);
  }
  const method = $('#purchase-method');
  const bulk = id === 'bundle' ? wireBundlePurchase(form) : null;
  if (bulk) bulk.quantity.addEventListener('input', update);
  let people = [], confirmed = null, busy = false, started = false;
  let config = { enabled: false };
  const picker = slot => form.querySelector(`[data-profile-picker="${slot}"]`);
  const panel = slot => form.querySelector(`[data-purchase-person="${slot}"]`);
  const slotName = slot => pair ? (slot === 'a' ? '나' : '상대') : '구매 대상';
  trackCommerceStep('view_item', id);
  wireProductSamples(root);
  if (pair) root.querySelector('a[href="#reading-sample"]')?.addEventListener('click', () => {
    root.querySelector('[data-product-samples]').open = true;
  });
  const handed = root.querySelector('.book-from-today')?.dataset.bookDefault?.replace('annual-', '');
  if (handed && Object.hasOwn(T.catName, handed)) previewArea = handed;
  if (careerPreview) labelPreview();
  root.addEventListener('click', event => {
    const field = event.target.closest('[data-book-field]')?.dataset.bookField.replace('annual-', '');
    if (careerPreview && field && !confirmed) { previewArea = field; labelPreview(); }
  });
  $('[data-head-purchase]')?.addEventListener('click', () => $('#report-start').focus({ preventScroll: true }));
  $('#purchase-year')?.addEventListener('change', event => { form.querySelector('[data-year-label]').textContent = event.target.value + '년'; });

  function describe(p) {
    const parts = [p.name, p.calendar === 'lunar' ? (p.leap ? '음력 윤달' : '음력') : '양력', `${p.y}.${p.m}.${p.d}`];
    parts.push(p.gender === 'M' ? '남성' : '여성', p.noTime ? '시간 모름' : p.timeMode === 'branch' ? resolveBirthTime(p.timeBranch,birthTimesFor(p).off)?.label || '시진 확인 필요' : p.time);
    return parts.filter(Boolean).join(' · ');
  }
  function populate(slot, p, collapse) {
    fillForm(form, slot, p);
    picker(slot).value = p.profileId || '';
    panel(slot).querySelector('[data-person-caption]').textContent = collapse ? describe(p) : '';
    panel(slot).open = !collapse;
  }
  async function refreshPeople() {
    people = await listPeople();
    for (const slot of slots) {
      const select = picker(slot), selected = select.value;
      select.closest('.profile-picker').hidden = people.length === 0;
      select.replaceChildren(new window.Option('직접 입력 · 새 사람', ''), ...people.map(person => new window.Option(person.profile.name ? profileLabel(person.profile) + ' · ' + [person.profile.y, person.profile.m, person.profile.d].join('.') : profileLabel(person.profile), person.id)));
      select.value = selected;
    }
  }
  function edit() {
    if (busy) return;
    confirmed = null;
    if (extra) {
      for (const option of options) option.checked = false;
      syncExtra();
    }
    form.hidden = false; review.hidden = true;
    form.dispatchEvent(new window.Event('preview-refresh'));
    excerptObserver?.disconnect();
    summary.hidden = true; summary.textContent = '';
    if (careerPreview) { summary.classList.remove('m-excerpt'); preview.hidden = false; previewOptions.querySelector('.hint').hidden = false; }
    $('[data-preview-options]').open = false;
    error('');
    update();
  }
  function update() {
    pay.disabled = !confirmed || !config.enabled || !method.value || busy;
    method.disabled = !config.enabled || !config.methods?.length || busy;
    root.querySelectorAll('[data-method-choice]').forEach(button=>{
      const select = button.closest('.purchase-method').querySelector('select');
      button.disabled = busy || !config.enabled;
      button.setAttribute('aria-pressed',String(button.dataset.methodChoice===select.value));
    });
    if (bulk) {
      bulk.method.disabled = method.disabled;
      bulk.method.closest('.purchase-method').hidden = !config.enabled;
      // 가족 구매는 확인 화면 없이 바로 결제한다. 1인으로 돌아오면 무료 미리보기를 다시 연다.
      const submit = form.querySelector('[data-purchase-submit]');
      submit.hidden = bulk.many() && !config.enabled;
      submit.disabled = busy || submit.hidden;
    }
    preview.disabled = busy;
    if (extra) extra.disabled = busy;
    $('[data-purchase-edit]').disabled = busy;
  }
  function syncExtra() {
    const keys = options.filter(option => option.checked).map(option => option.value);
    const product = fortuneProduct(bundleId(keys));
    if (confirmed) confirmed.productId = product.id;
    $('#purchase-title').textContent = product.name;
    review.querySelector('[data-order-name]').textContent = product.name;
    review.querySelector('[data-order-price]').textContent = won(product.price);
    const price = review.querySelector('.m-payment-price');
    if (price) price.textContent = `PDF ${keys.length + 1}권 · ${won(product.price)} 1회 결제`;
    const base = won(fortuneProduct('bundle').price);
    extra.querySelector('[data-edition-total]').textContent = keys.length
      ? `운세책 ${base} + 강화판 ${keys.length}권 ${won(keys.length * EDITION_EXTRA)} = 총 ${won(product.price)}`
      : `운세책만 구매 · 총 ${base}`;
    pay.textContent = `동의하고 ${won(product.price)} 결제하기`;
  }
  function showExtras() {
    if (!confirmed || !extra || extra.hidden) return;
    for (const option of options) option.checked = false;
    syncExtra();
    track('edition_extra_view', { product_id: id });
  }
  extra?.addEventListener('change', ({ target }) => {
    if (!busy) error('');
    syncExtra();
    track('edition_extra_change', { product_id: target.value, selected: target.checked ? 'yes' : 'no' });
  });
  function inputStarted() {
    if (!started) trackCommerceStep('checkout_input_start', id);
    started = true;
  }
  wireBirthForm(form, slots);
  for (const slot of slots) {
    picker(slot).addEventListener('change', () => {
      const person = people.find(p => p.id === picker(slot).value);
      populate(slot, person ? { ...person.profile, profileId: person.id } : { calendar: 'solar' }, false);
      inputStarted();
    });
    panel(slot).addEventListener('input', () => {
      panel(slot).querySelector('[data-person-caption]').textContent = '';
      inputStarted();
    });
  }
  document.addEventListener('profiles-changed', () => { refreshPeople().catch(() => {}); });
  document.addEventListener('profile-selected', event => {
    const { profile, slot } = event.detail;
    if (busy || !slots.includes(slot)) return;
    edit(); populate(slot, profile, true); inputStarted();
  });
  // 기록에는 단계만 보관한다. 뒤로 가면 입력은 남기고 가격과 추가 상품은 다시 확인한다.
  if (detail) window.addEventListener('popstate', () => {
    // 무료 견본 요청만 중단한다. 주문·결제 결과를 확인하는 동안에는 재시도를 허용하지 않는다.
    if (previewRequest && !history.state?.readingReview) {
      previewRequest.abort();
      previewRequest = null;
      busy = false;
    }
    if (busy) return;
    if (!confirmed) {
      if (history.state?.readingReview) history.replaceState(null, '', '#report-start');
      return;
    }
    if (history.state?.readingReview) return;
    edit();
    form.querySelector('summary').focus({ preventScroll: true });
    form.scrollIntoView({ block: 'start' });
  });
  $('[data-purchase-edit]').addEventListener('click', () => {
    if (detail && history.state?.readingReview) {
      history.back();
      return;
    }
    edit(); panel('a').querySelector('summary').focus();
    if (detail) form.scrollIntoView({ block: 'start' });
  });
  method.addEventListener('change', () => {
    if (!busy) error('');
    update();
  });
  // 2명 이상 묶음: 대상 확인 단계 없이 선택권 주문을 만들고 바로 결제창을 연다.
  let creditRetry;
  async function payCredits(quote) {
    if (!config.enabled || !bulk.method.value) { error('결제 준비 중입니다. 잠시 후 다시 시도해 주세요.'); return; }
    busy = true; update();
    trackCommerceStep('payment_attempt', id, bulk.method.value, quote.quantity);
    let orderCreated = false;
    try {
      const input = { productId: id, quantity: quote.quantity, targetYear: Number(root.dataset.readingYear) || undefined, tojeongYear: +$('#purchase-year').value, purchaseConsent: true, consentVersion: '2026-12-01' };
      // 선택권은 승인 뒤 새로 주문하면 별도 구매가 된다. 같은 조건의 재시도는 원주문만 사용한다.
      const key = JSON.stringify(input);
      const order = creditRetry?.key === key ? creditRetry.order : await api('/orders', input);
      creditRetry = { key, order };
      orderCreated = true;
      await payOrder(order.id, bulk.method.value, id, quote.quantity);
    } catch (e) { if (!orderCreated) trackCheckoutError(id, 'order_create', errorCode(e)); error(e.message); }
    finally { busy = false; update(); }
  }
  function markIssue(field) {
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-errormessage', 'purchase-issue');
    field.focus();
  }
  function clearIssue() {
    const invalid = form.querySelector('[aria-errormessage="purchase-issue"]');
    if (!invalid) return;
    invalid.removeAttribute('aria-invalid');
    invalid.removeAttribute('aria-errormessage');
    if (invalid === bulk?.quantity) bulk.total.hidden = false;
    error('');
  }
  form.addEventListener('input', clearIssue);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (busy || confirmed) return;
    clearIssue();
    placeError();
    error('');
    if (bulk) {
      const quote = bulk.price();
      if (!quote) {
        trackCheckoutError(id, 'input', 'invalid_input');
        bulk.total.hidden = true;
        bulk.total.after($('[data-purchase-error]'));
        error(bulk.total.textContent);
        markIssue(bulk.quantity);
        return;
      }
      if (quote.quantity > 1) { payCredits(quote); return; }
    }
    const subjects = [];
    for (const slot of slots) {
      const p = readForm(form, slot);
      const issue = check(p);
      if (issue) {
        placeError(panel(slot));
        error(pair ? slotName(slot) + ' · ' + issue : issue);
        trackCheckoutError(id, 'input', 'invalid_input');
        panel(slot).open = true;
        const field = p.leap === null ? $('#' + slot + '-leap') : birthDateError(p) ? $('#' + slot + '-y') : form.querySelector(`[name="${slot}-gender"]`);
        markIssue(field);
        return;
      }
      subjects.push(p);
    }
    const targetYear = Number(root.dataset.readingYear) || undefined;
    confirmed = { productId: id, people: subjects, targetYear, ...(id === 'bundle' ? { tojeongYear: +$('#purchase-year').value } : {}) };
    if (question) {
      personalSample(root, id, subjects[0]);
    }
    subjects.forEach((p, i) => {
      const selected = people.find(person => person.id === picker(slots[i]).value);
      const ref = selected && { ...selected.profile, profileId: selected.id };
      sessionSave(slots[i], withProfileReference(p, ref));
    });
    const rows = subjects.map((p, i) => [slotName(slots[i]), describe(p)]);
    pay.textContent = `동의하고 ${won(fortuneProduct(id).price)} 결제하기`;
    if (id === 'bundle') rows.push(['토정비결', confirmed.tojeongYear + '년'], ['연간 운세', targetYear + '년']);
    else if (targetYear) rows.push(['풀이 연도', targetYear + '년']);
    $('[data-purchase-details]').innerHTML = rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('');
    showExtras();
    form.hidden = true; review.hidden = false;
    if (detail && !history.state?.readingReview) {
      history.pushState({ readingReview: true }, '', '#order-review');
    }
    if (careerPreview) root.querySelector('[data-book-chapter][aria-expanded=true]')?.click();
    trackCommerceStep('checkout_subject_confirm', id);
    update(); review.focus(); review.scrollIntoView({ block: 'start' });
  });
  preview.addEventListener('click', async () => {
    if (!confirmed || busy) return;
    const request = new AbortController();
    previewRequest = request;
    busy = true; update(); error('');
    try {
      const p = await api('/preview', { ...confirmed, productId: id, privacyConsent: true, ...(careerPreview ? { previewArea } : {}) }, request.signal);
      if (request.signal.aborted) return;
      summary.hidden = false; summary.textContent = p.summary;
      if (careerPreview) {
        if (p.excerpt) {
          const frame = document.createElement('iframe');
          frame.title = `내 운세책 3부 · ${T.catName[previewArea]} 미리보기`;
          frame.setAttribute('sandbox', 'allow-same-origin');
          frame.addEventListener('load', () => {
            if (!frame.isConnected || !frame.contentDocument?.body) return;
            excerptObserver?.disconnect();
            excerptObserver = new window.ResizeObserver(() => {
              const body = frame.contentDocument?.body;
              if (body) frame.style.height = Math.ceil(body.getBoundingClientRect().height) + 2 + 'px';
            });
            excerptObserver.observe(frame.contentDocument.body);
          });
          frame.srcdoc = p.excerpt;
          summary.classList.add('m-excerpt');
          summary.replaceChildren(frame);
        }
        preview.hidden = true;
        previewOptions.querySelector('.hint').hidden = true;
        summary.tabIndex = -1;
        summary.focus({ preventScroll: true });
      }
      trackCommerceStep('begin_checkout', id);
    } catch (e) {
      if (request.signal.aborted) return;
      trackCheckoutError(id, 'preview', errorCode(e));
      error(e.message);
    } finally {
      if (previewRequest === request) {
        previewRequest = null;
        busy = false;
        update();
      }
    }
  });
  pay.addEventListener('click', async () => {
    if (!confirmed || pay.disabled || busy) return;
    busy = true; update(); error('');
    const productId = confirmed.productId;
    const terms = isQuestionProduct(productId) ? { start: root.dataset.start, confirmedAmount: fortuneProduct(productId).price } : {};
    trackCommerceStep('payment_attempt', productId, method.value);
    let orderCreated = false;
    try {
      const order = await api('/orders', { ...confirmed, ...terms, privacyConsent: true, purchaseConsent: true, consentVersion: '2026-11-26' });
      orderCreated = true;
      if (order.status === 'PAID') {
        const reading = bundleExtras(order.productId).includes(productId) ? '&reading=' + productId : '';
        location.assign(`/shop/result/?orderId=${encodeURIComponent(order.id)}${reading}`);
        return;
      }
      await payOrder(order.id, method.value, productId);
    } catch (e) { if (!orderCreated) trackCheckoutError(productId, 'order_create', errorCode(e)); error(e.message); }
    finally { busy = false; update(); }
  });
  try { await refreshPeople(); } catch { /* 세션 입력은 저장소 없이도 사용할 수 있다. */ }
  for (const slot of slots) {
    const session = sessionLoad(slot);
    const recent = session && !check(session) ? session : await load(slot).catch(() => null);
    if (recent && !check(recent)) populate(slot, recent, true);
    else syncTime(form, slot);
  }
  // 스크립트가 끊겨도 입력값 없는 별도 GET 폼으로 같은 상품만 다시 열 수 있다.
  if (detail) {
    root.querySelector('[data-purchase-reload]')?.remove();
    form.hidden = false;
  }
  form.inert = false;
  if (detail && location.hash === '#order-review') {
    history.replaceState(null, '', '#report-start');
    form.scrollIntoView({ block: 'start' });
  }
  if (question && !panel('a').open) putReaderFirst(root);
  if (myodEnabled() && (pair || careerPreview)) import('./edition-preview.js').then(m=>m.mountPreviews(root,form,pair)).catch(()=>{});
  // 입력·무료 견본은 계속 쓸 수 있다. 조회가 끝나기 전에는 추가 상품도 노출하지 않는다.
  const paymentFields = (careerPreview || question || detail)
    ? review.querySelectorAll(':scope > :is(.purchase-method, .rd-receipt, .q-extra, .form-actions, .hint, .pay-promise)')
    : [];
  for (const field of paymentFields) field.hidden = true;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'sbtn strong';
  retry.textContent = '결제수단 다시 불러오기';
  retry.addEventListener('click', loadMethods);
  async function loadMethods() {
    if (retry.hasAttribute('aria-disabled')) return;
    retry.setAttribute('aria-disabled', 'true');
    status.textContent = '결제수단을 확인하고 있어요.';
    try {
      config = await readPaymentConfig();
    } catch (e) {
      trackCheckoutError(id, 'configuration', errorCode(e));
      status.textContent = '결제 연결을 확인하지 못했어요. 입력한 내용은 그대로예요.';
      retry.removeAttribute('aria-disabled');
      if (!retry.isConnected) status.after(retry);
      return;
    }
    const restoreFocus = document.activeElement === retry;
    retry.remove();
    fillPaymentMethods(method, config);
    if (bulk) fillPaymentMethods(bulk.method, config);
    if (myodEnabled() && config.enabled) for (const select of [method,bulk?.method].filter(Boolean)) {
      const group = document.createElement('div');
      group.className = 'method-buttons';
      for (const option of select.options) {
        if (!option.value) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.methodChoice = option.value;
        button.textContent = option.text;
        button.addEventListener('click',()=>{
          if (select.disabled) return;
          select.value = option.value;
          select.dispatchEvent(new window.Event('change',{bubbles:true}));
          update();
        });
        group.append(button);
      }
      if (group.children.length) {
        select.after(group);
        select.hidden = true;
        group.setAttribute('role','group');
        group.setAttribute('aria-label','결제수단');
      }
    }
    const unavailable = careerPreview ? '지금은 결제할 수 없어요. 무료 한 쪽은 먼저 읽어볼 수 있어요.' : '결제 준비 중입니다. 미리보기는 이용할 수 있습니다.';
    status.textContent = !config.enabled ? unavailable : config.mode === 'sandbox' ? '테스트 결제 환경입니다. 실제로 청구되지 않습니다.' : '';
    for (const field of paymentFields) field.hidden = !config.enabled;
    showExtras();
    update();
    if (!restoreFocus) return;
    if (!config.enabled) {
      status.tabIndex = -1;
      status.focus();
    } else if (busy) review.focus();
    else if (!confirmed && !bulk?.many()) panel('a').querySelector('summary').focus();
    else (confirmed ? review : form).querySelector('[data-edition-extra], [data-method-choice], .purchase-method select:not([hidden])')?.focus();
  }
  update();
  await loadMethods();
  root.dataset.ready = 'true';
}
function repeatLookup(label, target, lookup) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn ghost';
  button.textContent = label;
  button.addEventListener('click', () => {
    button.remove();
    error('');
    target.tabIndex = -1;
    target.focus();
    lookup();
  }, { once: true });
  $('[data-purchase-error]').after(button);
}
async function mountOrders(root, retry = false) {
  if (!retry && new URLSearchParams(location.search).get('payment') === 'check') trackCheckoutError(null, 'payment_return', 'provider_check_required');
  root.textContent = '주문을 불러오는 중입니다.';
  let orders;
  try {
    orders = await api('/orders', undefined, AbortSignal.timeout(10000));
    if (!Array.isArray(orders)) throw new Error('주문 목록 응답 오류');
  } catch {
    root.textContent = '';
    error('구매 내역을 불러오지 못했어요. 잠시 후 다시 확인해 주세요.');
    repeatLookup('구매 내역 다시 불러오기', root, () => mountOrders(root, true));
    return;
  }
  if (orders.some(o => o.status === 'PAID')) rememberPurchase();
  const credits = o => o.credits && o.status === 'PAID' ? `<p class="credit-line"><strong>남은 선택권 ${o.remaining}개</strong> · ${o.quantity}개 중 ${o.used}개 사용</p>` : '';
  const action = o => o.status !== 'PAID' ? '주문 상태 확인' : o.credits ? (o.remaining > 0 ? '사람 등록·PDF 받기' : '풀이 보기·PDF 받기') : '운세 보기·다운로드';
  root.innerHTML = orders.length ? orders.map(o => `<article class="card box purchase-order"><div><h2>${esc(o.title)}</h2><p>${won(o.amount)} · ${o.status === 'PAID' ? '결제 완료' : o.status === 'CANCELLED' ? '취소됨' : o.status === 'REVIEW' ? '결제 확인 필요' : '결제 대기'}</p>${credits(o)}<p class="hint">주문번호 ${esc(o.id)}</p></div><a class="btn ghost" href="/shop/result/?orderId=${encodeURIComponent(o.id)}">${action(o)}</a></article>`).join('') : '<section class="card box"><h2>아직 구매한 운세가 없습니다.</h2><p>구매한 적이 있다면 결제한 기기와 브라우저인지 확인해 주세요. 쿠키를 삭제했다면 결제 시각과 금액을 준비해 <a href="/contact/">문의해 주세요</a>.</p><p><a href="/shop/">운세 상품 둘러보기</a></p></section>';
  if (new URLSearchParams(location.search).has('payment')) error('결제가 완료되지 않았거나 확인이 필요합니다. 주문 상태를 확인해 주세요. 같은 주문으로 결제를 반복하지 마세요.');
}
async function mountResult() {
  const id = new URLSearchParams(location.search).get('orderId');
  const status = $('[data-purchase-result-status]');
  const note = $('[data-purchase-result-note]');
  status.setAttribute('role', 'status');
  if (!id) {
    status.textContent = '구매 보관함에서 주문을 선택해 주세요.';
    note.textContent = '';
    return;
  }
  let selectedMethod;
  const canRetry = order => order.status === 'PENDING' && order.canPay === true &&
    Number.isSafeInteger(order.amount) && order.amount > 0 && !order.freeAnnual;
  function recheck(message) {
    note.textContent = message;
    repeatLookup('주문 상태 다시 확인', status, refresh);
  }
  async function readOrder() {
    status.textContent = '결제 상태를 확인하는 중입니다.';
    try {
      const order = await api(`/orders/${encodeURIComponent(id)}`, undefined, AbortSignal.timeout(10000));
      if (order?.id !== id || !['PENDING', 'PAID', 'REVIEW', 'CANCELLED'].includes(order.status)) throw new Error('주문 응답 오류');
      return order;
    } catch (e) {
      status.textContent = '주문 상태를 확인하지 못했어요.';
      note.textContent = '';
      if (e.status === 404) error('이 브라우저에서 주문을 찾지 못했어요. 구매한 기기와 브라우저를 확인해 주세요.');
      else {
        error('승인 여부를 확인하기 전에는 다시 결제하지 마세요.');
        recheck('');
      }
      return null;
    }
  }
  async function refresh() {
    note.textContent = '';
    const order = await readOrder();
    if (order) await display(order);
  }
  async function display(order) {
    $('[data-purchase-result-title]').textContent = order.title;
    if (order.status === 'PAID') {
      status.textContent = '구매한 운세를 불러오고 있어요.';
      note.textContent = '';
      try { await showPaidOrder(order); }
      catch (e) {
        status.textContent = '구매한 운세를 불러오지 못했어요.';
        error(e.message);
      }
      return;
    }
    status.textContent = order.status === 'REVIEW' ? '승인 결과를 확인하고 있습니다. 같은 주문을 다시 결제하지 마세요.' : '결제가 완료되지 않았습니다.';
    if (order.freeAnnual && Number.isInteger(order.targetYear)) {
      const link = document.createElement('a');
      link.href = `/year/${order.targetYear}/`;
      link.textContent = `${order.targetYear}년 무료 상세 운세 보기`;
      note.replaceChildren(link);
      return;
    }
    if (order.status === 'CANCELLED') {
      note.textContent = '취소된 주문입니다. 상품을 다시 선택해 주세요.';
      return;
    }
    if (!canRetry(order)) {
      recheck(order.status === 'REVIEW' ? '' : '이 주문은 다시 결제할 수 없어요. 구매 보관함에서 승인 상태를 확인해 주세요.');
      return;
    }
    let config;
    try { config = await readPaymentConfig(); }
    catch (e) {
      trackCheckoutError(order.productId, 'configuration', errorCode(e));
      error('결제수단을 불러오지 못했어요. 주문 상태부터 다시 확인해 주세요.');
      recheck('');
      return;
    }
    if (!config.enabled) {
      recheck('지금은 결제할 수 없어요. 잠시 후 다시 확인해 주세요.');
      return;
    }
    note.textContent = '결제 알림을 받았다면 다시 결제하지 말고 구매 보관함에서 승인 상태를 확인해 주세요.';
    const field = document.createElement('div');
    field.className = 'field purchase-method';
    field.innerHTML = '<label for="purchase-method">결제수단</label><select class="input" id="purchase-method" disabled></select>';
    const method = field.querySelector('select');
    fillPaymentMethods(method, config);
    if (selectedMethod && config.methods.includes(selectedMethod)) method.value = selectedMethod;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn';
    retry.textContent = won(order.amount) + ' 결제 다시 시도';
    retry.addEventListener('click', async () => {
      if (retry.disabled) return;
      retry.disabled = method.disabled = true;
      selectedMethod = method.value;
      error('');
      // 보관함을 열어 둔 사이 다른 탭이나 결제 앱에서 승인·취소될 수 있다.
      const latest = await readOrder();
      if (!latest || !canRetry(latest) || latest.amount !== order.amount ||
          latest.productId !== order.productId || latest.quantity !== order.quantity) {
        field.remove();
        retry.remove();
        status.tabIndex = -1;
        status.focus();
        if (!latest) return;
        if (canRetry(latest)) {
          status.textContent = '주문 내용이 바뀌었어요.';
          recheck('상품과 결제 금액을 다시 확인해 주세요.');
          return;
        }
        await display(latest);
        return;
      }
      status.textContent = '결제가 완료되지 않았습니다.';
      trackCommerceStep('payment_attempt', order.productId, selectedMethod, order.quantity);
      try { await payOrder(id, selectedMethod, order.productId, order.quantity); }
      catch (e) { error(e.message); }
      finally { retry.disabled = method.disabled = false; }
    });
    note.after(field, retry);
  }
  await refresh();
}
async function showPaidOrder(order) {
  const id = order.id;
  rememberPurchase();
  const next = $('[data-after-purchase]');
  next.hidden = false;
  if (order.productId === 'compatibility') next.querySelector('[data-after=compatibility]').remove();
  const base = `/api/commerce/orders/${encodeURIComponent(id)}/report`;
  let url = base;
  const search = new URLSearchParams(location.search);
  // 여러 사람 묶음: 사람을 고르기 전에는 선택권·명단 화면만 보여 준다.
  let memberParam = '';
  if (order.members) {
    const index = Number(search.get('member'));
    const viewing = order.members.find(m => m.index === index)?.index;
    mountCredits(order, { api, error, viewing });
    if (!viewing) {
      trackPurchase(order);
      $('[data-purchase-result-status]').textContent = '구매가 완료되었습니다.';
      $('[data-purchase-result-note]').textContent = order.remaining > 0 ? `운세 볼 사람을 등록해 주세요. 한 사람씩 입력하거나 엑셀 명단을 올리면 사람마다 PDF로 받을 수 있어요.` : '등록한 사람의 풀이를 보거나 PDF로 받으세요.';
      return;
    }
    const who = order.members.find(m => m.index === viewing);
    $('[data-purchase-result-title]').textContent = `${who.index}. ${who.name}의 운세책`;
    const back = document.createElement('a'); back.className = 'sbtn'; back.href = `?orderId=${encodeURIComponent(id)}`;
    back.textContent = order.remaining > 0 ? `← 선택권 ${order.remaining}개 남음 · 다른 사람 등록하기` : '← 등록한 사람 목록';
    const bar = document.createElement('div'); bar.className = 'credit-member-bar'; bar.append(back);
    $('[data-purchase-report]').before(bar);
    memberParam = '&member=' + viewing;
  }
  const extras = bundleExtras(order.productId);
  const combined = extras.length > 0;
  const parts = [['book', '내 운세책'], ...extras.map(key => [key, fortuneProduct(key).name])];
  const edition = extras.includes(search.get('reading')) ? search.get('reading') : 'book';
  if (combined) url += '?reading=' + edition;
  const legacyReading = LEGACY_BUNDLE_READINGS.find(r => r.id === search.get('reading')) || LEGACY_BUNDLE_READINGS[0];
  if (order.productId === 'bundle') url += `?reading=${legacyReading.id}${memberParam}`;
  // 승인 확인과 본문 응답까지 성공한 후에만 구매 완료·다운로드를 표시한다.
  let html;
  try {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) { const body = await response.json(); throw Object.assign(new Error(body.message), { status: response.status }); }
    html = await response.text();
  } catch (e) { trackCheckoutError(order.productId, 'report_load', errorCode(e)); throw e; }
  const book = html.includes('data-book-version=');
  if (order.productId === 'bundle' && !book) {
    // 예전 묶음 주문: 세 풀이를 따로 연다.
    const nav = document.createElement('nav');
    nav.className = 'reading-entry';
    nav.setAttribute('aria-label', '구매한 풀이 선택');
    for (const part of LEGACY_BUNDLE_READINGS) {
      const link = document.createElement('a');
      link.href = `?orderId=${encodeURIComponent(id)}&reading=${part.id}${memberParam}`;
      link.textContent = part.id === 'annual' ? `${order.targetYear}년 신년운세` : part.title;
      if (part === legacyReading) link.setAttribute('aria-current', 'page');
      nav.append(link);
    }
    $('[data-purchase-report]').before(nav);
  }
  if (combined) {
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', `구매한 풀이 ${parts.length}권`);
    nav.className = 'reading-entry';
    for (const [key, title] of parts) {
      const link = document.createElement('a');
      link.href = `?orderId=${encodeURIComponent(id)}&reading=${key}`;
      link.textContent = title;
      if (key === edition) link.setAttribute('aria-current', 'page');
      nav.append(link);
    }
    $('[data-purchase-report]').before(nav);
  }
  const frame = $('[data-purchase-report]');
  trackPurchase(order);
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    if (!doc) return;
    doc.body.classList.add('report-embedded');
    const main = doc.querySelector('main');
    if (!main) return;
    if (isEdition(order.productId) || isEdition(edition)) mountWorksheet(doc);
    if (document.body.hasAttribute('data-questions') && !order.members) nextQuestion(next, order);
    const resize = () => { frame.style.height = `${Math.ceil(main.getBoundingClientRect().height) + 8}px`; };
    const observer = new window.ResizeObserver(resize);
    observer.observe(main);
    doc.fonts.ready.then(resize);
    const goTo = target => {
      resize();
      requestAnimationFrame(() => {
        window.scrollTo({ top: window.scrollY + frame.getBoundingClientRect().top + target.getBoundingClientRect().top - 16, behavior: 'instant' });
        target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true });
      });
    };
    // 저장된 책의 양력 월 카드만 탐색한다. 표지, 별도 직장운 발췌, 음력 토정비결은 제외한다.
    const now = todayKST();
    if (book && (order.productId === 'bundle' || combined) && main.querySelector('#part-3 h2')?.textContent === now.y + '년 운세') {
      const month = [...main.querySelectorAll('#year-months .book-month-card')]
        .find(card => card.querySelector('header h4')?.textContent === now.m + '월');
      if (month) {
        const jump = document.createElement('button');
        jump.type = 'button';
        jump.className = 'sbtn';
        jump.textContent = `이번 달 바로 읽기 · 양력 ${now.m}월`;
        jump.addEventListener('click', () => {
          goTo(month);
          track('book_month_jump', { product_id: 'bundle' });
        });
        $('[data-purchase-result-note]').after(jump);
      }
    }
    // 큰 iframe 안에서도 목차 링크가 바깥 페이지의 해당 장으로 이동한다.
    doc.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link) return;
      const target = doc.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      if (target.tagName === 'DETAILS') target.open = true;
      goTo(target);
    });
    resize();
    window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
  }, { once: true });
  frame.srcdoc = html; frame.hidden = false;
  // 여러 명 주문은 사람별로, 추가한 강화판은 책별로 PDF를 제공한다.
  const download = $('[data-purchase-download]');
  const viewingMember = memberParam && Number(memberParam.split('=')[1]);
  download.href = viewingMember ? `/api/commerce/orders/${encodeURIComponent(id)}/members/${viewingMember}/pdf` : `/api/commerce/orders/${encodeURIComponent(id)}/pdf`;
  download.textContent = viewingMember ? `${order.members.find(m => m.index === viewingMember).name} PDF 받기` : 'PDF 받기';
  if (combined) {
    const pdf = key => key === 'book' ? '운세책 PDF' : fortuneProduct(key).name.replace(' 강화판', '') + ' PDF';
    const baseUrl = download.href;
    const pdfUrl = key => key === 'book' ? baseUrl : baseUrl + '?reading=' + key;
    $('[data-purchase-result-title]').textContent = edition === 'book' ? `${order.targetYear}년 내 운세책` : fortuneProduct(edition).name;
    download.textContent = pdf(edition);
    download.href = pdfUrl(edition);
    const group = document.createElement('div');
    group.className = 'q-download';
    const others = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = `다른 PDF ${extras.length}권`;
    others.append(summary);
    download.before(group);
    group.append(download, others);
    for (const [key] of parts) {
      if (key === edition) continue;
      const link = document.createElement('a');
      link.href = pdfUrl(key);
      link.textContent = pdf(key);
      others.append(link);
    }
  }
  download.hidden = false;
  $('[data-purchase-result-status]').textContent = '구매가 완료되었습니다.';
  $('[data-purchase-result-note]').textContent = (combined ? `${parts.length}권 중 읽을 책을 골라 보세요. ` : isEdition(order.productId) ? '24개월 흐름과 준비 일정을 확인해 보세요. ' : '목차에서 읽고 싶은 이야기를 골라보세요. ') + '이 풀이는 지금 쓰는 브라우저에서만 다시 열려요. 잃어버리지 않게 PDF를 꼭 저장해 두세요.';
}
export async function mountPurchase() {
  try {
    const product = $('[data-fortune-product]'), orders = $('[data-purchase-orders]');
    const catalog = $('.reading-store');
    if (catalog) mountReadingCatalog(catalog);
    else if (product) await mountProduct(product);
    else if (orders) await mountOrders(orders);
    else if ($('[data-purchase-result]')) await mountResult();
  } catch (e) { error(e.message); }
}
