import { lunarOf, solarOfLunar } from '../engine/calendar.js';
import { isEdition } from '../content/editions.js';
import { bundleExtras, fortuneProduct, hasBook } from '../domain/fortune-products.js';
import { PurchaseError } from './fortune-report.js';
import { sha256 } from './nicepay.js';

// 출생일만 다른 달력으로 바꾼다. 이름·성별·시각 입력 방식은 그대로 두고 윤달은 왕복 변환으로 확인한다.
function otherCalendar(person) {
  const { y, m, d, leap } = person;
  if (person.calendar === 'lunar') {
    const date = solarOfLunar(y, m, d, leap);
    return date && { ...person, ...date, calendar: 'solar', leap: false };
  }
  const date = lunarOf(person);
  if (!date) return null;
  const back = solarOfLunar(date.y, date.m, date.d, date.leap);
  return back?.y === y && back.m === m && back.d === d ? { ...person, ...date, calendar: 'lunar' } : null;
}

// 구판 궁합은 '시간 모름'을 선택해도 직전 입력 모드가 남았다. 실제 시각·시진은 바꾸지 않는다.
export function readingFingerprints(normalized) {
  const fingerprint = reading => sha256(JSON.stringify(reading));
  if (normalized.productId !== 'compatibility') return [fingerprint(normalized)];
  let pairs = [[]];
  for (const person of normalized.people) {
    const choices = [person, otherCalendar(person)].filter(Boolean)
      .flatMap(p => p.noTime ? [p, { ...p, timeMode: 'branch' }] : [p]);
    pairs = pairs.flatMap(pair => choices.map(choice => [...pair, choice]));
  }
  return pairs.map(people => fingerprint({ ...normalized, people }));
}

// 기존 subject와 book 식별자는 그대로 읽는다. 표시 이름은 동일 생일의 다른 사람을
// 자동으로 합치지 않기 위한 신호이며 공개 주문과 오류 응답에 내보내지 않는다.
export function readingScope(normalized, owner, differentPerson = false) {
  const { productId, people, targetYear, tojeongYear } = normalized;
  if (!people || (!hasBook(productId) && !isEdition(productId))) return null;
  function identity(person) {
    const { name, ...subject } = person;
    if (subject.noTime) delete subject.timeMode;
    const key = sha256(JSON.stringify([owner, subject]));
    const result = { subject: key, named: sha256(JSON.stringify([key, name])) };
    if (hasBook(productId)) {
      const bookKey = p => sha256(JSON.stringify({ productId: 'bundle', people: [p], targetYear, tojeongYear }));
      result.book = bookKey(person);
      if (person.noTime) result.previousBook = bookKey({ ...person, timeMode: 'branch' });
    }
    return result;
  }
  const alternative = otherCalendar(people[0]);
  const scope = { ...identity(people[0]), alias: alternative ? identity(alternative) : null };
  if (differentPerson) scope.separate = true;
  if (scope.book) Object.assign(scope, { targetYear, tojeongYear });
  const extras = isEdition(productId) ? [productId] : bundleExtras(productId);
  if (extras.length) scope.editions = Object.fromEntries(extras.map(id => [id, null]));
  return scope;
}

export const namedMatch = (scope, key) => !!key && (scope.named === key || scope.alias?.named === key);
export const sameName = (scope, prior) => namedMatch(scope, prior?.named) || namedMatch(scope, prior?.alias?.named);
export const sameBirth = (scope, prior) => !!prior?.subject &&
  (scope.subject === prior.subject || scope.alias?.subject === prior.subject || prior.alias?.subject === scope.subject);
const books = scope => [scope?.book, scope?.previousBook, scope?.alias?.book, scope?.alias?.previousBook].filter(Boolean);

export function withExpiry(scope, report) {
  if (!scope?.editions) return scope;
  return { ...scope, editions: isEdition(report.product.id) ? { [report.product.id]: report.through } : report.through };
}

function validThrough(prior, key) {
  return prior?.editions?.[key] ?? (key === 'career' ? prior?.career :
    prior?.edition?.id === key ? prior.edition.through : null);
}

// 두 주문에 모두 환산 지문이 없고 판본이 겹칠 때에만 재입력으로 확인한다.
export function needsCalendarCheck(order, prior, date) {
  const scope = order.scope;
  if (!scope || Object.hasOwn(scope, 'alias') || prior.credits || (prior.scope && Object.hasOwn(prior.scope, 'alias'))) return false;
  if (scope.book && hasBook(prior.productId) && order.targetYear === prior.targetYear && order.tojeongYear === prior.tojeongYear) return true;
  return Object.keys(scope.editions ?? {}).some(key => validThrough(prior.scope, key) >= date);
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
    const same = sameBirth(scope, prior);
    const book = scope.book && books(scope).some(id => order.fingerprint === id || books(prior).includes(id));
    const sameYear = same && scope.book && prior.book && scope.targetYear && order.targetYear === scope.targetYear &&
      order.tojeongYear === scope.tojeongYear;
    const matches = requested.filter(id => id === 'bundle' ? book || sameYear : same && validThrough(prior, id) >= date);
    if (!matches.length) continue;
    const otherName = same && ((prior.named && scope.named && !sameName(scope, prior)) || (sameYear && !book));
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
