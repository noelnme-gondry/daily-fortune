import { bundleYear } from '../domain/book-edition.js';
import { gzipSync, gunzipSync } from 'node:zlib';
import { setImmediate as yieldToServer } from 'node:timers/promises';
import { todayKST } from '../engine/core.js';
import { BUNDLE_MAX_QUANTITY, fortuneProduct, purchasePrice } from '../domain/fortune-products.js';
import { readingScope } from './reading-ownership.js';
import { PurchaseError, normalizeReading, renderReading, bookYears } from './fortune-report.js';

// 2명 이상 묶음은 결제 시점에 대상 없이 선택권만 만든다. 풀이는 결제 후 사람을 등록할 때 생성한다.
export function prepareOrder(input, today) {
  const price = purchasePrice(fortuneProduct(input.productId), input.quantity);
  if (!price) throw new PurchaseError(`구매 수량은 1~${BUNDLE_MAX_QUANTITY}명으로 선택해 주세요.`);
  if (price.quantity === 1) {
    const normalized = normalizeReading(input, today);
    return { price, normalized, build: earlier => renderReading(normalized, today, input.previewArea, false, earlier) };
  }
  const product = fortuneProduct('bundle');
  const normalized = { productId: product.id, quantity: price.quantity, ...bookYears(input, today) };
  return { price, normalized, build: () => ({ product, credits: true, title: `${product.name} · ${price.quantity}명`, normalized }) };
}

export async function buildOrderReport(input, today = todayKST()) {
  const { price, build } = prepareOrder(input, today);
  return { price, report: build() };
}

// 구매 당시 판매한 연도의 풀이를 유지한다. 해가 바뀐 뒤 등록해도 같은 신년운세 연도로 만든다.
const redemptionDay = (order, today) => bundleYear(today) === order.targetYear && order.tojeongYear >= today.y ? today : todayKST(order.createdAt);

// 연도는 주문에서만 보관한다. 출력 때도 회원별 원문을 바꾸거나 현재 연도로 채우지 않는다.
export function withMemberYears(member, order) {
  return { ...member, targetYear: order.targetYear, tojeongYear: order.tojeongYear };
}

export async function buildMemberReports(order, people, today, earlierFor = async () => [], review) {
  if (!Array.isArray(people) || people.length < 1) throw new PurchaseError('등록할 사람의 출생 정보를 입력해 주세요.');
  const day = redemptionDay(order, today);
  const prepared = people.map((person, index) => {
    try {
      if (typeof person?.name !== 'string' || !person.name.trim() || person.name.trim().length > 12) throw new PurchaseError('이름은 1~12자로 입력해 주세요.');
      const normalized = normalizeReading({ productId: 'bundle', people: [person], targetYear: order.targetYear, tojeongYear: order.tojeongYear, privacyConsent: true }, day);
      return { normalized, scope: order.owner ? readingScope(normalized, order.owner) : null };
    } catch (error) {
      if (error instanceof PurchaseError) throw new PurchaseError(people.length > 1 ? `${index + 1}번째 사람 · ${error.message}` : error.message, error.status);
      throw error;
    }
  });
  review?.(prepared);
  const members = [];
  for (const { normalized, scope } of prepared) {
    const report = renderReading(normalized, day, undefined, false, await earlierFor(normalized, scope));
    members.push(withMemberYears({
      name: report.normalized.people[0].name, content: gzipSync(JSON.stringify(report.reports)).toString('base64'),
      ...(scope ? { namedKey: scope.named } : {}),
    }, order));
    await yieldToServer();
  }
  return members;
}

export function memberReports(member) {
  return JSON.parse(gunzipSync(Buffer.from(member.content, 'base64')).toString());
}
