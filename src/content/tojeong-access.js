import { fortuneProduct } from '../domain/fortune-products.js';
import { tr } from '../i18n/runtime.js';
import { TOJEONG } from './tojeong.js';

// 공유 카드와 토정비결 첫 화면에서 같은 판매 설정과 가격을 쓴다.
export function tojeongAccess(preview) {
  if (!preview) return { label: TOJEONG.h1, scope: TOJEONG.description };
  const { price } = fortuneProduct('bundle');
  return {
    label: tr('토정비결 무료 맛보기', 'Free Tojeong preview'),
    scope: tr(
      `내 괘와 한 해 총운, 음력 1월 풀이까지 무료입니다. 음력 2~12월은 ${price}원 운세책에서 볼 수 있습니다.`,
      `Your reading, annual outlook and lunar month 1 are free. Read lunar months 2–12 in the Korean fortune book (KRW ${price}).`),
  };
}
