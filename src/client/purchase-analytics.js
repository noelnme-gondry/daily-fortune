import { track } from './analytics.js';
import { validOrderId, fortuneProduct, purchasePrice, bundleExtras, EDITION_EXTRA, BUNDLE_DISCOUNT_FROM } from '../domain/fortune-products.js';
import { popupPreview } from '../domain/book-popup.js';
import { watchPremiumLinks } from './premium-routes.js';
import { observeView } from './view-tracking.js';
import { NICEPAY_PAYMENT_METHODS } from '../domain/payment-methods.js';

const sent = new Set();
const item = (product, quantity = 1, unit = product.price) => ({ item_id: product.id, item_name: product.name, item_category: '프리미엄 운세', price: unit, quantity });
function orderItems(product, quote) {
  const extras = bundleExtras(product.id);
  return extras.length
    ? [item(fortuneProduct('bundle')), ...extras.map(id => ({ ...item(fortuneProduct(id), 1, EDITION_EXTRA), item_variant: 'book_extra' }))]
    : [item(product, quote.quantity, quote.unit)];
}
// 상세 본문 노출과 주문서 준비는 별개다. 새 탭·사전 렌더링 중에는 실제로 연 뒤에만 기록한다.
const productSteps = new Set();
export function trackProductStep(page, event) {
  const id = page.dataset.fortuneProduct;
  if (!id || !['view_item', 'checkout_ready'].includes(event) || productSteps.has(event) ||
      popupPreview(location.search)) return;
  if (document.referrer) {
    const ref = new URL(document.referrer);
    if (ref.origin === location.origin && popupPreview(ref.search)) return;
  }
  productSteps.add(event);
  const show = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', show);
    if (page.isConnected && !page.closest('[hidden], [aria-hidden="true"]') &&
        page.getClientRects().length && window.getComputedStyle(page).visibility === 'visible') {
      trackCommerceStep(event, id);
    }
  };
  if (document.visibilityState !== 'visible') document.addEventListener('visibilitychange', show);
  else show();
}
// 실제 판매 화면의 상품을 기준으로 기존 상세 주소도 같은 묶음으로 집계한다.
export function trackShopPage(path = location.pathname) {
  const base = path.replace(/^\/en(?=\/)/, '');
  if (base === '/shop/') return track('view_shop', { commerce_version: '5' });
  const page = document.querySelector('[data-fortune-product], [data-sale-product]');
  const id = page?.dataset.fortuneProduct || page?.dataset.saleProduct;
  if (!fortuneProduct(id)) return;
  const year = Number(page.dataset.readingYear);
  const tracked = track(`view_${id}`, { commerce_version: '5', ...(year ? { reading_year: year } : {}) });
  trackProductStep(page, 'view_item');
  return tracked;
}
// 미리보기 성공(begin_checkout)과 별도로 1명·선택권 주문 확인을 함께 센다.
export function trackOrderReview(productId, quantity = 1) {
  trackCommerceStep('checkout_review', productId, undefined, quantity);
}
export function trackCommerceStep(event, productId, method, quantity = 1, previewReady) {
  const product = fortuneProduct(productId);
  const quote = purchasePrice(product, quantity);
  const paymentType = NICEPAY_PAYMENT_METHODS.find(m => m.id === method)?.id;
  if (quote && ['view_item', 'checkout_ready', 'checkout_input_start', 'checkout_subject_confirm', 'checkout_review', 'begin_checkout', 'payment_attempt', 'add_payment_info'].includes(event)) track(event, {
    commerce_version: '5', currency: product.currency, value: quote.total, items: orderItems(product, quote), ...(paymentType ? { payment_type: paymentType } : {}),
    ...(['checkout_review', 'payment_attempt'].includes(event) && {
      quantity_band: quantity === 1 ? '1' : quantity < BUNDLE_DISCOUNT_FROM ? '2_19' : '20_plus',
    }),
    ...(event === 'payment_attempt' && { preview_state: previewReady === undefined ? 'retry' : previewReady ? 'preview' : 'direct' }),
  });
}
export function trackCheckoutError(productId, stage, errorCode) {
  const product = fortuneProduct(productId);
  // 수신한 오류 메시지·입력값·주문번호를 진단 이벤트에 포함하지 않는다.
  const stages = ['configuration', 'input', 'preview', 'order_create', 'sdk_load', 'payment_prepare', 'payment_window', 'payment_return', 'report_load'];
  const codes = ['consent_required', 'invalid_input', 'http_4xx', 'http_5xx', 'request_failed', 'provider_cancelled', 'provider_technical', 'provider_unknown', 'provider_check_required'];
  if (!stages.includes(stage) || !codes.includes(errorCode)) return;
  if (errorCode === 'provider_cancelled') track('payment_window_cancel', { checkout_stage: stage });
  // 기존 시계열을 유지하면서 취소와 기술 실패를 별도 필드로 구분한다.
  track('purchase_error', {
    error_kind: errorCode === 'provider_cancelled' ? 'cancel' : stage === 'input' ? 'input' : 'failure',
    commerce_version: '5', checkout_stage: stage, error_code: errorCode, ...(product ? { items: [item(product)] } : {}),
  });
}

