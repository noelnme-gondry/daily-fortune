import { isEdition } from '../content/editions.js';
import { bundleExtras, fortuneProduct, hasBook } from '../domain/fortune-products.js';
import { PurchaseError } from './fortune-report.js';
import { sha256 } from './nicepay.js';

// 구판 궁합은 '시간 모름'을 선택해도 직전 입력 모드가 남았다. 실제 시각·시진은 바꾸지 않는다.
export function readingFingerprints(normalized) {
  const fingerprint = reading => sha256(JSON.stringify(reading));
  if (normalized.productId !== 'compatibility') return [fingerprint(normalized)];
  let pairs = [[]];
  for (const person of normalized.people) {
    const choices = person.noTime ? [person, { ...person, timeMode: 'branch' }] : [person];
    pairs = pairs.flatMap(pair => choices.map(choice => [...pair, choice]));
  }
  return pairs.map(people => fingerprint({ ...normalized, people }));
}

// 기존 subject와 book 식별자는 그대로 읽는다. 표시 이름은 동일 생일의 다른 사람을
// 자동으로 합치지 않기 위한 신호이며 공개 주문과 오류 응답에 내보내지 않는다.
export function readingScope(normalized, owner, differentPerson = false) {
  const { productId, people, targetYear, tojeongYear } = normalized;
  if (!people || (!hasBook(productId) && !isEdition(productId))) return null;
  const { name, ...subject } = people[0];
  if (subject.noTime) delete subject.timeMode;
  const key = sha256(JSON.stringify([owner, subject]));
  const scope = { subject: key, named: sha256(JSON.stringify([key, name])) };
  if (differentPerson) scope.separate = true;
  if (hasBook(productId)) {
    const bookKey = people => sha256(JSON.stringify({ productId: 'bundle', people, targetYear, tojeongYear }));
    scope.book = bookKey(people);
    if (subject.noTime) scope.previousBook = bookKey([{ ...people[0], timeMode: 'branch' }]);
    scope.targetYear = targetYear;
    scope.tojeongYear = tojeongYear;
  }
  const extras = isEdition(productId) ? [productId] : bundleExtras(productId);
  if (extras.length) scope.editions = Object.fromEntries(extras.map(id => [id, null]));
  return scope;
}

export function withExpiry(scope, report) {
  if (!scope?.editions) return scope;
  return { ...scope, editions: isEdition(report.product.id) ? { [report.product.id]: report.through } : report.through };
}

function validThrough(prior, key) {
  return prior?.editions?.[key] ?? (key === 'career' ? prior?.career :
    prior?.edition?.id === key ? prior.edition.through : null);
}

function conflict(message, kind, missing = []) {
  const error = new PurchaseError(message, 409);
  error.ownership = { kind, missing };
  throw error;
}

export const awaitingApproval = order => order.tid && ['PENDING', 'REVIEW'].includes(order.status);

export function matchingPurchase(orders, scope, config, date, { includeInFlight = false } = {}) {
  if (!scope) return;
  const requested = [...(scope.book ? ['bundle'] : []), ...Object.keys(scope.editions || {})];
  const owned = new Set();
  let similar = false;
  for (const order of orders) {
    if (order.mode !== config.mode || order.clientId !== config.clientId) continue;
    if (order.status !== 'PAID' && !(includeInFlight && awaitingApproval(order))) continue;
    const prior = order.scope;
    const same = prior?.subject === scope.subject;
    const book = scope.book && [scope.book, scope.previousBook].some(id => id && (prior?.book === id || order.fingerprint === id));
    const sameYear = same && scope.book && prior.book && scope.targetYear && order.targetYear === scope.targetYear &&
      order.tojeongYear === scope.tojeongYear;
    const matches = requested.filter(id => id === 'bundle' ? book || sameYear : same && validThrough(prior, id) >= date);
    if (!matches.length) continue;
    const otherName = same && ((prior.named && scope.named && prior.named !== scope.named) || (sameYear && !book));
    if (otherName) {
      if (!scope.separate) similar = true;
      continue;
    }
    if (awaitingApproval(order)) throw new PurchaseError('겹치는 상품의 결제를 확인하고 있어요. 구매 보관함에서 주문 상태를 확인해 주세요.', 409);
    if (matches.length === requested.length) return order;
    matches.forEach(id => owned.add(id));
  }
  if (similar) conflict('같은 출생 정보로 구매한 책이 있어요. 표시 이름만 바꿨다면 보관함에서 열어 주세요.', 'similar');
  if (owned.size) {
    const titles = [...owned].map(id => id === 'bundle' ? '운세책' : fortuneProduct(id).name);
    conflict(`이미 ${titles.join(' · ')} 구매 내역이 있어요.`, 'partial', requested.filter(id => !owned.has(id)));
  }
}
