import { isEdition } from '../content/editions.js';
import { fortuneProduct } from '../domain/fortune-products.js';
import { productPath } from '../site/product-path.js';
import { won } from './bundle-purchase.js';

// 서버가 확인한 보유 충돌만 처리한다. 현재 검토 화면을 벗어나면 재확인도 사라진다.
export function showOwnership(issue, ownership, update) {
  const actions = document.createElement('span');
  actions.className = 'order-recovery';
  function link(href, text) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    actions.append(a);
  }
  link('/shop/orders/', '구매한 책 열기');
  if (ownership.kind === 'similar') {
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.dataset.differentPerson = '';
    check.addEventListener('change', update);
    label.append(check, '다른 사람의 새 풀이를 구매할게요');
    actions.append(label);
  } else {
    for (const key of ownership.missing || []) {
      if (key !== 'bundle' && !isEdition(key)) continue;
      const product = fortuneProduct(key);
      link(productPath(key, true), `${product.name} 단품 ${won(product.price)} 보기`);
    }
  }
  issue.append(actions);
  update();
  actions.querySelector('a').focus({ preventScroll: true });
  issue.scrollIntoView({ block: 'center', behavior: 'instant' });
}
