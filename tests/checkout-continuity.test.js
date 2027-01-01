import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPaymentMethods, nicepayMethods, NICEPAY_PAYMENT_METHODS } from '../src/domain/payment-methods.js';
import { needsNewOrder, previousItems } from '../src/client/checkout-status.js';
import { prepareWindow, quoteParams } from '../src/client/checkout-metrics.js';
import { bundleId } from '../src/domain/fortune-products.js';

test('배포 전 결제수단 누락 기본값은 카드이며 오타·빈 항목은 비공개로 거절한다', () => {
  assert.doesNotThrow(() => checkPaymentMethods(undefined));
  assert.deepEqual(nicepayMethods(), ['card']);
  const names = NICEPAY_PAYMENT_METHODS.map(m => m.id);
  assert.doesNotThrow(() => checkPaymentMethods(names.join(',')));
  for (const wrong of ['', 'card,', 'private-other,card']) {
    assert.throws(() => checkPaymentMethods(wrong), err => /NICEPAY_METHODS/.test(err.message) && !err.message.includes('private-other'));
  }
});

test('이전 구성은 만료된 묶음의 유효한 품목과 수량만 복원하며 판매 연도·가격·개인 정보는 남기지 않는다', () => {
  const older = { productId:bundleId(['love','money']), quantity:1, targetYear:2026, people:[{}], amount:1, purchaseConsent:true };
  assert.deepEqual(previousItems(older), { productId:older.productId, quantity:1 });
  assert.deepEqual(previousItems({ productId:'bundle', quantity:20, tojeongYear:2026 }), { productId:'bundle', quantity:20 });
  for (const order of [{ ...older, quantity:2 }, { productId:'bundle', quantity:101 }, { productId:'unknown' }, { productId:'bundle' }]) {
    assert.equal(previousItems(order), undefined);
  }
  const held = { status:'PENDING', canPay:false, reason:'expired' };
  assert.equal(needsNewOrder(held), true);
  for (const reason of ['refund_review', 'shop_changed', 'payment_review', 'sale_paused']) {
    assert.equal(needsNewOrder({ ...held, reason }), false);
  }
});

test('노출 견적은 올바른 상품·수량·단가에만 만들고 재시도를 구분한다', () => {
  assert.deepEqual(quoteParams('bundle', 20, true), {
    commerce_version:'5', product_id:'bundle', currency:'KRW', value:15840, quantity_band:'20_plus', checkout_type:'retry',
  });
  assert.equal(quoteParams('bundle', 19).quantity_band, '2_19');
  assert.equal(quoteParams('compatibility', 1).quantity_band, '1');
  assert.equal(quoteParams('bundle_love', 1).value, 1490);
  assert.equal(quoteParams('bundle_love', 2), null);
  assert.equal(quoteParams('unknown', 1), null);
  assert.equal(quoteParams('bundle', 1, true, 1), null);
});

test('주문이 실패해도 병행한 스크립트 오류는 처리되고 결제창을 먼저 호출하지 않는다', async t => {
  const previous = globalThis.window;
  globalThis.window = { performance:globalThis.performance };
  t.after(() => { globalThis.window = previous; });
  let loads = 0, payments = 0;
  const sdk = { requestPay(){ payments++; } };
  const timing = prepareWindow(async () => { loads++; return sdk; });
  assert.equal(loads, 1);
  assert.equal(await timing.sdkAfterOrder(), sdk);
  const failed = prepareWindow(async () => { throw new Error('load error'); });
  await assert.rejects(failed.sdkAfterOrder(), /load error/);
  assert.equal(payments, 0);
});
