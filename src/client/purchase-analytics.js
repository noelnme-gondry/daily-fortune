import { track } from './analytics.js';
import { validOrderId, fortuneProduct, purchasePrice, bundleExtras, EDITION_EXTRA } from '../domain/fortune-products.js';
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
// 실제 판매 화면의 상품을 기준으로 기존 상세 주소도 같은 묶음으로 집계한다.
export function trackShopPage(path = location.pathname) {
  const base = path.replace(/^\/en(?=\/)/, '');
  if (base === '/shop/') return track('view_shop', { commerce_version: '5' });
  const page = document.querySelector('[data-fortune-product], [data-sale-product]');
  const id = page?.dataset.fortuneProduct || page?.dataset.saleProduct;
  if (!fortuneProduct(id)) return;
  const year = Number(page.dataset.readingYear);
  return track(`view_${id}`, { commerce_version: '5', ...(year ? { reading_year: year } : {}) });
}
export function trackCommerceStep(event, productId, method, quantity = 1) {
  const product = fortuneProduct(productId);
  const quote = purchasePrice(product, quantity);
  const paymentType = NICEPAY_PAYMENT_METHODS.find(m => m.id === method)?.id;
  if (quote && ['view_item', 'checkout_input_start', 'checkout_subject_confirm', 'begin_checkout', 'payment_attempt', 'add_payment_info'].includes(event)) track(event, {
    commerce_version: '5', currency: product.currency, value: quote.total, items: orderItems(product, quote), ...(paymentType ? { payment_type: paymentType } : {}),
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

const listIds = ['home_reports', 'shop_catalog', 'reading_footer'];
const listViews = new Set();
let stops = [], listening = false;
function listParams(card) {
  const product = fortuneProduct(card.dataset.commerceItem), list = card.dataset.commerceList;
  return product && listIds.includes(list) ? { commerce_version: '5', item_list_id: list, ...(card.dataset.readingOffer ? { reading_area: card.dataset.readingOffer } : {}), items: [{ ...item(product), item_list_id: list }] } : null;
}
export function initCommerceLists() {
  stops.forEach(stop => stop?.());
  stops = watchPremiumLinks();
  for (const card of document.querySelectorAll('[data-commerce-item]')) {
    const params = listParams(card), cta = card.querySelector('[data-commerce-select]');
    if (params && cta) stops.push(observeView(cta, 'view_item_list', listViews, params, `${location.pathname}:${params.item_list_id}:${card.dataset.commerceItem}:${card.dataset.readingOffer || ''}`));
  }
  if (listening) return;
  listening = true;
  document.addEventListener('click', e => {
    if (e.target.closest('[data-premium-menu]')) track('premium_menu_click', { commerce_version: '5' });
    const link = e.target.closest('[data-commerce-select]'), card = link?.closest('[data-commerce-item]');
    const params = card && listParams(card);
    if (params) track('select_item', params);
  });
}
// 보고서 권한 재검증 후 호출한다. 테스트 주문·미결제·개인화 제목은 매출에 보내지 않는다.
export function trackPurchase(order) {
  const product = fortuneProduct(order.productId);
  const quote = purchasePrice(product, order.quantity);
  if (order.mode !== 'live' || order.status !== 'PAID' || !quote || order.amount !== quote.total || !validOrderId(order.id)) return false;
  const key = `myod:purchase:${order.id}`;
  if (sent.has(key)) return false;
  try { if (localStorage.getItem(key) === 'sent') return false; } catch { /* GA4 transaction_id 중복 방지와 메모리 기록을 사용한다. */ }
  const version = ['annual', 'lifetime', 'tojeong'].includes(product.id) ? '4' : '5';
  if (!track('purchase', { commerce_version: version, transaction_id: order.id, currency: product.currency, value: order.amount, items: orderItems(product, quote) })) return false;
  sent.add(key);
  // 매출과 통화는 표준 purchase 한 건에서만 집계한다.
  track(bundleExtras(product.id).length > 1 ? 'purchase_bundle_editions' : `purchase_${product.id}`, {
    product_id: product.id,
    ...(Number.isInteger(order.targetYear) ? { reading_year: order.targetYear } : {}),
  });
  try { localStorage.setItem(key, 'sent'); } catch { /* 저장소 접근 제한은 구매에 영향을 주지 않는다. */ }
  return true;
}
