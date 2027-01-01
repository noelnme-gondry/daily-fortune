import { editionIds, isEdition } from '../content/editions.js';
import { fortuneProduct } from '../domain/fortune-products.js';
import { bookPromotion } from './book-promotion.js';
import { languagePath } from './locale.js';
import { productPath } from './product-path.js';
import { portrait, stories } from './reading-presentation.js';

export function reportName(product, ctx) {
  const english = ctx.lang === 'en';
  if (product.id === 'bundle') {
    const book = bookPromotion(ctx.today);
    return english ? `${product.nameEn} · ${book.year}` : book.title;
  }
  return english ? product.nameEn : product.name;
}

function reportTitle(name, { id, price }, english) {
  if (id === 'compatibility') return english
    ? `Two-person saju compatibility · KRW ${price}`
    : `두 사람의 사주 궁합 · ${price}원`;
  if (isEdition(id)) return english
    ? `${name} · 24-month saju reading · KRW ${price}`
    : `${name} · 24개월 사주 PDF ${price}원`;
  return english ? `${name} · KRW ${price}` : `${name} ${price}원`;
}

function reportDescription(product, ctx) {
  const { id, price } = product;
  const english = ctx.lang === 'en';
  if (id === 'compatibility') return english
    ? `A one-time purchase of KRW ${price} covers both people. The Korean saju compatibility PDF compares personality, affection, communication, money and family life.`
    : `두 사람의 사주로 성격·애정·소통·경제·가정의 다섯 분야를 함께 봅니다. 상세 궁합은 두 사람 합계 ${price}원으로, 한 번 결제하면 웹과 PDF로 읽을 수 있어요.`;
  if (id === 'bundle') {
    const { year } = bookPromotion(ctx.today);
    return english
      ? `Get your saju chart, ten-year life cycles, ${year} fortune and Tojeong in one Korean PDF. A personal book costs KRW ${price} per person, paid once.`
      : `타고난 사주와 10년 대운, ${year}년 운세, 토정비결을 한 권에 담았어요. 한 사람당 ${price}원으로 한 번 결제하고 웹과 PDF로 읽어 보세요.`;
  }
  return english
    ? `24-month reading and PDF in Korean · KRW ${price} once. ${stories[id].detailEn}`
    : `${stories[id].detail} 24개월 풀이를 단품 ${price}원에 웹과 PDF로 읽을 수 있어요.`;
}

export function productSearch(product, ctx) {
  const path = productPath(product.id, ctx.cfg.paidReadings);
  const url = ctx.site + languagePath(path, ctx.lang);
  const name = reportName(product, ctx);
  const description = reportDescription(product, ctx);
  const title = reportTitle(name, product, ctx.lang === 'en');
  const mainEntity = { '@id': url + '#product' };
  return {
    title, description, mainEntity, isAccessibleForFree: false,
    ld: [{
      '@type': 'Product', ...mainEntity, url, name, description, sku: product.id,
      mainEntityOfPage: { '@id': url + '#webpage' },
      image: `${ctx.site}/myod/${portrait(product.id)}.webp`,
      // 영어 안내도 한국어 구매 화면에서 결제한다. 단품 가격에 추가 구매 할인은 적용하지 않는다.
      offers: {
        '@type': 'Offer', url: ctx.site + path, price: product.price, priceCurrency: product.currency,
        seller: { '@id': ctx.site + '/#org' },
      },
    }],
  };
}

export function catalogSearch(products, ctx) {
  const url = ctx.site + languagePath('/shop/', ctx.lang);
  const mainEntity = { '@id': url + '#products' };
  const english = ctx.lang === 'en';
  const year = bookPromotion(ctx.today).year;
  const topics = ctx.cfg.questions;
  const book = fortuneProduct('bundle'), pair = fortuneProduct('compatibility');
  const title = english
    ? `${year} Korean fortune book${topics ? ', 24-month guides' : ''} and saju compatibility`
    : `${year}년 운세책${topics ? '·24개월 고민별 강화판' : ''}·두 사람 궁합 PDF`;
  const description = english
    ? `Compare a personal book (KRW ${book.price}) and one compatibility report for two (KRW ${pair.price}). ${topics ? `Explore ${editionIds.length} topic guides. ` : ''}Each includes a Korean PDF.`
    : `운세책은 한 사람당 ${book.price}원, 궁합은 두 사람 합계 ${pair.price}원이에요. ${topics ? `고민별 강화판 ${editionIds.length}종까지 ` : ''}무료 견본을 비교하고 한 번 결제해 PDF로 받아 보세요.`;
  return {
    title, description, pageType: 'CollectionPage', mainEntity,
    ld: [{
      '@type': 'ItemList', ...mainEntity, name: title, numberOfItems: products.length,
      itemListElement: products.map((product, index) => ({
        '@type': 'ListItem', position: index + 1, name: reportName(product, ctx),
        url: ctx.site + languagePath(productPath(product.id, ctx.cfg.paidReadings), ctx.lang),
      })),
    }],
  };
}
