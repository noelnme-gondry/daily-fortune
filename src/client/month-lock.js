import { fortuneProduct } from '../domain/fortune-products.js';

// 한 문장 뒤에 이어지는 풀이가 어디에 있는지 알리고 주문서로 보낸다.
export const monthLock = (month, lunar = false) => `<p class="month-lock"><span>${month}월 풀이는 운세책 ${lunar ? 4 : 3}부에서 이어져요.</span>
  <a href="/shop/bundle/#report-start">열두 달 모두 읽기 · ${fortuneProduct('bundle').price}원</a></p>`;
