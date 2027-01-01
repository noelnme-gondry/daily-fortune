import { BUNDLE_DISCOUNT_FROM, fortuneProduct, purchasePrice } from '../domain/fortune-products.js';
import { track } from './analytics.js';
import { observeVisible } from './view-tracking.js';
import { popupPreview } from '../domain/book-popup.js';

const seen = new Map();
const quoteWindow = 30 * 60 * 1000;

// 주문번호, 출생 정보, 프로필을 키로 쓰지 않는다. 같은 탭의 같은 견적은 30분 동안 한 번만 센다.
export function quoteParams(productId, quantity, retry = false, amount) {
  const quote = purchasePrice(fortuneProduct(productId), quantity);
  if (!quote || (amount != null && amount !== quote.total)) return null;
  return {
    commerce_version: '5', product_id: productId, currency: 'KRW', value: quote.total,
    quantity_band: quantity === 1 ? '1' : quantity < BUNDLE_DISCOUNT_FROM ? '2_19' : '20_plus',
    checkout_type: retry ? 'retry' : 'new',
  };
}

export function watchQuote() {
  let stop, lastKey;
  return (target, productId, quantity = 1, retry = false, amount) => {
    const params = target && quoteParams(productId, quantity, retry, amount);
    const key = params && `myod:quote:${params.checkout_type}:${productId}:${quantity}:${params.value}`;
    if (lastKey === key) return;
    stop?.();
    lastKey = key;
    if (!key || popupPreview(location.search)) return;
    stop = observeVisible(target, () => {
      if (lastKey !== key) return false;
      const now = Date.now();
      let previous = seen.get(key);
      try { previous ??= Number(sessionStorage.getItem(key)); } catch { /* 이 문서에서만 중복 방지 */ }
      if (previous && now >= previous && now - previous < quoteWindow) return true;
      if (!track('quote_view', { ...params, page_location: location.origin + location.pathname })) return false;
      seen.set(key, now);
      try { sessionStorage.setItem(key, String(now)); } catch { /* 저장 차단 */ }
      return true;
    });
  };
}

// 결제 동의 뒤 스크립트 다운로드만 주문 준비와 겹친다. 주문 실패 때도 비동기 SDK 오류를 처리한다.
export function prepareWindow(load, retry = false) {
  const start = window.performance.now();
  const elapsed = () => Math.max(0, Math.round(window.performance.now() - start));
  let sdkMs, orderMs, prepareAt;
  const loading = load().then(sdk => {
    sdkMs = elapsed();
    return { sdk };
  }, error => ({ error }));
  return {
    async sdkAfterOrder() {
      orderMs = elapsed();
      const result = await loading;
      if (!result.sdk) throw result.error;
      prepareAt = elapsed();
      return result.sdk;
    },
    // requestPay 호출 직전까지의 경과 시간이다. PG 내부 화면이 표시된 시점은 알 수 없다.
    requested() {
      const total = elapsed();
      track('checkout_timing', {
        commerce_version: '5', checkout_type: retry ? 'retry' : 'new',
        order_ready_ms: orderMs, sdk_ready_ms: sdkMs, prepare_ms: total - prepareAt,
        request_pay_ms: total, page_location: location.origin + location.pathname,
      });
    },
  };
}
