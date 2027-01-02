import { isEdition } from '../content/editions.js';
import { birthTimesFor } from '../engine/chart.js';
import { resolveBirthTime } from '../domain/birth-time.js';
import { track } from './analytics.js';
import { wireProductSamples } from './product-samples.js';
import { myodEnabled } from '../domain/design-experiment.js';
import { bookOrderTerms, linkEditionOffer, wireBundlePurchase, won } from './bundle-purchase.js';
import { bookBirthError, knownOrderYear } from '../domain/book-edition.js';
import { mountCredits } from './bundle-credits.js';
import { prepareBookReader, wireCurrentMonth } from './book-reader.js';
import { mountSamples, personalSample, putReaderFirst, nextQuestion, openRequestedComparison } from './questions.js';
import { mountReadingCatalog } from './reading-catalog.js';
import { mountWorksheet } from './edition-reader.js';
import { validOrderId, LEGACY_BUNDLE_READINGS, fortuneProduct, bundleExtras, isQuestionProduct, matchesNewOrder, matchesPayment } from '../domain/fortune-products.js';
import { birthDateError } from '../domain/birth-input.js';
import { readForm, fillForm, wireBirthForm, syncTime, check } from './birth-form.js';
import { linkComparisonOrder, clearPaidComparison, listPeople, profileLabel, sessionLoad, sessionSave, load, withProfileReference,
  sameProfile, removedProfile, revisedProfile, syncProfileChanges, pendingProfileChanges } from './profile.js';
import { esc } from '../site/util.js';
import { NICEPAY_PAYMENT_METHODS } from '../domain/payment-methods.js';
import { trackProductStep, trackOrderReview, trackCommerceStep, trackPurchase, trackCheckoutError } from './purchase-analytics.js';
import { checkoutPost, UnconfirmedOrder, requestOrderCheck, actionLink, restartNotice,
  needsNewOrder, orderStatus, reviewNotice, receiptHelp, takePreviousItems, appStorageHint } from './checkout-status.js';
import { prepareWindow, watchQuote } from './checkout-metrics.js';
import { requestWithRecovery } from './payment-window.js';
import { rememberPurchase } from './book-popup.js';
import { showOwnership } from './order-recovery.js';
import { isCheckingPayment } from './language.js';
import { bookSample, editionChoices, featureEdition } from './book-review.js';

