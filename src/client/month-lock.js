import { fortuneProduct } from '../domain/fortune-products.js';

export const bookLock = (note, label, onBook = false) => `<p class="month-lock"><span>${note}</span>
  <a href="${onBook ? '' : '/shop/bundle/'}#report-start">${label} · ${fortuneProduct('bundle').price}원</a></p>`;
// 한 문장 뒤에 이어지는 풀이가 어디에 있는지 알리고 주문서로 보낸다.
export const monthLock = (month, lunar = false, onBook = false) =>
  bookLock(`${month}월 풀이는 운세책 ${lunar ? 4 : 3}부에서 이어져요.`, '열두 달 모두 읽기', onBook);
