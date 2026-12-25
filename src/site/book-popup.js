import { bookPromotion } from './book-promotion.js';
import { fortuneProduct } from '../domain/fortune-products.js';
import { isEnglish } from '../i18n/runtime.js';

const target = '/shop/bundle/#report-start';
const foot = `<div class="book-popup-foot"><button type="button" data-popup-day>하루 동안 보지 않기</button><button type="button" data-popup-close>닫기</button></div>`;

function homePopup(year, price) {
  return `<dialog class="book-popup" data-book-popup="home" data-edition="${year}" aria-labelledby="book-popup-title">
  <div class="book-popup-poster"><p aria-hidden="true">M.Y.O.D</p><strong aria-hidden="true">${year}</strong><img src="/myod/book-popup.webp" width="960" height="753" loading="lazy" alt=""></div>
  <div class="book-popup-deal">
    <h2 id="book-popup-title" tabindex="-1" autofocus>${year}년 신년운세<br>+ 평생 사주 + 토정비결</h2>
    <p class="book-popup-price"><em>단독</em><b>${price}원!</b><span>한 번 결제<br>PDF 한 권</span></p>
    <a class="book-popup-buy" data-popup-buy href="${target}">${price}원에 내 운세책 받기 <span aria-hidden="true">↗</span></a>
  </div>
  ${foot}
</dialog>`;
}

function zodiacPopup(year, price) {
  return `<aside class="book-mini" data-book-popup="zodiac" data-edition="${year}" aria-labelledby="book-mini-title" hidden>
  <div class="book-mini-body">
    <img src="/myod/cover.webp" width="320" height="480" loading="lazy" alt="">
    <div><p>띠 말고 내 생일로 보는</p><h2 id="book-mini-title">${year}년 신년운세<br>+ 평생 사주 + 토정비결</h2></div>
    <a class="book-popup-buy" data-popup-buy href="${target}">단독 ${price}원 · 내 운세책 받기 <span aria-hidden="true">↗</span></a>
  </div>
  ${foot}
</aside>`;
}

// 신년운세를 파는 기간(2월 말까지)의 한국어 화면에만 넣는다. 기간이 지나면 저절로 빠진다.
export function bookPopup(page, ctx) {
  if (isEnglish() || page.noindex) return '';
  const { year, newYear } = bookPromotion(ctx.today);
  if (!newYear) return '';
  const { price } = fortuneProduct('bundle');
  if (page.path === '/') return homePopup(year, price);
  return page.section === '/tti/' ? zodiacPopup(year, price) : '';
}
// 띠별 본문을 다 읽은 자리. 작은 팝업은 이 지점을 지난 뒤에 뜬다.
export const bookReadEnd = '<div class="zodiac-read-end" data-book-read-end></div>';
