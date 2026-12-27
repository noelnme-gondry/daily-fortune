import { fortuneProduct } from '../domain/fortune-products.js';
import { tr } from '../i18n/runtime.js';

// 무료 계산기와 운세책 1·2부의 경계를 입구부터 결과까지 같은 기준으로 안내한다.
export function lifetimeAccess() {
  const { price, chapters } = fortuneProduct('bundle');
  const freeLabel = tr('무료', 'Free');
  const bookLabel = tr(`${price}원 운세책 PDF`, `Korean PDF book (KRW ${price})`);
  const freeScope = tr('타고난 기질, 오행의 균형, 지금 지나는 10년 대운', 'Your traits, element balance and current ten-year cycle');
  const bookScope = tr('일과 적성, 재물, 연애와 결혼, 건강, 평생 대운', 'Work, money, relationships, well-being and all ten-year cycles');
  const free = `${freeLabel} · ${freeScope}`;
  const book = `${bookLabel} · ${bookScope}`;
  return { price, chapters, free, book, freeLabel, bookLabel, freeScope, bookScope, description: `${free}. ${book}.` };
}
