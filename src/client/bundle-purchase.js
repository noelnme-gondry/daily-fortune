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
  const many = () => quantity.valueAsNumber > 1;
  function update() {
    const quote = price();
    person.hidden = many();
    checkout.hidden = !many();
    form.querySelector('[data-quantity-decrease]').disabled = !(quantity.valueAsNumber > 1);
    form.querySelector('[data-quantity-increase]').disabled = quantity.valueAsNumber >= BUNDLE_MAX_QUANTITY;
    form.querySelector('[data-quantity-price]').textContent = quote
      ? `${quote.quantity}명 × ${won(quote.unit)}${quote.discount ? ' (' + quote.discount + '% 할인)' : ''} = ${won(quote.total)}`
      : `구매 수량은 1~${BUNDLE_MAX_QUANTITY}명 사이의 정수로 입력해 주세요.`;
    if (many() && quote) checkout.querySelector('[data-bundle-credits-note]').textContent = `결제하면 선택권 ${quote.quantity}개가 생겨요. 한 사람을 등록할 때마다 선택권이 1개씩 줄어듭니다.`;
    submit.textContent = many() && quote ? `동의하고 ${won(quote.total)} 결제하기` : `${won(product.price)} · 주문 내용 확인`;
  }
  quantity.addEventListener('input', update);
  for (const [selector, delta] of [['[data-quantity-decrease]', -1], ['[data-quantity-increase]', 1]]) {
    form.querySelector(selector).addEventListener('click', () => {
      quantity.value = String(Math.min(BUNDLE_MAX_QUANTITY, Math.max(1, (quantity.valueAsNumber || 0) + delta)));
      quantity.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  }
  update();
  return { quantity, price, many, method };
}
