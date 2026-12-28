import { editions, editionIds } from '../content/editions.js';
import { READING_CHAPTERS } from './premium-reading.js';
// 가격·구매 단위·실제 목차의 단일 기준. 요청 본문의 가격은 사용하지 않는다.
const BOOK_PRICE = 990;
export const EDITION_EXTRA = 500;

export const validOrderId = id => typeof id === 'string' && /^fortune_[a-f0-9-]{36}$/.test(id);

// 구판에 없는 응답 필드는 비교하지 않는다. 결제 준비 응답의 금액과 번호는 반드시 있어야 한다.
export function matchesNewOrder(order, input, amount) {
  if (typeof order?.id !== 'string' || !order.id.trim() || order.status !== 'PENDING' || order.canPay === false) return false;
  const quantity = input.quantity ?? 1;
  const expected = {
    productId: input.productId, amount, quantity, credits: quantity > 1,
    targetYear: input.targetYear ?? null, tojeongYear: input.tojeongYear ?? null,
  };
  return Object.entries(expected).every(([key,value]) => !Object.hasOwn(order,key) || order[key] === value);
}

export function matchesPayment(payment, orderId, amount) {
  return typeof orderId === 'string' && !!orderId.trim() && payment?.orderId === orderId &&
    Number.isSafeInteger(amount) && amount > 0 && payment.amount === amount;
}

// 판매 화면과 주문 API가 같은 설정을 사용한다. 기존 복구 설정은 명시적인 활성화보다 우선한다.
export function questionProductsEnabled(env) {
  const mode = env.FORTUNE_QUESTION_PRODUCTS ?? (env.RAILWAY_ENVIRONMENT_NAME === 'production' ? '1' : '0');
  return env.FORTUNE_PAID_READINGS !== '0' && mode === '1';
}

// 선택 순서가 달라도 같은 상품으로 취급한다. 기존 bundle_career 주문번호 체계도 읽는다.
export function bundleId(keys) {
  if (!Array.isArray(keys) || keys.length > editionIds.length) return null;
  const selected = editionIds.filter(id => keys.includes(id));
  return selected.length === keys.length ? ['bundle', ...selected].join('_') : null;
}
export function bundleExtras(id) {
  if (typeof id !== 'string' || !id.startsWith('bundle_') || id.length > 100) return [];
  const keys = id.split('_').slice(1);
  return bundleId(keys) === id ? keys : [];
}
export const hasBook = id => id === 'bundle' || bundleExtras(id).length > 0;
export const isQuestionProduct = id => editionIds.includes(id) || bundleExtras(id).length > 0;
const products = Object.freeze([
  ...[
    ...editionIds.map(id => ({ id, name: editions[id].name, nameEn: editions[id].en, people: 1, description: editions[id].description })),
    { id: 'bundle', name: '내 운세책', nameEn: 'Personal fortune book', people: 1, description: '타고난 나, 평생의 인생 흐름, 연간 운세, 토정비결을 990원에 한 권으로 읽어보세요.' },
    { id: 'tojeong', name: '토정비결', nameEn: 'Tojeong', people: 1, description: '한 해의 흐름을 읽고, 내 생활에 맞게 준비하는 시간' },
    { id: 'lifetime', name: '평생 사주', nameEn: 'Lifetime saju', people: 1, description: '타고난 성향을 이해하고, 앞으로의 흐름을 살펴보세요' },
    { id: 'compatibility', name: '궁합', nameEn: 'Compatibility', people: 2, description: '두 사람의 차이를 이해하고, 함께 지낼 방법을 찾아보세요' },
    { id: 'annual', name: '프리미엄 신년운세', nameEn: 'Premium annual fortune', people: 1, description: '일곱 분야의 흐름을 열두 달에 펼쳐 보고, 나에게 맞는 한 해 계획을 세워 보세요.' },
  ].map(p => Object.freeze({ price: BOOK_PRICE, ...p, currency: 'KRW', chapters: READING_CHAPTERS[p.id], includes: READING_CHAPTERS[p.id].map(c => c.title) })),
]);
export function productEdition(product, targetYear) {
  if (product.id !== 'annual') return product;
  return { ...product, name: `${targetYear}년 프리미엄 운세`, nameEn: `${targetYear} premium fortune` };
}
// 이전 단품 ID는 기존 주문의 결제 조회와 파일 복원에 사용한다.
export function fortuneProduct(id) {
  const extras = bundleExtras(id);
  if (!extras.length) return products.find(p => p.id === id) || null;
  const base = products.find(p => p.id === 'bundle');
  const chapters = [base, ...extras.map(fortuneProduct)].flatMap(p => p.chapters);
  const title = extras.length === 1 ? editions[extras[0]].name : '강화판 ' + extras.length + '권';
  return { ...base, id, name: base.name + ' + ' + title, price: BOOK_PRICE + extras.length * EDITION_EXTRA,
    chapters, includes: chapters.map(c => c.title) };
}
export const FORTUNE_PRODUCTS = Object.freeze(products.filter(p => p.id === 'bundle' || p.id === 'compatibility'));
export const forSale = (id, questions) => FORTUNE_PRODUCTS.some(p => p.id === id) || (questions === true && isQuestionProduct(id));
export const bundleReadings = fortuneProduct('bundle').chapters;
// 예전 묶음 주문(세 풀이를 따로 저장)의 풀이 순서
export const LEGACY_BUNDLE_READINGS = READING_CHAPTERS.bundleLegacy;

export const BUNDLE_DISCOUNT_FROM = 20;
export const BUNDLE_DISCOUNT_PERCENT = 20;
// 한 주문에서 만들 수 있는 선택권 수. 명단 PDF를 한 번에 출력할 수 있는 범위로 제한한다.
export const BUNDLE_MAX_QUANTITY = 100;

export function purchasePrice(product, quantity = 1) {
  if (!product || !Number.isSafeInteger(quantity) || quantity < 1 || (quantity !== 1 && product.id !== 'bundle') || quantity > BUNDLE_MAX_QUANTITY) return null;
  const discount = product.id === 'bundle' && quantity >= BUNDLE_DISCOUNT_FROM ? BUNDLE_DISCOUNT_PERCENT : 0;
  const unit = product.price * (100 - discount) / 100;
  const total = unit * quantity;
  // PostgreSQL stores the approved KRW amount as an INTEGER.
  return total <= 2147483647 ? { quantity, unit, total, discount } : null;
}