const $ = s => document.querySelector(s);
async function api(path, body, signal) {
  const response = await fetch(`/api/commerce${path}`, { credentials: 'same-origin', cache: 'no-store', signal, ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  const fallback = '요청을 처리하지 못했습니다. 다시 시도해 주세요.';
  // 프록시의 HTML 오류나 빈 응답도 상태 코드를 보존하고 내부 파싱 오류를 노출하지 않는다.
  const data = await response.json().catch(() => null);
  if (!response.ok || data == null) {
    const message = typeof data?.message === 'string' && data.message ? data.message : fallback;
    const ownership = response.status === 409 && ['similar','partial'].includes(data?.ownership?.kind) ? data.ownership : null;
    const refreshReading = response.status === 409 && data?.refreshReading === true;
    const creditOrder = response.status === 409 && validOrderId(data?.creditOrder) ? data.creditOrder : null;
    const creditCancelled = !!creditOrder && data.creditCancelled === true;
    const repeatMembers = response.status === 409 ? data?.repeatMembers : null;
    throw Object.assign(new Error(message), { status: response.status, reason: data?.reason, ownership, refreshReading, creditOrder, creditCancelled, repeatMembers });
  }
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
  if (config.enabled) appStorageHint(select);
  const methods = NICEPAY_PAYMENT_METHODS.filter(m => config.methods?.includes(m.id));
  select.innerHTML = methods.length ? methods.map(m => `<option value="${m.id}">${m.label}</option>`).join('') : '<option value="">결제 준비 중</option>';
  select.disabled = !config.enabled || !methods.length;
}
class OrderMismatch extends Error {}
function explainCreditOrder(issue) {
  error(issue.message);
  const link = document.createElement('a');
  link.href = `/shop/result/?orderId=${encodeURIComponent(issue.creditOrder)}`;
  link.textContent = '기존 선택권 주문 확인하기';
  $('[data-purchase-error]').append(' ', link);
}
function explainRefresh(issue, order) {
  const expired = { productId: order.productId, quantity: order.quantity, status: 'PENDING', canPay: false, reason: issue.reason };
  if (needsNewOrder(expired)) {
    restartNotice($('[data-purchase-error]'), expired, newOrderUrl(order.productId, order.credits));
    return;
  }
  error(issue.message);
  const link = document.createElement('a');
  const extras = bundleExtras(order.productId);
  link.href = newOrderUrl(order.productId, order.credits);
  link.textContent = extras.length ? '상품에서 대상과 강화판 다시 선택하기' : '상품에서 주문 내용 다시 확인하기';
  $('[data-purchase-error]').append(' ', link);
}
function explainMismatch(amount) {
  error(`주문 정보가 달라 결제창을 열지 않았어요. 대상과 동의한 금액(${won(amount)})을 다시 확인해 주세요. `);
  const link = document.createElement('a');
  link.href = '/shop/orders/';
  link.textContent = '구매 보관함에서 확인';
  $('[data-purchase-error]').append(link);
}
async function payOrder(timing, id, method, productId, expectedAmount, quantity = 1, stillConfirmed = () => true) {
  let stage = 'sdk_load';
  try {
    const sdk = await timing.sdkAfterOrder();
    if (!stillConfirmed()) return;
    stage = 'payment_prepare';
    const payment = await checkoutPost(api, { method }, id);
    if (!stillConfirmed()) return;
    if (!matchesPayment(payment, id, expectedAmount)) throw new OrderMismatch();
    stage = 'payment_window';
    trackCommerceStep('add_payment_info', productId, method, quantity);
    // SDK에 결제수단을 넘긴 시점이다. 결제창 표시 성공이나 승인으로 간주하지 않는다.
    timing.requested();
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
  // 입력·선택은 화면에만 둔다. 안내를 닫는 뒤로 가기와 대상 수정은 별도 단계다.
  const privacy = $('#purchase-privacy');
  let privacyLink;
  for (const link of root.querySelectorAll('[data-dialog="purchase-privacy"]')) {
    link.addEventListener('click', () => {
      privacyLink = link;
      privacy.scrollTop = 0;
      if (!history.state?.orderPrivacy) history.pushState({ ...history.state, orderPrivacy: true }, '', location.href);
    });
  }
  privacy.addEventListener('close', () => {
    if (!privacy.open && history.state?.orderPrivacy) history.back();
  });
  window.addEventListener('popstate', () => {
    if (!history.state?.orderPrivacy && privacy.open) privacy.querySelector('[data-close-dialog]').click();
    if (history.state?.orderPrivacy && !privacy.open && privacyLink?.getClientRects().length) privacyLink.click();
  });
  const pay = $('[data-purchase-pay]'), preview = $('[data-preview-request]'), summary = $('[data-preview-summary]');
  const careerPreview = id === 'bundle' && myodEnabled();
  // 두 운세책 화면 모두 월별 견본 → 주문서 → 확인을 별도 방문 단계로 둔다.
  const reviewHistory = detail || careerPreview || pair;
  const status = $('[data-purchase-status]');
  let previewRequest, previewReady = false, needsLookup = false;
  const quoteVisible = watchQuote();
  const previewStop = $('[data-preview-stop]'), previewProgress = $('[data-preview-progress]');
  function stopPreview(message) {
    if (!previewRequest) return;
    previewRequest.abort();
    previewRequest = null;
    busy = false;
    previewStop.hidden = true;
    previewProgress.hidden = !message;
    previewProgress.textContent = message || '';
    update();
    if (message && !review.hidden) preview.focus({ preventScroll: true });
  }
  previewStop.addEventListener('click', () => stopPreview('견본을 기다리지 않고 주문을 계속하거나 다시 미리 볼 수 있어요.'));
  if (careerPreview) {
    review.classList.add('m-payment');
    const heading = document.createElement('header');
    heading.className = 'm-payment-head';
    heading.append($('#purchase-title'), $('[data-purchase-edit]'));
    review.insertBefore(heading, review.querySelector('.book-delivery'));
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
    if (location.hash === '#family') $('#report-start').scrollIntoView({ block: 'start' });
    form.querySelector('#purchase-year').closest('.field').nextElementSibling.textContent = `이 선택은 4부 토정비결에만 적용돼요. 일곱 분야를 담은 3부는 ${root.dataset.readingYear}년 기준이에요.`;
    const price = document.createElement('strong');
    price.className = 'm-payment-price';
    price.textContent = `PDF · ${won(fortuneProduct(id).price)} 1회 결제`;
    heading.querySelector('h2').after(price);
  }
  const method = $('#purchase-method');
  const previous = id === 'bundle' && takePreviousItems();
  const bulk = id === 'bundle' ? wireBundlePurchase(form, previous?.quantity) : null;
  let restoreExtras = previous && bundleExtras(previous.productId);
  if (previous) {
    const notice = document.createElement('p');
    notice.className = 'hint';
    notice.dataset.restoredItems = '';
    const titles = restoreExtras.map(key => fortuneProduct(key).name).join(' · ');
    const amount = bulk.price().quantity > 1 ? bulk.price().total : fortuneProduct(previous.productId).price;
    notice.textContent = restoreExtras.length && !extra
      ? '이전 강화판을 지금은 함께 주문할 수 없어요. 운세책부터 다시 선택해 주세요.'
      : `이전 구성 · ${titles ? '운세책 + ' + titles : '선택권 ' + previous.quantity + '개'} (${won(amount)}). 주문 대상과 풀이 연도, 최종 금액을 다시 확인해 주세요.`;
    form.querySelector('h2').after(notice);
    const clearRestore = () => { restoreExtras = null; notice.remove(); };
    bulk.quantity.addEventListener('input', clearRestore, { once: true });
    form.addEventListener('preview-refresh', clearRestore, { once: true });
  }
  // 이 방문에서 고른 연도와 인원만 잇는다. 인적 사항·동의·결제 정보는 넣지 않는다.
  const orderState = () => bulk?.orderState() ?? null;
  const approach = wireProductSamples(root);
  const origin = bulk && detail && extra && linkEditionOffer(form, extra, options);
  const extraOffer = origin?.note;
  const feature = extra && featureEdition(extra, options, origin);
  const sample = careerPreview && bookSample(root, review, origin?.option?.value);
  // 같은 검토 화면의 유입 분야만 남긴다. 실제 추가 선택과 동의는 매번 새로 받는다.
  const reviewState = () => ({
    ...orderState(), readingReview: true,
    ...(extraOffer ? { editionOrigin: extraOffer.dataset.extraOffer } : {}),
  });
  if (bulk) bulk.quantity.addEventListener('input', update);
  let people = [], confirmed = null, busy = false, started = false;
  let config = { enabled: false };
  const picker = slot => form.querySelector(`[data-profile-picker="${slot}"]`);
  const panel = slot => form.querySelector(`[data-purchase-person="${slot}"]`);
  const slotName = slot => pair ? (slot === 'a' ? '나' : '상대') : '구매 대상';
  if (pair) root.querySelector('a[href="#reading-sample"]')?.addEventListener('click', () => {
    root.querySelector('[data-product-samples]').open = true;
  });
  // 표지와 목차에서 수량을 고칠 때는 주문서 첫 칸으로 이동하거나 주문을 제출하지 않는다.
  function openOrderForm(event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (bulk && !bulk.price()) {
      event.preventDefault();
      showQuantityIssue();
      return;
    }
    $('#report-start').focus({ preventScroll: true });
  }
  for (const link of root.querySelectorAll('[data-head-purchase], [data-book-contents] [data-start-purchase]')) {
    link.addEventListener('click', openOrderForm);
  }

  function describe(p) {
    const parts = [p.name, p.calendar === 'lunar' ? (p.leap ? '음력 윤달' : '음력') : '양력', `${p.y}.${p.m}.${p.d}`];
    parts.push(p.gender === 'M' ? '남성' : '여성', p.noTime ? '시간 모름' : p.timeMode === 'branch' ? resolveBirthTime(p.timeBranch,birthTimesFor(p).off)?.label || '시진 확인 필요' : p.time);
    return parts.filter(Boolean).join(' · ');
  }
  const loadedProfiles = new Map();
  function showPairNotice(match) {
    if (!pair) return;
    $('[data-pair-match]').hidden = !match;
    pay.setAttribute('aria-describedby', match ? 'pair-match purchase-consent' : 'purchase-consent');
  }
  function populate(slot, p, collapse) {
    loadedProfiles.set(slot, p);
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
  // 진행 중인 주문이 있어도 다른 탭이 지운 확인 정보와 추가 선택은 즉시 폐기한다.
  function resetReview() {
    if (review.contains($('[data-purchase-error]'))) placeError();
    showPairNotice(false);
    confirmed = null;
    previewReady = false;
    previewProgress.hidden = true;
    if (extra) resetChoices(false);
    form.hidden = false; review.hidden = true;
    form.dispatchEvent(new window.Event('preview-refresh'));
    if (sample) sample.reset();
    summary.hidden = true; summary.textContent = '';
    $('[data-preview-options]').open = false;
    error('');
    update();
  }
  function update() {
    review.setAttribute('aria-busy', String(busy));
    const recovery = root.querySelector('.order-recovery');
    pay.disabled = needsLookup || !confirmed || !config.enabled || !method.value || busy ||
      (!!recovery && !recovery.querySelector('[data-different-person]:checked'));
    const separate = recovery?.querySelector('[data-different-person]');
    if (separate) separate.disabled = busy;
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
    }
    const submit = form.querySelector('[data-purchase-submit]');
    if (bulk) submit.hidden = bulk.many() && !config.enabled;
    submit.disabled = needsLookup || busy || submit.hidden;
    preview.disabled = busy;
    if (extra) extra.disabled = busy;
    if (config.enabled && !needsLookup && confirmed) quoteVisible(pay, confirmed.productId);
    else if (config.enabled && !needsLookup && bulk?.many()) quoteVisible(bulk.submit, id, bulk.price().quantity);
    else quoteVisible(null);
    $('[data-purchase-edit]').disabled = busy;
  }
  const resetChoices = extra && editionChoices(extra, review, options, productId => {
    if (!confirmed || busy) return;
    confirmed.productId = productId;
    error('');
    update();
  });
  function showExtras() {
    if (confirmed && extra && !extra.hidden) {
      feature(sample?.area || approach?.area, confirmed.people[0]);
      confirmed.productId = resetChoices(true, restoreExtras || []);
      restoreExtras = null;
    }
  }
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
  document.addEventListener('profiles-changed', ({ detail: change }) => {
    let affected = false, modified = false;
    for (const slot of slots) {
      const profile = loadedProfiles.get(slot);
      const next = change.edited && change.edited === profile?.profileId
        ? { ...change.updated, profileId: change.edited } : revisedProfile(change, profile);
      if (!next && !removedProfile(change, profile)) continue;
      const input = readForm(form, slot);
      if (sameProfile(input, profile) || (change.cleared && sameProfile(input, confirmed?.people[slots.indexOf(slot)]))) {
        populate(slot, next || { calendar: 'solar' }, false);
        affected = true;
        if (next) modified = true;
      } else {
        picker(slot).value = '';
        loadedProfiles.delete(slot);
        if (change.cleared) affected = true;
      }
    }
    if (affected) {
      stopPreview();
      $('[data-purchase-details]').replaceChildren();
      $('[data-question-preview]')?.replaceChildren();
      if (history.state?.readingReview) history.replaceState(orderState(), '', '#report-start');
      if (privacy.open) privacy.close();
      resetReview();
      if (modified || busy) error('저장 정보가 바뀌었어요. 이름과 생년월일을 확인한 뒤 주문 내용을 다시 확인해 주세요.');
    }
    refreshPeople().catch(() => {});
  });
  document.addEventListener('profile-selected', event => {
    const { profile, slot } = event.detail;
    if (busy || !slots.includes(slot)) return;
    resetReview(); populate(slot, profile, true); inputStarted();
  });
  function focusPairEditor() {
    const person = panel('a');
    const heading = person.querySelector('summary');
    person.open = true;
    heading.focus({ preventScroll: true });
    // 브라우저가 이전 스크롤과 #report-start 초점을 복원한 뒤, 여전히 같은 단계일 때만 맞춘다.
    requestAnimationFrame(() => {
      if (form.hidden || privacy.open || ![heading, $('#report-start')].includes(document.activeElement)) return;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  }
  // 뒤로 가면 입력은 남기고 가격과 추가 상품은 다시 확인한다.
  if (reviewHistory) window.addEventListener('popstate', () => {
    // 무료 견본 요청만 중단한다. 주문·결제 결과를 확인하는 동안에는 재시도를 허용하지 않는다.
    if (!history.state?.readingReview) stopPreview();
    if (busy) return;
    if (!confirmed) {
      if (history.state?.readingReview) {
        // 앞으로 가기는 주문서까지다. 검토한 대상·추가판·동의를 자동으로 복구하지 않는다.
        history.replaceState(pair ? { pairCheckout: true } : orderState(), '', '#report-start');
        if (pair) return focusPairEditor();
        $('#report-start').focus({ preventScroll: true });
        form.scrollIntoView({ block: 'start' });
      } else if (pair && history.state?.pairCheckout) focusPairEditor();
      return;
    }
    if (history.state?.readingReview) return;
    resetReview();
    if (pair) return focusPairEditor();
    form.querySelector('summary').focus({ preventScroll: true });
    form.scrollIntoView({ block: 'start' });
  });
  $('[data-purchase-edit]').addEventListener('click', () => {
    if (busy) return;
    if (reviewHistory && history.state?.readingReview) {
      history.back();
      return;
    }
    resetReview(); panel('a').querySelector('summary').focus();
    if (reviewHistory) form.scrollIntoView({ block: 'start' });
  });
  method.addEventListener('change', () => {
    if (!busy && !root.querySelector('.order-recovery')) error('');
    update();
  });
  // 2명 이상 묶음: 대상 확인 단계 없이 선택권 주문을 만들고 바로 결제창을 연다.
  let creditRetry;
  function waitForOrder(e) {
    needsLookup = true;
    const notice = document.createElement('p');
    notice.className = 'payment-check';
    notice.setAttribute('role', 'alert');
    status.before(notice);
    error('');
    requestOrderCheck(notice, e);
  }
  function clearCreditNotice() {
    if (bulk.submit.getAttribute('aria-describedby') !== 'purchase-issue' || busy) return;
    bulk.submit.removeAttribute('aria-describedby');
    error('');
    placeError();
  }
  bulk?.quantity.addEventListener('input', clearCreditNotice);
  bulk?.year.addEventListener('change', clearCreditNotice);
  async function payCredits(quote) {
    if (!config.enabled || !bulk.method.value) { error('결제 준비 중입니다. 잠시 후 다시 시도해 주세요.'); return; }
    const selectedMethod = bulk.method.value;
    const issue = $('[data-purchase-error]');
    bulk.submit.before(issue);
    bulk.submit.setAttribute('aria-describedby', issue.id);
    busy = true;
    bulk.setLocked(quote);
    update();
    trackOrderReview(id, quote.quantity);
    trackCommerceStep('payment_attempt', id, selectedMethod, quote.quantity, false);
    let orderCreated = false;
    try {
      const input = { productId: id, quantity: quote.quantity, targetYear: Number(root.dataset.readingYear) || undefined, tojeongYear: +$('#purchase-year').value, purchaseConsent: true, consentVersion: '2026-12-01' };
      // 선택권은 승인 뒤 새로 주문하면 별도 구매가 된다. 같은 조건의 재시도는 원주문만 사용한다.
      const key = JSON.stringify(input);
      const timing = prepareWindow(nicepaySdk, creditRetry?.key === key);
      const order = creditRetry?.key === key ? creditRetry.order : await checkoutPost(api, input);
      if (!matchesNewOrder(order, input, quote.total)) throw new OrderMismatch();
      creditRetry = { key, order };
      orderCreated = true;
      const ended = await payOrder(timing, order.id, selectedMethod, id, quote.total, quote.quantity);
      if (ended) {
        creditRetry = null;
        restartNotice(issue, ended, ended.status === 'CANCELLED' ? '#purchase-quantity' : newOrderUrl(id, true));
      }
    } catch (e) {
      if (!orderCreated) trackCheckoutError(id, 'order_create', errorCode(e));
      if (e instanceof UnconfirmedOrder) waitForOrder(e);
      else if (e instanceof OrderMismatch) explainMismatch(quote.total);
      else if (e.creditOrder) {
        if (e.creditCancelled && creditRetry?.order.id === e.creditOrder) creditRetry = null;
        explainCreditOrder(e);
      }
      else if (e.refreshReading) {
        creditRetry = null;
        explainRefresh(e, { productId: id, credits: true, quantity: quote.quantity });
      }
      else error(e.status >= 500 || e instanceof TypeError
        ? '결제를 준비하지 못했어요. 결제 내역이 없다면 잠시 후 다시 시도해 주세요.' : e.message);
    } finally {
      busy = false;
      bulk.setLocked(null);
      update();
      if (!issue.hidden) {
        issue.prepend(`${quote.quantity}명 · ${won(quote.total)}. `);
        bulk.submit.focus({ preventScroll: true });
        bulk.submit.scrollIntoView({ block:'center', behavior:'instant' });
      }
    }
  }
  function markIssue(field) {
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-errormessage', 'purchase-issue');
    field.focus();
  }
  function showQuantityIssue() {
    clearIssue();
    placeError();
    const family = bulk.quantity.closest('details');
    if (family) family.open = true;
    bulk.total.hidden = true;
    bulk.total.after($('[data-purchase-error]'));
    error(bulk.total.textContent);
    markIssue(bulk.quantity);
    bulk.keepQuantityVisible();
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
    if (busy || confirmed || needsLookup) return;
    if (pendingProfileChanges()) {
      syncProfileChanges().then(() => error('저장 정보가 바뀌었어요. 주문 대상을 다시 확인해 주세요.'));
      return;
    }
    const quote = bulk?.price();
    if (bulk && !quote) {
      trackCheckoutError(id, 'input', 'invalid_input');
      showQuantityIssue();
      return;
    }
    clearIssue();
    placeError();
    error('');
    if (quote?.quantity > 1) { payCredits(quote); return; }
    const subjects = [];
    for (const slot of slots) {
      const p = readForm(form, slot);
      const dateIssue = id === 'bundle' && !birthDateError(p) && bookBirthError(p);
      const issue = dateIssue || check(p);
      if (issue) {
        placeError(panel(slot));
        error(pair ? slotName(slot) + ' · ' + issue : issue);
        trackCheckoutError(id, 'input', 'invalid_input');
        panel(slot).open = true;
        const field = p.leap === null ? $('#' + slot + '-leap') : dateIssue || birthDateError(p) ? $('#' + slot + '-y') : form.querySelector(`[name="${slot}-gender"]`);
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
    if (pair) showPairNotice(sameProfile(subjects[0], subjects[1]));
    showExtras();
    form.hidden = true; review.hidden = false;
    if (reviewHistory && !history.state?.readingReview) {
      history.pushState(reviewState(), '', '#order-review');
    }
    if (careerPreview) root.querySelector('[data-book-chapter][aria-expanded=true]')?.click();
    trackCommerceStep('checkout_subject_confirm', id);
    trackOrderReview(confirmed.productId);
    update(); review.focus(); review.scrollIntoView({ block: 'start' });
  });
  preview.addEventListener('click', async () => {
    if (!confirmed || busy) return;
    const reviewed = confirmed;
    if (pendingProfileChanges()) {
      await syncProfileChanges();
      if (reviewed !== confirmed || busy) return;
      if (pendingProfileChanges()) { error('저장 정보를 불러오지 못했어요. 주문 대상을 다시 확인해 주세요.'); return; }
    }
    const request = new AbortController();
    previewRequest = request;
    previewStop.hidden = previewProgress.hidden = false;
    previewProgress.textContent = '무료 견본을 불러오고 있어요.';
    const timer = setTimeout(() => {
      if (request !== previewRequest) return;
      stopPreview('10초 동안 응답이 없어 견본 요청을 중단했어요. 다시 미리 보거나 주문을 계속해 주세요.');
      trackCheckoutError(id, 'preview', 'request_failed');
    }, 10000);
    const recovery = root.querySelector('.order-recovery');
    busy = true; update();
    if (!recovery) error('');
    try {
      const p = await api('/preview', { ...reviewed, productId: id, privacyConsent: true, ...(sample ? { previewArea: sample.area } : {}) }, request.signal);
      if (pendingProfileChanges()) await syncProfileChanges();
      if (request !== previewRequest || request.signal.aborted || reviewed !== confirmed || pendingProfileChanges()) return;
      summary.hidden = false; summary.textContent = p.summary;
      if (sample) sample.show(p.excerpt);
      track('report_preview_ready', { product_id: id, ...(sample ? { area: sample.area } : {}) });
      previewReady = true;
      trackCommerceStep('begin_checkout', id);
    } catch (e) {
      if (request !== previewRequest || request.signal.aborted) return;
      trackCheckoutError(id, 'preview', errorCode(e));
      const message = e instanceof TypeError ? '견본을 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.' : e.message;
      if (!recovery) error(message);
      else {
        summary.hidden = false;
        summary.textContent = message;
      }
    } finally {
      clearTimeout(timer);
      if (previewRequest === request) {
        previewStop.hidden = previewProgress.hidden = true;
        previewRequest = null;
        busy = false;
        update();
      }
    }
  });
  function restoreFailedReview() {
    const issue = $('[data-purchase-error]');
    if (!reviewHistory || issue.hidden || review.hidden) return;
    // 처리 중 뒤로 이동했다면 실패가 확인된 시점에만 확인 단계를 다시 연결한다.
    if (!history.state?.readingReview) {
      if (location.hash !== '#report-start') history.pushState({ ...orderState(), bookCheckout: id === 'bundle' }, '', '#report-start');
      history.pushState(reviewState(), '', '#order-review');
    }
    pay.closest('.form-actions').before(issue);
    const ids = new Set((pay.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
    ids.add(issue.id);
    pay.setAttribute('aria-describedby', [...ids].join(' '));
    pay.focus({ preventScroll: true });
    pay.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  pay.addEventListener('click', async () => {
    if (!confirmed || pay.disabled || busy) return;
    if (pendingProfileChanges()) {
      await syncProfileChanges();
      if (confirmed) error('저장 정보가 바뀌었어요. 주문 대상을 다시 확인해 주세요.');
      return;
    }
    const differentPerson = !!root.querySelector('[data-different-person]:checked');
    busy = true; update(); error('');
    const submitted = confirmed;
    const stillConfirmed = () => submitted === confirmed && !pendingProfileChanges();
    const productId = confirmed.productId;
    const agreedAmount = fortuneProduct(productId).price;
    const terms = isQuestionProduct(productId) ? { start: root.dataset.start, confirmedAmount: agreedAmount } : {};
    trackCommerceStep('payment_attempt', productId, method.value, 1, previewReady);
    let orderCreated = false, redirecting = false, ownership;
    try {
      const timing = prepareWindow(nicepaySdk);
      const order = await checkoutPost(api, { ...confirmed, ...terms, ...(differentPerson && { differentPerson }), privacyConsent: true, purchaseConsent: true, consentVersion: '2026-11-26' });
      orderCreated = true;
      if (pendingProfileChanges()) await syncProfileChanges();
      if (!stillConfirmed()) return;
      if (order.status === 'PAID') {
        if (isQuestionProduct(productId)) linkComparisonOrder(order.id, submitted.people[0]);
        track('purchased_reading_reopen', { product_id: productId });
        const reading = bundleExtras(order.productId).includes(productId) ? '&reading=' + productId : '';
        location.assign(`/shop/result/?orderId=${encodeURIComponent(order.id)}${reading}`);
        redirecting = true;
        return;
      }
      if (!matchesNewOrder(order, submitted, agreedAmount)) throw new OrderMismatch();
      if (isQuestionProduct(productId)) linkComparisonOrder(order.id, submitted.people[0]);
      const ended = await payOrder(timing, order.id, method.value, productId, agreedAmount, 1, stillConfirmed);
      if (ended && stillConfirmed()) restartNotice($('[data-purchase-error]'), ended, newOrderUrl(productId));
    } catch (e) {
      if (submitted !== confirmed) return;
      ownership = e.ownership;
      if (ownership) track('checkout_ownership_notice', { product_id: productId, kind: ownership.kind });
      else if (!orderCreated) trackCheckoutError(productId, 'order_create', errorCode(e));
      if (e instanceof UnconfirmedOrder) waitForOrder(e);
      else if (e instanceof OrderMismatch) explainMismatch(agreedAmount);
      else if (e.refreshReading) explainRefresh(e, submitted);
      else error(e.message);
    }
    finally {
      if (!redirecting) {
        busy = false;
        update();
        if (submitted === confirmed) {
          restoreFailedReview();
          if (ownership) showOwnership($('[data-purchase-error]'), ownership, update);
        }
      }
    }
  });
  try { await syncProfileChanges(); await refreshPeople(); } catch { /* 세션 입력은 저장소 없이도 사용할 수 있다. */ }
  const fresh = new URLSearchParams(location.search).get('fresh') === '1';
  for (const slot of slots) {
    if (fresh) { populate(slot, { calendar: 'solar' }, false); continue; }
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
  if (previous) $('#report-start').scrollIntoView({ block: 'start' });
  if (careerPreview && (location.hash === '#family' || previous?.quantity > 1)) bulk.keepQuantityVisible();
  if (reviewHistory && location.hash === '#order-review') {
    history.replaceState(orderState(), '', '#report-start');
    form.scrollIntoView({ block: 'start' });
  }
  if (question && !panel('a').open) putReaderFirst(root);
  if (question) openRequestedComparison(root, id, loadedProfiles.get('a'));
  if (myodEnabled() && (pair || careerPreview)) import('./edition-preview.js').then(m=>m.mountPreviews(root,form,pair,bulk,showQuantityIssue)).catch(()=>{});
  // 입력·무료 견본은 계속 쓸 수 있다. 조회가 끝나기 전에는 추가 상품도 노출하지 않는다.
  const paymentFields = (careerPreview || question || detail)
    ? [...review.querySelectorAll(':scope > :is(.purchase-method, .rd-receipt, .q-extra, .form-actions, .hint, .pay-promise)')]
    : [];
  if (extraOffer) paymentFields.push(extraOffer);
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
    if (config.reason === 'storage_unavailable') {
      status.replaceChildren('주문 저장소를 점검하고 있어요. 결제 내역은 복구 후 ', actionLink('/shop/orders/', '구매 보관함'), '에서 확인해 주세요.');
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
    else (confirmed ? review : form).querySelector('[data-extra-jump], [data-edition-extra], [data-method-choice], .purchase-method select:not([hidden])')?.focus();
  }
  update();
  trackProductStep(root, 'checkout_ready');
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
    if (target.hasAttribute('data-payment-check')) target.scrollIntoView({ block: 'center', behavior: 'instant' });
    lookup();
  }, { once: true });
  $('[data-purchase-error]').after(button);
}
function orderReference(order) {
  const date = new Date(order.createdAt);
  const time = order.createdAt && Number.isFinite(date.getTime())
    ? new Date(date.getTime() + 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ').replaceAll('-', '.') + ' KST'
    : '주문 시각 확인 불가';
  return `${time} · 주문번호\u00a0끝\u00a0${order.id.slice(-8)}`;
}

function newOrderUrl(productId, credits = false) {
  if (productId === 'bundle' && credits) return '/shop/bundle/?fresh=1#family';
  if (productId === 'bundle' || bundleExtras(productId).length) return '/shop/bundle/?fresh=1#report-start';
  if (productId === 'compatibility') return '/compatibility/?fresh=1#report-start';
  if (isEdition(productId)) return `/shop/${productId}/?fresh=1#report-start`;
  return '/shop/';
}

// 같은 상품·금액의 다른 대기 주문만 비교한다. 조회 실패는 빈 목록과 구별한다.
async function pendingPeers(order) {
  if (!order.productId) return [];
  const orders = await api('/orders', undefined, AbortSignal.timeout(10000)).catch(() => null);
  if (!Array.isArray(orders) || orders.some(other => !other?.id || !other.status)) return null;
  return orders.filter(other => other.id !== order.id && other.status === 'PENDING' &&
    other.productId === order.productId && other.amount === order.amount).map(other => other.id);
}

async function mountOrders(root, retry = false) {
  if (!retry && isCheckingPayment()) trackCheckoutError(null, 'payment_return', 'provider_check_required');
  root.textContent = '주문을 불러오는 중입니다.';
  let orders;
  try {
    orders = await api('/orders', undefined, AbortSignal.timeout(10000));
    if (!Array.isArray(orders)) throw new Error('주문 목록 응답 오류');
  } catch {
    root.textContent = '';
    error('구매 내역을 불러오지 못했어요. 잠시 후 다시 확인해 주세요.');
    repeatLookup('구매 내역 다시 불러오기', $('[data-payment-check]:not([hidden])') || root, () => mountOrders(root, true));
    return;
  }
  rememberPurchase(orders);
  const credits = o => o.credits && o.status === 'PAID' ? `<p class="credit-line"><strong>남은 선택권 ${o.remaining}개</strong> · ${o.usableQuantity ?? o.quantity}개 중 ${o.used}개 사용</p>` : '';
  const action = o => o.status !== 'PAID' ? (o.canPay && !o.reason ? '주문 상태 확인 · 결제 이어가기' : '주문 상태 확인') : o.credits ? (o.remaining > 0 ? '사람 등록·PDF 받기' : '풀이 보기·PDF 받기') : '운세 보기·다운로드';
  root.innerHTML = orders.length ? orders.map(o => {
    const reference = esc(orderReference(o));
    const terms = bookOrderTerms(o);
    const status = orderStatus(o);
    return `<article class="card box purchase-order"><div><h2>${esc(o.title)}</h2><p>${o.partialRefund ? '부분 취소 후 ' + won(o.balanceAmount) : won(o.amount)} · ${status}</p>${credits(o)}
      ${terms ? `<p class="order-reference" data-credit-terms>${terms}</p>` : ''}
      <p class="order-reference" data-order-reference>${reference}</p>
      <details><summary>전체 주문번호</summary><p class="hint">${esc(o.id)}</p></details></div>
      <a class="btn ghost" href="/shop/result/?orderId=${encodeURIComponent(o.id)}" aria-label="${action(o)} · ${status} · ${terms ? terms + ' · ' : ''}${reference}">${action(o)}</a></article>`;
  }).join('') : '<section class="card box archive-empty"><h2>아직 구매한 운세가 없습니다.</h2><p>구매한 적이 있다면 결제한 기기와 브라우저인지 확인해 주세요. 쿠키를 삭제했다면 결제 시각과 금액을 준비해 <a href="/contact/">문의해 주세요</a>.</p><p><a href="/shop/">운세 상품 둘러보기</a></p></section>';
}
async function mountResult() {
  const id = new URLSearchParams(location.search).get('orderId')?.trim();
  const status = $('[data-purchase-result-status]');
  const quoteVisible = watchQuote();
  const note = $('[data-purchase-result-note]');
  status.setAttribute('role', 'status');
  const help = '<a href="/shop/orders/">구매 보관함</a> · <a href="/contact/">구매 문의</a>';
  const missing = '결제한 기기와 브라우저에서 확인해 주세요. 결제한 적이 있다면 다시 결제하지 마세요. 주문번호가 없어도 문의할 수 있어요. ';
  if (!id) {
    status.textContent = '주문번호가 없어요. 구매 보관함에서 주문을 선택해 주세요.';
    note.innerHTML = missing + `<span class="order-help-links">${help}</span>`;
    return;
  }
  let selectedMethod;
  let approvalDisputed = false;
  const reference = document.createElement('p');
  reference.className = 'order-reference';
  reference.dataset.orderReference = '';
  $('[data-purchase-result-title]').after(reference);
  const details = document.createElement('p');
  details.className = 'order-reference';
  details.id = 'order-credit-terms';
  details.hidden = true;
  reference.before(details);
  const canRetry = order => order.status === 'PENDING' && order.canPay === true &&
    Number.isSafeInteger(order.amount) && order.amount > 0 && !order.freeAnnual && !order.reason;
  function recheck(message) {
    note.textContent = message;
    if (approvalDisputed) note.innerHTML = help;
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
      note.innerHTML = missing + help;
      if (reviewNotice(e.reason)) {
        status.textContent = reviewNotice(e.reason);
        note.innerHTML = help;
      } else if (e.status === 404) error('이 브라우저에서 주문을 찾지 못했어요.');
      else {
        error('승인 여부를 확인하기 전에는 다시 결제하지 마세요.');
        repeatLookup('주문 상태 다시 확인', status, refresh);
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
    quoteVisible(null);
    $('[data-purchase-result-title]').textContent = order.title;
    reference.textContent = orderReference(order);
    const terms = bookOrderTerms(order);
    details.hidden = !terms;
    details.textContent = order.partialRefund ? `${terms} · 부분 취소 후 ${won(order.balanceAmount)} · 선택권 ${order.usableQuantity}개` : terms;
    if (order.status === 'PAID') {
      status.textContent = '구매한 운세를 불러오고 있어요.';
      note.textContent = '';
      track('order_paid_verified', { product_id: order.productId });
      try {
        await showPaidOrder(order, details);
        receiptHelp(reference, order);
      }
      catch (e) {
        if (e.status === 402) {
          approvalDisputed = true;
          status.textContent = '주문 상태를 다시 확인해 주세요. 같은 주문을 다시 결제하지 마세요.';
          error('결제 확인이 필요합니다.');
          recheck('');
          return;
        }
        status.textContent = '결제가 확인됐어요. 다시 결제하지 마세요.';
        error('풀이를 표시하지 못했어요. 구매 보관함에서 다시 열어 주세요.');
        note.innerHTML = help;
      }
      return;
    }
    status.textContent = order.status === 'REVIEW' ? '승인 결과를 확인하고 있습니다. 같은 주문을 다시 결제하지 마세요.' : '결제가 완료되지 않았습니다.';
    const manual = reviewNotice(order.reason);
    if (manual) {
      status.textContent = manual;
      note.innerHTML = help;
      return;
    }
    if (approvalDisputed && (order.status === 'PENDING' || order.status === 'REVIEW')) {
      status.textContent = '승인 결과를 확인하고 있습니다. 같은 주문을 다시 결제하지 마세요.';
      recheck('');
      return;
    }
    if (order.status === 'REVIEW' || order.reason === 'payment_review') {
      status.textContent = '승인 결과를 확인하고 있습니다. 같은 주문을 다시 결제하지 마세요.';
      recheck('');
      return;
    }
    if (order.status === 'PENDING' && order.freeAnnual && Number.isInteger(order.targetYear)) {
      const link = document.createElement('a');
      link.href = `/year/${order.targetYear}/`;
      link.textContent = `${order.targetYear}년 총운과 점수 무료로 보기`;
      note.replaceChildren(link, ' · ', actionLink('/shop/bundle/', '현재 판매 중인 운세책 구성 보기 · ' + won(fortuneProduct('bundle').price)));
      return;
    }
    if (order.status === 'CANCELLED' || needsNewOrder(order)) {
      restartNotice(note, order, newOrderUrl(order.productId, order.credits));
      return;
    }
    if (order.reason === 'sale_paused') {
      recheck('지금은 이 상품을 결제할 수 없어요. 판매가 재개된 후 주문 상태를 다시 확인해 주세요.');
      return;
    }
    if (!canRetry(order)) {
      recheck('이 주문은 다시 결제할 수 없어요. 구매 보관함에서 승인 상태를 확인해 주세요.');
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
      recheck(config.reason === 'storage_unavailable' ? '주문 저장소를 점검하고 있어요. 잠시 후 다시 확인해 주세요.' : '지금은 결제할 수 없어요. 잠시 후 다시 확인해 주세요.');
      return;
    }
    note.textContent = '결제 알림을 받았다면 다시 결제하지 말고 보관함에서 승인 상태를 확인하세요.';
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
    if (terms) retry.setAttribute('aria-describedby',details.id);
    retry.addEventListener('focus', () => {
      const bottom = $('.m-bottom')?.getBoundingClientRect().top || window.innerHeight;
      if (retry.matches(':focus-visible') && retry.getBoundingClientRect().bottom > bottom) {
        retry.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
    });
    let peers = await pendingPeers(order);
    let guard, confirm;
    function requireConfirmation() {
      guard?.remove();
      guard = document.createElement('div');
      guard.className = 'order-check';
      const message = peers === null ? '다른 대기 주문이 있는지 확인하지 못했어요.' : '상품과 금액이 같은 대기 주문이 여러 건 있어요.';
      const missingYear = terms && (!knownOrderYear(order.targetYear) || !knownOrderYear(order.tojeongYear));
      const guidance = missingYear ? '확인할 수 없는 연도가 있어요. 주문 시각과 번호를 대조하고, 원하는 연도인지 확실하지 않다면 다시 결제하지 말고 구매 문의를 이용해 주세요.' :
        '주문 시각과 번호를 확인하세요. 대상이 확실하지 않다면 결제 내역을 살펴본 뒤 새로 입력하세요.';
      const label = missingYear ? '주문번호와 확인 가능한 주문 정보를 대조했습니다.' :
        order.credits ? '이 주문의 인원과 운세 연도 정보를 확인했습니다.' :
        terms && !order.legacyBundle ? '이 주문의 대상과 3부 연간 운세, 4부 토정비결 연도를 확인했습니다.' : '이 주문의 대상과 상품을 확인했습니다.';
      guard.innerHTML = `<strong id="order-warning">${message}</strong><p id="order-guidance">${guidance}</p>
        ${missingYear ? '<a href="/contact/">구매 문의</a> · ' : ''}
        <a href="${newOrderUrl(order.productId)}">새로 입력하기</a>
        ${terms ? `<p class="order-reference" id="confirm-credit-terms">${terms}</p>` : ''}
        <label><input type="checkbox" data-order-confirm autocomplete="off" aria-describedby="order-warning order-guidance${terms ? ' confirm-credit-terms' : ''}">${label}</label>`;
      confirm = guard.querySelector('input');
      retry.disabled = true;
      confirm.addEventListener('change', () => { retry.disabled = !confirm.checked; });
      field.prepend(guard);
    }
    if (peers === null || peers.length) requireConfirmation();
    retry.addEventListener('click', async () => {
      if (retry.disabled || (confirm && !confirm.checked)) return;
      if (confirm) confirm.disabled = true;
      retry.disabled = method.disabled = true;
      selectedMethod = method.value;
      const timing = prepareWindow(nicepaySdk, true);
      const issue = $('[data-purchase-error]');
      // 대기 주문 재검사로 확인란을 교체하더라도 공통 안내 영역은 보존한다.
      if (field.contains(issue)) retry.after(issue);
      error('');
      // 목록을 기다리는 동안에도 승인·취소될 수 있어 이 주문의 상태를 마지막에 확인한다.
      const current = await pendingPeers(order);
      const latest = await readOrder();
      if (!latest || !canRetry(latest) || latest.amount !== order.amount ||
          latest.productId !== order.productId || latest.quantity !== order.quantity ||
          latest.targetYear !== order.targetYear || latest.tojeongYear !== order.tojeongYear || latest.credits !== order.credits) {
        field.remove();
        retry.remove();
        status.tabIndex = -1;
        status.focus();
        if (!latest) return;
        if (canRetry(latest)) {
          status.textContent = '주문 내용이 바뀌었어요.';
          details.hidden = true;
          recheck(terms ? '상품과 선택한 연도, 결제 금액을 다시 확인해 주세요.' : '상품과 결제 금액을 다시 확인해 주세요.');
          return;
        }
        await display(latest);
        return;
      }
      status.textContent = '결제가 완료되지 않았습니다.';
      // 순서 변경이나 대기 건 감소는 통과시키고, 새 주문과 첫 조회 실패만 다시 확인받는다.
      const changed = current === null ? peers !== null : current.some(id => !peers?.includes(id));
      peers = current;
      if (changed) {
        method.disabled = false;
        requireConfirmation();
        confirm.focus();
        return;
      }
      if (guard && peers?.length === 0) {
        guard.remove();
        guard = confirm = null;
      }
      trackCommerceStep('payment_attempt', order.productId, selectedMethod, order.quantity);
      try {
        const ended = await payOrder(timing, id, selectedMethod, order.productId, order.amount, order.quantity);
        if (ended) {
          field.remove();
          retry.remove();
          restartNotice(note, ended, newOrderUrl(order.productId, order.credits));
          note.querySelector('a').focus();
        }
      } catch (e) {
        if (e instanceof UnconfirmedOrder) {
          field.remove();
          retry.remove();
          recheck(e.message);
          status.tabIndex = -1;
          status.focus();
        } else if (e.refreshReading || e.creditOrder) {
          if (e.creditOrder) explainCreditOrder(e);
          else explainRefresh(e, order);
          retry.after(issue);
          field.remove();
          retry.remove();
          issue.querySelector('a').focus();
        } else if (e instanceof OrderMismatch) {
          explainMismatch(order.amount);
          issue.tabIndex = -1;
          issue.focus({ preventScroll: true });
          issue.scrollIntoView({block:'center',behavior:'instant'});
        } else error(e.message);
      }
      finally {
        method.disabled = false;
        if (confirm) { confirm.disabled = false; confirm.checked = false; }
        retry.disabled = !!confirm;
        if (retry.isConnected && !issue.hidden && document.activeElement !== issue) {
          const target = confirm || retry;
          issue.id ||= 'retry-issue';
          const ids = new Set((target.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
          ids.add(issue.id);
          target.setAttribute('aria-describedby', [...ids].join(' '));
          if (confirm) confirm.closest('label').after(issue);
          else retry.after(issue);
          target.focus({preventScroll:true});
          target.scrollIntoView({block:'center',behavior:'instant'});
        }
      }
    });
    note.after(field, retry);
    quoteVisible(retry, order.productId, order.quantity, true, order.amount);
  }
  await refresh();
}
// 승인된 주문의 같은 판본만 다시 읽는다. 본문이 준비될 때까지 PDF·판본 메뉴를 만들지 않는다.
async function readPaidReport(url, productId) {
  const status = $('[data-purchase-result-status]');
  const issue = $('[data-purchase-error]');
  const note = $('[data-purchase-result-note]');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn ghost report-retry';
  retry.textContent = '본문 다시 불러오기';
  for (;;) {
    try {
      const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw Object.assign(new Error('Report unavailable'), { status: response.status });
      const html = await response.text();
      const template = document.createElement('template');
      template.innerHTML = html;
      const main = template.content.querySelector('main');
      main?.querySelectorAll('script,style,template').forEach(node => node.remove());
      // presentStoredReport가 내보내는 책과 구판 단권만 받는다. 점검 안내도 200일 수 있다.
      if (!main?.matches('.fortune-book[data-book-version], .download-report') || !main.textContent.trim()) {
        throw new Error('Invalid report');
      }
      const restore = retry.isConnected && document.activeElement === status;
      retry.remove();
      note.textContent = '';
      error('');
      return { html, restore, book: main.hasAttribute('data-book-version') };
    } catch (e) {
      trackCheckoutError(productId, 'report_load', errorCode(e));
      if (e.status === 402) {
        retry.remove();
        throw e;
      }
      status.textContent = '결제가 확인됐어요. 다시 결제하지 마세요.';
      error('구매한 풀이의 본문을 불러오지 못했어요.');
      note.before(issue);
      note.innerHTML = '같은 주문의 본문만 다시 불러옵니다. 계속 열리지 않으면 <a href="/contact/">문의해 주세요</a>.';
      const again = retry.isConnected && document.activeElement === status;
      retry.disabled = false;
      note.after(retry);
      if (again) retry.focus();
      await new Promise(resolve => retry.addEventListener('click', () => {
        retry.disabled = true;
        error('');
        status.textContent = '결제가 확인됐어요. 본문을 다시 불러오고 있어요.';
        status.tabIndex = -1;
        status.focus({ preventScroll: true });
        resolve();
      }, { once: true }));
    }
  }
}
async function showPaidOrder(order, details) {
  const id = order.id;
  const next = $('[data-after-purchase]');
  function readyForAccess() {
    rememberPurchase(order);
    if (isQuestionProduct(order.productId)) {
      clearPaidComparison(order, [order.productId, ...bundleExtras(order.productId)]).catch(() => {});
    }
    if ($('[data-handoff="approve"]')) {
      import('./handoff.js').then(m => m.handoffPanel(order)).catch(() => {});
    }
  }
  next.hidden = true;
  const base = `/api/commerce/orders/${encodeURIComponent(id)}/report`;
  let url = base;
  const search = new URLSearchParams(location.search);
  // 여러 사람 묶음: 사람을 고르기 전에는 선택권·명단 화면만 보여 준다.
  let memberParam = '';
  let viewing;
  if (order.members) {
    const index = Number(search.get('member'));
    viewing = order.members.find(m => m.index === index)?.index;
    if (!viewing) {
      readyForAccess();
      mountCredits(order, { api, error, viewing });
      next.hidden = false;
      await trackPurchase(order);
      $('[data-purchase-result-status]').textContent = '구매가 완료되었습니다.';
      $('[data-purchase-result-note]').textContent = order.remaining > 0 ? `운세 볼 사람을 등록해 주세요. 한 사람씩 입력하거나 엑셀 명단을 올리면 사람마다 PDF로 받을 수 있어요.` : '등록한 사람의 풀이를 보거나 PDF로 받으세요.';
      return;
    }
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
  const { html, restore, book } = await readPaidReport(url, order.productId);
  readyForAccess();
  if (viewing) {
    mountCredits(order, { api, error, viewing });
    const who = order.members.find(m => m.index === viewing);
    $('[data-purchase-result-title]').textContent = `${who.index}. ${who.name}의 운세책`;
    const back = document.createElement('a'); back.className = 'sbtn'; back.href = `?orderId=${encodeURIComponent(id)}`;
    back.hash = order.remaining > 0 ? 'credit-registration' : 'credit-reading-' + viewing;
    back.textContent = order.remaining > 0 ? `← 선택권 ${order.remaining}개 남음 · 다른 사람 등록하기` : '← 등록한 사람 목록';
    const bar = document.createElement('div'); bar.className = 'credit-member-bar'; bar.append(back);
    $('[data-purchase-report]').before(bar);
  }
  if (order.productId === 'compatibility') next.querySelector('[data-after=compatibility]')?.remove();
  next.hidden = false;
  if (order.productId === 'bundle' && !book) {
    // 예전 묶음 주문: 세 풀이를 따로 연다.
    if (!order.credits) details.textContent = bookOrderTerms({...order, legacyBundle:true});
    const nav = document.createElement('nav');
    nav.className = 'reading-entry';
    nav.setAttribute('aria-label', '구매한 풀이 선택');
    for (const part of LEGACY_BUNDLE_READINGS) {
      const link = document.createElement('a');
      link.href = `?orderId=${encodeURIComponent(id)}&reading=${part.id}${memberParam}`;
      link.textContent = part.id === 'annual' ? (knownOrderYear(order.targetYear) ? `${order.targetYear}년 신년운세` : '신년운세') : part.title;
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
  await trackPurchase(order);
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    if (!doc) return;
    doc.body.classList.add('report-embedded');
    const main = doc.querySelector('main');
    if (!main) return;
    track('purchased_report_open', { product_id: order.productId });
    if (book) prepareBookReader(main);
    if (isEdition(order.productId) || isEdition(edition)) mountWorksheet(doc);
    if (document.body.hasAttribute('data-questions') && !order.members) nextQuestion(next, order, main);
    const resize = () => { frame.style.height = `${Math.ceil(main.getBoundingClientRect().height) + 8}px`; };
    const observer = new window.ResizeObserver(resize);
    observer.observe(main);
    doc.fonts.ready.then(resize);
    const goTo = target => {
      resize();
      const top = target.closest('.book-jump') || target;
      // 월 카드에서 목차로 거슬러 올라갈 때 나타나는 헤더만큼 책에 여백을 둔다.
      const head = book && document.querySelector('.site-head[data-scroll-header]');
      const inset = head && window.getComputedStyle(head).position === 'sticky' ? head.offsetHeight + 12 : 16;
      window.scrollTo({ top: window.scrollY + frame.getBoundingClientRect().top + top.getBoundingClientRect().top - inset, behavior: 'instant' });
      if (!target.matches('a[href]')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };
    if (book && (order.productId === 'bundle' || combined)) wireCurrentMonth(main, goTo);
    // 큰 iframe 안에서도 목차 링크가 바깥 페이지의 해당 장으로 이동한다.
    doc.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link) return;
      const target = doc.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      if (target.tagName === 'DETAILS') target.open = true;
      requestAnimationFrame(() => goTo(target));
    });
    resize();
    window.addEventListener('pagehide', event => { if (!event.persisted) observer.disconnect(); });
  }, { once: true });
  frame.srcdoc = html; frame.hidden = false;
  // 여러 명 주문은 사람별로, 추가한 강화판은 책별로 PDF를 제공한다.
  const download = $('[data-purchase-download]');
  const viewingMember = memberParam && Number(memberParam.split('=')[1]);
  download.href = viewingMember ? `/api/commerce/orders/${encodeURIComponent(id)}/members/${viewingMember}/pdf` : `/api/commerce/orders/${encodeURIComponent(id)}/pdf`;
  download.textContent = viewingMember ? `${order.members.find(m => m.index === viewingMember).name} PDF 받기` : 'PDF 받기';
  if (combined) {
    const title = key => key === 'book' ? '운세책' : fortuneProduct(key).name.replace(' 강화판', '');
    const pdf = key => title(key) + ' PDF 받기';
    const baseUrl = download.href;
    const pdfUrl = key => key === 'book' ? baseUrl : baseUrl + '?reading=' + key;
    const bookTitle = knownOrderYear(order.targetYear) ? `${order.targetYear}년 내 운세책` : '내 운세책';
    $('[data-purchase-result-title]').textContent = edition === 'book' ? bookTitle : fortuneProduct(edition).name;
    download.textContent = pdf(edition);
    download.href = pdfUrl(edition);
    const group = document.createElement('div');
    group.className = 'q-download';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', `구매한 책 ${parts.length}권 PDF 받기`);
    const current = document.createElement('strong');
    current.textContent = '지금 읽는 책';
    download.before(group);
    group.append(current, download);
    const remaining = parts.filter(([key]) => key !== edition);
    let target = group;
    if (remaining.length > 1) {
      target = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = `다른 책 ${remaining.length}권 PDF 받기`;
      const titles = document.createElement('span');
      titles.textContent = remaining.map(([key]) => title(key)).join(' · ');
      summary.append(titles);
      target.append(summary);
      group.append(target);
    }
    for (const [key] of remaining) {
      const link = document.createElement('a');
      if (remaining.length === 1) link.className = 'btn ghost';
      link.href = pdfUrl(key);
      link.textContent = pdf(key);
      target.append(link);
    }
  }
  download.hidden = false;
  if (restore) {
    const target = $('.reading-entry [aria-current=page]') || $('[data-purchase-result-title]');
    if (target.tagName !== 'A') target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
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
