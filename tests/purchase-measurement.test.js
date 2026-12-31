import test from 'node:test';
import assert from 'node:assert/strict';
import { trackCommerceStep, trackOrderReview } from '../src/client/purchase-analytics.js';
import { rememberPurchase } from '../src/client/book-popup.js';
import { POPUP_KEYS } from '../src/domain/book-popup.js';

test('주문 확인·결제 시도는 수량 구간과 미리보기 성공을 분리하고 입력 정보는 기록하지 않는다', t => {
  const before = globalThis.window, hits = [];
  t.after(() => { globalThis.window = before; });
  globalThis.window = { gtag: (_, name, params) => hits.push({ name, ...params }) };
  trackOrderReview('bundle');
  trackCommerceStep('payment_attempt', 'bundle_money', 'card', 1, false);
  trackCommerceStep('payment_attempt', 'compatibility', 'card', 1, true);
  trackCommerceStep('payment_attempt', 'bundle', 'card', 20);
  for (const quantity of [2, 19, 20, 100, 101]) trackOrderReview('bundle', quantity);
  trackOrderReview('compatibility', 2);
  trackOrderReview('이름');
  trackCommerceStep('payment_attempt', 'bundle', '이름', 2, false);
  assert.deepEqual(hits.filter(h => h.name === 'checkout_review').map(h => [h.quantity_band, h.value]),
    [['1', 990], ['2_19', 1980], ['2_19', 18810], ['20_plus', 15840], ['20_plus', 79200]]);
  assert.deepEqual(hits.filter(h => h.name === 'payment_attempt').map(h => [h.preview_state, h.quantity_band, h.value]),
    [['direct', '1', 1490], ['preview', '1', 990], ['retry', '20_plus', 15840], ['direct', '2_19', 1980]]);
  assert.doesNotMatch(JSON.stringify(hits), /이름|transaction_id|begin_checkout|purchase/);
});

test('팝업 기록은 운세책 연도만 남겨 보관함과 맞추고 기존 구매 중복 방지 키는 보존한다', t => {
  const before = globalThis.localStorage, sent = 'myod:purchase:fortune_old';
  t.after(() => { globalThis.localStorage = before; });
  const saved = new Map([[sent, 'sent'], [POPUP_KEYS.bought, '1']]);
  globalThis.localStorage = { getItem: k => saved.get(k) ?? null, setItem: (k,v) => saved.set(k,v) };
  const book = { productId: 'bundle', targetYear: 2027, status: 'PAID', id: 'private', title: '비공개' };
  const years = () => JSON.parse(saved.get(POPUP_KEYS.bought));
  rememberPurchase({ ...book, productId: 'compatibility' });
  assert.deepEqual(years(), []);
  rememberPurchase({ ...book, productId: 'bundle_money' });
  rememberPurchase({ ...book, credits: true, targetYear: 2028 });
  rememberPurchase(book);
  assert.deepEqual(years(), [2027, 2028]);
  rememberPurchase([{ ...book, status: 'PENDING' }, { ...book, status: 'CANCELLED' }, { ...book, targetYear: null },
    { ...book, status: 'REVIEW', targetYear: 2028 }, { ...book, productId: 'money' }]);
  assert.deepEqual(years(), [2028]);
  rememberPurchase([]);
  assert.deepEqual(years(), []);
  assert.equal(saved.get(sent), 'sent');
  globalThis.localStorage = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  assert.doesNotThrow(() => rememberPurchase(book));
});
