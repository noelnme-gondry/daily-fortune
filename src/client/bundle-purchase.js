import { BUNDLE_MAX_QUANTITY, fortuneProduct, purchasePrice } from '../domain/fortune-products.js';

export const won = amount => `${amount.toLocaleString('ko-KR')}원`;

// 1명은 기존처럼 출생 정보를 입력하고 결제한다. 2명 이상은 수량만 고르고 바로 결제해 선택권을 받는다.
export function wireBundlePurchase(form) {
  const quantity = form.querySelector('#purchase-quantity');
  const person = form.querySelector('[data-purchase-person="a"]');
  const checkout = form.querySelector('[data-bundle-checkout]');
  const submit = form.querySelector('[data-purchase-submit]');
  const method = form.querySelector('#bundle-method');
  const product = fortuneProduct('bundle');
  const price = () => purchasePrice(product, quantity.valueAsNumber);
  const many = () => price()?.quantity > 1;
  const total = form.querySelector('[data-quantity-price]');
  function update() {
    const quote = price();
    const credits = quote?.quantity > 1;
    person.hidden = credits;
    checkout.hidden = !credits;
    form.querySelector('[data-quantity-decrease]').disabled = !(quantity.valueAsNumber > 1);
    form.querySelector('[data-quantity-increase]').disabled = quantity.valueAsNumber >= BUNDLE_MAX_QUANTITY;
    total.textContent = quote
      ? `${quote.quantity}명 × ${won(quote.unit)}${quote.discount ? ' (' + quote.discount + '% 할인)' : ''} = ${won(quote.total)}`
      : `구매 수량은 1~${BUNDLE_MAX_QUANTITY}명 사이의 정수로 입력해 주세요.`;
    if (credits) checkout.querySelector('[data-bundle-credits-note]').textContent = `결제하면 선택권 ${quote.quantity}개가 생겨요. 한 사람을 등록할 때마다 선택권이 1개씩 줄어듭니다.`;
    submit.textContent = !quote ? '구매 수량 확인' : credits ? `동의하고 ${won(quote.total)} 결제하기` : `${won(quote.total)} · 주문 내용 확인`;
  }
  quantity.addEventListener('input', update);
  for (const [selector, delta] of [['[data-quantity-decrease]', -1], ['[data-quantity-increase]', 1]]) {
    form.querySelector(selector).addEventListener('click', () => {
      const value = quantity.valueAsNumber || 0;
      const next = delta > 0 ? Math.floor(value) + 1 : Math.ceil(value) - 1;
      quantity.value = String(Math.min(BUNDLE_MAX_QUANTITY, Math.max(1, next)));
      quantity.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  }
  update();
  return { quantity, price, many, method, total };
}