const listIds = ['home_reports', 'home_guides', 'shop_catalog', 'reading_footer'];
const listViews = new Set();
let stops = [], listening = false;
function listParams(card) {
  const product = fortuneProduct(card.dataset.commerceItem), list = card.dataset.commerceList;
  if (!product || !listIds.includes(list)) return null;
  const edition = product.id === 'bundle' && list === 'home_reports' && card.querySelector('.m-banner .m-cover')?.dataset.edition;
  return {
    commerce_version: '5', item_list_id: list, items: [{ ...item(product), item_list_id: list }],
    ...(card.dataset.readingOffer && { reading_area: card.dataset.readingOffer }),
    ...(/^\d{4}$/.test(edition) && { promotion_id: `book_${edition}_banner`, creative_slot: 'banner' }),
  };
}
export function initCommerceLists() {
  stops.forEach(stop => stop?.());
  if (popupPreview(location.search)) return;
  stops = watchPremiumLinks();
  for (const card of document.querySelectorAll('[data-commerce-item]')) {
    const params = listParams(card), cta = card.querySelector('[data-commerce-select]');
    if (params && cta) stops.push(observeView(cta, 'view_item_list', listViews, params, `${location.pathname}:${params.item_list_id}:${card.dataset.commerceItem}:${card.dataset.readingOffer || ''}`));
  }
  if (listening) return;
  listening = true;
  document.addEventListener('click', e => {
    if (popupPreview(location.search)) return;
    if (e.target.closest('[data-premium-menu]')) track('premium_menu_click', { commerce_version: '5' });
    const link = e.target.closest('[data-commerce-select]'), card = link?.closest('[data-commerce-item]');
    const params = card && listParams(card);
    if (params) track('select_item', params);
  });
}
// 보고서 권한 재검증 후 호출한다. 테스트 주문·미결제·개인화 제목은 매출에 보내지 않는다.
export async function trackPurchase(order) {
  const product = fortuneProduct(order.productId);
  const quote = purchasePrice(product, order.quantity);
  if (order.mode !== 'live' || order.status !== 'PAID' || order.partialRefund || !quote || order.amount !== quote.total || !validOrderId(order.id)) return false;
  // 무작위 주문번호는 브라우저 밖으로 보내지 않는다. 같은 주문은 다시 열어도 같은 분석 ID를 쓴다.
  let transactionId;
  try {
    const bytes = new globalThis.TextEncoder().encode('myod:analytics:purchase:v1:' + order.id);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    transactionId = 'tx_' + Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
  } catch { return false; }
  const key = `myod:purchase:${transactionId}`;
  if (sent.has(key)) return false;
  // 이전 버전으로 이미 전송한 주문도 제외한다.
  try { if (localStorage.getItem(key) === 'sent' || localStorage.getItem(`myod:purchase:${order.id}`) === 'sent') return false; } catch { /* GA4 transaction_id 중복 방지와 메모리 기록을 사용한다. */ }
  const version = ['annual', 'lifetime', 'tojeong'].includes(product.id) ? '4' : '5';
  if (!track('purchase', { commerce_version: version, transaction_id: transactionId, currency: product.currency, value: order.amount, items: orderItems(product, quote) })) return false;
  sent.add(key);
  // 매출과 통화는 표준 purchase 한 건에서만 집계한다.
  track(bundleExtras(product.id).length > 1 ? 'purchase_bundle_editions' : `purchase_${product.id}`, {
    product_id: product.id,
    ...(Number.isInteger(order.targetYear) ? { reading_year: order.targetYear } : {}),
  });
  try { localStorage.setItem(key, 'sent'); } catch { /* 저장소 접근 제한은 구매에 영향을 주지 않는다. */ }
  return true;
}
