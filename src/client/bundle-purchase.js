import { fortuneProduct, purchasePrice } from '../domain/fortune-products.js';
import { parseRoster } from '../domain/bundle-roster.js';

export const won = amount => `${amount.toLocaleString('ko-KR')}원`;

export function wireBundlePurchase(form) {
  const quantity = form.querySelector('#purchase-quantity');
  const roster = form.querySelector('#purchase-roster');
  const file = form.querySelector('#roster-file');
  const group = form.querySelector('[data-bundle-roster]');
  const person = form.querySelector('[data-purchase-person="a"]');
  const errors = form.querySelector('[data-roster-errors]');
  const product = fortuneProduct('bundle');
  const price = () => purchasePrice(product, quantity.valueAsNumber);
  let parsed = parseRoster('');
  let fileRevision = 0, readingFile = false;
  function update() {
    const quote = price();
    const many = quantity.valueAsNumber > 1;
    group.hidden = !many;
    person.hidden = many;
    form.querySelector('[data-quantity-decrease]').disabled = !(quantity.valueAsNumber > 1);
    form.querySelector('[data-quantity-price]').textContent = quote
      ? `${quote.quantity}명 × ${won(quote.unit)}${quote.discount ? ' (' + quote.discount + '% 할인)' : ''} = ${won(quote.total)}`
      : '구매 수량은 1 이상의 정수로 입력해 주세요.';
    if (many) {
      form.querySelector('[data-roster-count]').textContent = `구매 ${quantity.value}명 · 인식 ${parsed.count}명 · 정상 ${parsed.people.length}명 · 오류 ${parsed.errors.length}행`;
      errors.replaceChildren(...parsed.errors.map(text => { const li = document.createElement('li'); li.textContent = text; return li; }));
    }
  }
  quantity.addEventListener('input', update);
  for (const [selector, delta] of [['[data-quantity-decrease]', -1], ['[data-quantity-increase]', 1]]) {
    form.querySelector(selector).addEventListener('click', () => {
      quantity.value = String(Math.max(1,(quantity.valueAsNumber || 0) + delta));
      update();
    });
  }
  roster.addEventListener('input', () => { fileRevision++; readingFile = false; file.value = ''; parsed = parseRoster(roster.value); update(); });
  file.addEventListener('change', async () => {
    const revision = ++fileRevision, selected = file.files[0];
    readingFile = Boolean(selected);
    if (!selected) return;
    form.querySelector('[data-roster-count]').textContent = '명단을 읽고 있습니다.';
    try {
      const content = await selected.text();
      if (revision !== fileRevision) return;
      roster.value = content;
      parsed = parseRoster(content);
    } catch {
      if (revision !== fileRevision) return;
      roster.value = '';
      parsed = { count:0, people:[], errors:['파일을 읽을 수 없습니다. UTF-8 CSV 또는 엑셀에서 복사한 명단을 사용해 주세요.'] };
    }
    readingFile = false;
    update();
  });
  update();
  return {
    quantity, price,
    subjects() {
      if (!price()) { quantity.focus(); throw Error('유효한 구매 수량을 입력해 주세요.'); }
      if (quantity.valueAsNumber === 1) return null;
      if (readingFile) throw Error('명단을 읽고 있습니다. 잠시 후 다시 확인해 주세요.');
      if (parsed.errors.length || parsed.people.length !== quantity.valueAsNumber) {
        roster.focus();
        throw Error('오류 행을 수정하고 구매 수량과 명단 인원을 맞춰 주세요.');
      }
      return parsed.people;
    },
  };
}
