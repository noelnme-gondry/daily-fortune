import { installHandoff } from './handoff.js';
import { handoffOptions } from '../domain/handoff.js';
import { orderAttribution } from '../domain/campaign.js';
import { isEdition } from '../content/editions.js';
import { bundleYear } from '../domain/book-edition.js';
import { todayKST, isoDate } from '../engine/core.js';
import { validOrderId, BUNDLE_MAX_QUANTITY, LEGACY_BUNDLE_READINGS, forSale, hasBook, bundleExtras, isQuestionProduct, fortuneProduct, productEdition } from '../domain/fortune-products.js';
import express from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import { createOrderStore } from './file-orders.js';
import { isSameShop, paymentHold, holdError, usableQuantity, recordBalance } from './order-status.js';
import { createFortuneReport, PurchaseError, normalizeReading, renderReading } from './fortune-report.js';
import { presentStoredReport, REPORT_CSP } from './premium-report.js';
import { awaitingApproval, namedMatch, needsCalendarCheck, sameBirth, sameName, readingFingerprints, readingScope, withExpiry, matchingPurchase } from './reading-ownership.js';
import { prepareOrder, buildMemberReports, memberReports, withMemberYears } from './group-order.js';
import { nicepayConfig, createNicepayGateway, sha256, matchesSignature, verifyNicepayPayment } from './nicepay.js';
import { createPostgresOrderStore } from './postgres-orders.js';
import { rosterTemplateCsv, rosterTemplateXlsx } from '../domain/roster-file.js';
import { duplicateMemberPositions } from '../domain/bundle-roster.js';

export { createOrderStore };

function requireSaleProduct(input, config) {
  if (!forSale(input?.productId, config.questions)) throw new PurchaseError('상품 구성이 바뀌었습니다. 운세 상품 목록에서 다시 선택해 주세요.', 409);
}
function publicOrder(o, time, config) {
  const reason = paymentHold(o, time, config);
  const status = reason === 'shop_changed' ? 'REVIEW' : o.status;
  return {
    id: o.id, productId: o.productId, targetYear: o.targetYear,
    ...((hasBook(o.productId) || o.credits) && Number.isInteger(o.tojeongYear) ? { tojeongYear: o.tojeongYear } : {}),
    ...(o.productId === 'bundle' && (o.legacyBundle || (o.reports && !o.reports.book &&
      LEGACY_BUNDLE_READINGS.every(part => o.reports[part.id]))) ? { legacyBundle: true } : {}),
    ...(o.credits ? { credits: true } : {}),
    ...(status === 'PAID' && o.settlement?.balance < o.amount && {
      partialRefund: true, balanceAmount: o.settlement.balance, usableQuantity: usableQuantity(o),
    }),
    freeAnnual: reason === 'retired_annual', title: o.title, amount: o.amount, quantity: o.quantity ?? 1,
    status, mode: o.mode, createdAt: o.createdAt, canPay: status === 'PENDING' && !reason,
    ...(reason && { reason }),
  };
}
// 결제 전 명단을 받던 이전 단체 주문(members 내장)과 선택권 주문(별도 저장)을 같은 목록으로 읽는다.
const legacyMembers = o => o.members.map((m, i) => ({ index: i + 1, name: m.name }));
async function memberList(o, db) { return o.members ? legacyMembers(o) : o.credits ? db.members(o.id) : []; }
const remainingOf = (o, used) => o.credits ? Math.max(0, usableQuantity(o) - used) : 0;

// 기존 파일 저장소와 테스트용 저장소도 같은 목록 계약으로 읽는다.
async function orderList(store, owner) {
  if (store.summaries) return store.summaries(owner);
  const orders = [...await store.own(owner)];
  for (const [index, order] of orders.entries()) {
    if (order.status === 'PAID' && (order.credits || order.members)) {
      orders[index] = { ...order, used: (await memberList(order, store)).length };
    }
  }
  return orders;
}

const purchaseKeys = (db, owner) => db.purchaseKeys ? db.purchaseKeys(owner) : db.own(owner);

function requestRefresh(message) {
  const error = new PurchaseError(message, 409);
  error.refreshReading = true;
  throw error;
}

// 앞서 읽은 원고의 주문 번호와 선택권 등록 순번만 대조한다. 재생성을 위해 이름·생년월일을 별도로 저장하지 않는다.
const adviceKey = earlier => earlier.length ? sha256(JSON.stringify(earlier.map(o => o.memberIndex ? `${o.id}:${o.memberIndex}` : o.id).sort())) : null;

export function createCommerceService({ config, store, gateway, now = Date.now }) {
  const locks = new Map();
  async function lock(key, fn) {
    const previous = locks.get(key) || Promise.resolve();
    const task = previous.catch(() => {}).then(() => store.withLock ? store.withLock(key, fn) : fn(store));
    locks.set(key, task);
    try { return await task; } finally { if (locks.get(key) === task) locks.delete(key); }
  }
  const ready = () => { if (!config.enabled) throw holdError('sale_paused', 503); };
  const requireLibrary = () => {
    if (!store || !(config.canRead ?? (config.enabled || (config.clientId && config.secretKey)))) {
      throw new PurchaseError('주문 상태를 확인할 수 없어요. 잠시 후 보관함에서 다시 확인해 주세요.', 503);
    }
  };
  const owned = async (id, owner, db) => { const o = await db.get(id); if (o.owner !== owner) throw new PurchaseError('이 브라우저의 주문이 아닙니다.', 404); return o; };
  const sameShop = o => isSameShop(o, config);
  // 생일만 같은 다른 사람(별도 구매로 확인한 경우 포함)의 조언은 섞지 않는다.
  function earlierOrders(orders, scope) {
    if (!scope?.named) return { history: [] };
    const history = [];
    let needsLegacyCheck = false;
    for (const o of orders) {
      if (o.status !== 'PAID' || !sameShop(o)) continue;
      if (sameBirth(scope, o.scope)) {
        if (sameName(scope, o.scope)) history.push(o);
        // 구판은 이름이 달라도 같은 생일의 원고를 참조했다.
        else needsLegacyCheck = true;
      }
      // 선택권은 조언 이력에만 사용한다. 권리 판정용 scope에는 넣지 않는다.
      for (const member of o.memberKeys ?? []) {
        if (namedMatch(scope, member.namedKey)) history.push({ id: o.id, memberIndex: member.index });
      }
    }
    return { history, needsLegacyCheck };
  }
  async function earlierBooks(history, db) {
    const earlier = [];
    for (const o of history) {
      if (o.memberIndex) {
        const reports = memberReports(await db.member(o.id, o.memberIndex));
        earlier.push(reports.book);
        continue;
      }
      const saved = o.reports || !db.purchaseKeys ? o : await db.get(o.id);
      earlier.push(...Object.values(saved?.reports ?? {}).filter(html => typeof html === 'string'));
    }
    return earlier;
  }
  async function currentReports(order, { history, needsLegacyCheck }, db, build) {
    if (order.status !== 'PENDING' || order.tid || !order.reports?.book || !order.scope?.named) return order;
    const adviceHistory = adviceKey(history);
    const legacy = needsLegacyCheck && !Object.hasOwn(order, 'adviceHistory');
    if (!legacy && (order.adviceHistory ?? null) === adviceHistory) return order;
    if (!build) requestRefresh('이전 구매 내역을 반영하려면 상품 페이지에서 같은 출생 정보를 다시 입력해 주세요. 기존 주문의 풀이를 갱신할 수 있어요.');
    const { reports } = build(await earlierBooks(history, db));
    const updated = { ...order, reports, adviceHistory };
    if (db.updatePendingReports) await db.updatePendingReports(order, reports, adviceHistory);
    else await db.put(updated);
    return updated;
  }
  const requireSameShop = o => { if (!sameShop(o)) throw holdError('shop_changed'); };
  function showCreditOrder({ id, status, reason }) {
    const message = status === 'CANCELLED' ? '이 선택권 주문은 취소됐어요. 수량과 연도를 확인하고 새로 주문해 주세요.' :
      status === 'PAID' ? '앞서 결제한 선택권의 승인이 확인됐어요. 기존 주문에서 이용해 주세요.' :
        '같은 인원과 연도의 선택권 결제를 확인 중입니다. 다시 결제하지 말고 기존 주문을 확인해 주세요.';
    const error = reason === 'refund_review' ? holdError(reason) : new PurchaseError(message, 409);
    if (status === 'REVIEW') error.reason ??= 'payment_review';
    error.creditOrder = id;
    if (status === 'CANCELLED') error.creditCancelled = true;
    throw error;
  }
  async function creditStatus(order, db) {
    if (!awaitingApproval(order)) return order;
    try {
      const current = await refresh(await db.get(order.id), db);
      return { id: current.id, status: current.status, reason: paymentHold(current, now(), config) };
    }
    catch (error) { return { id: order.id, status: 'REVIEW', reason: error.reason }; } // PG나 저장소가 응답하지 않으면 새 거래 승인을 보류한다.
  }
  // 정상 구매가 끝난 선택권은 추가 구매할 수 있다. 응답이 유실된 거래만 먼저 확인한다.
  async function checkCreditRetry(orders, request, db) {
    for (const prior of orders) {
      if (!prior.credits || !sameShop(prior) || !awaitingApproval(prior) || prior.quantity !== request.quantity ||
          prior.targetYear !== request.targetYear || prior.tojeongYear !== request.tojeongYear) continue;
      const current = await creditStatus(prior, db);
      if (current.status !== 'CANCELLED') showCreditOrder(current);
    }
  }
  // 결제창을 띄운 뒤에도 다른 주문이 먼저 승인되거나 한국 날짜가 바뀔 수 있다.
  async function checkPayable(o, db) {
    requireSameShop(o);
    // 다른 탭이 같은 주문을 처리했다면 거래번호가 있는 원주문은 조회만 한다.
    if (o.credits && (o.tid || o.status !== 'PENDING')) showCreditOrder(await creditStatus(o, db));
    const orders = await purchaseKeys(db, o.owner);
    if (o.credits) await checkCreditRetry(orders, o, db);
    const time = now();
    const reason = paymentHold(o, time, config);
    if (reason) throw holdError(reason);
    if (o.status !== 'PENDING') throw new PurchaseError('구매 보관함에서 주문 상태를 확인해 주세요.', 409);
    if (o.credits) return;
    const keys = o.pairKeys || [o.fingerprint];
    const reserved = orders.filter(prior => sameShop(prior) && (prior.status === 'PAID' || awaitingApproval(prior)));
    const duplicate = reserved.find(prior => keys.includes(prior.fingerprint) || prior.pairKeys?.includes(o.fingerprint));
    if (duplicate && awaitingApproval(duplicate)) throw new PurchaseError('겹치는 상품의 결제를 확인하고 있어요. 구매 보관함에서 주문 상태를 확인해 주세요.', 409);
    const date = isoDate(todayKST(time));
    if (duplicate || matchingPurchase(orders, o.scope, config, date, { includeInFlight: true })) {
      throw new PurchaseError('이미 구매한 풀이입니다. 구매 보관함에서 열어 주세요.', 409);
    }
    // 양쪽이 모두 구판이면 저장된 지문만으로 달력·시간 모름의 입력 방식 차이를 알 수 없다.
    if (reserved.some(prior => needsCalendarCheck(o, prior, date))) {
      requestRefresh('기존 구매와 대조하려면 상품 페이지에서 출생 정보를 다시 입력해 주세요.');
    }
    if (o.productId === 'compatibility' && !o.calendarChecked && reserved.some(prior => prior.productId === 'compatibility' && !prior.calendarChecked)) {
      requestRefresh('기존 궁합 구매와 대조하려면 상품 페이지에서 두 사람의 출생 정보를 다시 입력해 주세요.');
    }
    await currentReports(o, earlierOrders(orders, o.scope), db);
  }
  async function settle(o, payment, db) {
    let paid;
    try { paid = verifyNicepayPayment(payment, o, config); }
    catch {
      // 이미 승인했던 선택권도 대조가 실패한 동안은 목록에서 잔여 수를 숨기고 같은 주문의 재청구를 막는다.
      o.status = 'REVIEW';
      await db.put(o);
      throw holdError(paymentHold(o, now(), config));
    }
    const balance = payment.balanceAmt;
    if (paid && recordBalance(o, balance, now())) {
      o.status = 'PAID';
    } else if (payment.status === 'partialCancelled') {
      // 미사용 선택권만 정수 단위로 차감한다. 잔액보다 이미 제공한 책이 많으면 개별 대상은 추정하지 않는다.
      const valid = balance > 0 && balance < o.amount && recordBalance(o, balance, now());
      const quantity = valid && usableQuantity(o);
      if (!valid) {
        o.settlement ??= { balance: o.status === 'PAID' ? o.amount : null, days: {} };
        o.settlement.refundReview = true;
      }
      o.status = quantity && (await db.members(o.id)).length <= quantity ? 'PAID' : 'REVIEW';
    } else if (payment.status === 'cancelled' && balance === 0 && recordBalance(o, 0, now())) {
      o.status = 'CANCELLED';
    } else if (['expired', 'failed'].includes(payment.status) && !o.settlement && o.status !== 'PAID') {
      o.status = 'CANCELLED';
    } else {
      // 승인 여부가 불명확하거나 확인한 잔액이 증가하면 재결제나 추가 등록을 열지 않는다.
      o.status = 'REVIEW';
    }
    await db.put(o);
    return o;
  }
  async function refresh(o, db) {
    requireSameShop(o);
    if (!o.tid) {
      if (o.status === 'PAID' && config.mode === 'live') throw new PurchaseError('결제 승인 정보를 다시 확인해 주세요.', 402);
      return o;
    }
    return settle(o, await gateway.lookup(o.tid), db);
  }
  return {
    async create(input, owner) {
      ready();
      if (input.purchaseConsent !== true) throw new PurchaseError('상품과 단건 결제 금액을 확인해 주세요.');
      requireSaleProduct(input, config);
      return lock(`owner:${owner}`, async db => {
        const createdAt = now(), today = todayKST(createdAt);
        const { normalized, price, build } = prepareOrder(input, today);
        const date = isoDate(today);
        if (isQuestionProduct(input.productId) && (input.start !== date || input.confirmedAmount !== price.total)) {
          throw new PurchaseError('기준일이나 결제 금액이 바뀌었습니다. 새로고침하고 다시 확인해 주세요.', 409);
        }
        const credits = price.quantity > 1;
        const fingerprints = readingFingerprints(normalized);
        const scope = !credits ? readingScope(normalized, owner, input.differentPerson === true) : null;
        const fresh = o => o.status === 'PENDING' && now() - o.createdAt < 24 * 60 * 60 * 1000;
        // 같은 대상의 단건은 결제한 주문도 다시 연다. 선택권은 매번 새로 사므로 아직 결제하지 않은 주문만 이어 쓴다.
        const orders = await purchaseKeys(db, owner);
        if (credits) await checkCreditRetry(orders, normalized, db);
        if (scope) {
          const owned = matchingPurchase(orders, scope, config, date);
          if (owned) return db.purchaseKeys ? db.get(owned.id) : owned;
        }
        const matching = orders.filter(o => sameShop(o) && fingerprints.includes(o.fingerprint));
        const paid = !credits && matching.find(o => o.status === 'PAID');
        if (paid) return db.purchaseKeys ? db.get(paid.id) : paid;
        const existing = matching.find(o => fresh(o) && (credits ? !o.tid : !scope?.separate || o.scope?.separate));
        const earlier = earlierOrders(orders, scope);
        if (existing) {
          let saved = db.purchaseKeys ? await db.get(existing.id) : existing;
          if (saved.tid) return saved;
          if (saved.productId === 'compatibility' && !saved.calendarChecked) {
            const updated = { ...saved, pairKeys: fingerprints, calendarChecked: true };
            if (db.bindPairKeys) await db.bindPairKeys(saved, fingerprints);
            else await db.put(updated);
            return updated;
          }
          if (scope && saved.scope && !Object.hasOwn(saved.scope, 'alias')) {
            const updated = { ...saved, scope: { ...saved.scope, alias: scope.alias } };
            if (db.bindCalendarAlias) await db.bindCalendarAlias(saved, scope.alias);
            else await db.put(updated);
            saved = updated;
          }
          return currentReports(saved, earlier, db, build);
        }
        const state = randomBytes(32).toString('hex');
        const report = build(await earlierBooks(earlier.history, db));
        const order = {
          id: `fortune_${randomUUID()}`, owner, productId: report.product.id, targetYear: report.normalized.targetYear,
          ...(hasBook(report.product.id) ? { tojeongYear: report.normalized.tojeongYear } : {}),
          amount: price.total, title: report.title, ...(scope ? { scope: withExpiry(scope, report) } : {}),
          ...(credits ? { credits: true, quantity: price.quantity } : report.reports ? { reports: report.reports } : { html: report.html }),
          ...(scope ? { adviceHistory: adviceKey(earlier.history) } : {}),
          ...(normalized.productId === 'compatibility' ? { pairKeys: fingerprints, calendarChecked: true } : {}),
          fingerprint: fingerprints[0], state, status: 'PENDING', createdAt, mode: config.mode, clientId: config.clientId,
          ...orderAttribution(input),
          consentVersion: ['2026-12-01', '2026-11-26', '2026-11-23'].includes(input.consentVersion) ? input.consentVersion : '2026-11-16',
        };
        await db.put(order);
        return order;
      });
    },
    async callback(body, state, verifiedReturn) {
      ready();
      const { owner } = await store.get(body.orderId);
      return lock(`owner:${owner}`, async db => {
        const o = await owned(body.orderId, owner, db);
        requireSameShop(o);
        if (typeof state !== 'string' || !matchesSignature(sha256(state), sha256(o.state))) throw new PurchaseError('결제 요청을 확인할 수 없습니다.', 403);
        // 외부 복귀 요청의 state가 맞을 때만 주문 화면으로 연결한다. 열람은 원 브라우저에서 다시 검증한다.
        verifiedReturn?.(o.id);
        if (body.authResultCode !== '0000') throw new PurchaseError('결제가 완료되지 않았습니다. 구매 보관함에서 다시 시도해 주세요.');
        if (body.clientId !== config.clientId || String(body.amount) !== String(o.amount) || typeof body.authToken !== 'string' || !matchesSignature(body.signature, sha256(`${body.authToken}${body.clientId}${body.amount}${config.secretKey}`))) throw new PurchaseError('결제 인증 정보가 일치하지 않습니다.', 409);
        if (typeof body.tid !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(body.tid) || (o.tid && o.tid !== body.tid)) throw new PurchaseError('결제 거래번호를 확인해 주세요.', 409);
        if (o.status === 'CANCELLED') throw new PurchaseError('취소된 주문입니다. 상품을 다시 선택해 주세요.', 409);
        let payment;
        if (o.tid) {
          // 이미 승인 요청을 보냈을 수 있는 거래는 조회로만 복구하며 재청구하지 않는다.
          payment = await gateway.lookup(o.tid);
        } else {
          await checkPayable(o, db);
          o.tid = body.tid;
          await db.put(o); // 승인 전에 거래번호를 보존: 응답 유실·재시작 시 조회로 복구한다.
          // Server 승인 모델은 인증 검증 → 승인 순서다. 승인 전에는 조회할 거래가 없을 수 있다.
          try {
            payment = await gateway.approve(o.tid, o.amount);
            if (!verifyNicepayPayment(payment, o, config) && payment.status !== 'partialCancelled') throw new PurchaseError('결제가 승인되지 않았습니다.', 409);
          }
          catch (e) {
            // 응답만 유실됐거나 중복 콜백이 도착했으면 이미 승인된 동일 거래를 복구한다.
            let recovered = false;
            try { const p = await gateway.lookup(o.tid); if (verifyNicepayPayment(p, o, config) || p.status === 'partialCancelled') { payment = p; recovered = true; } } catch { /* 불확실한 거래는 아래 망취소로 보상 */ }
            if (!recovered) {
              try { await gateway.netCancel(o.id); o.status = 'CANCELLED'; } catch { o.status = 'REVIEW'; }
              await db.put(o);
              throw e;
            }
          }
        }
        await settle(o, payment, db);
        if (o.status !== 'PAID') throw holdError(paymentHold(o, now(), config) || 'payment_review');
        return o.id;
      });
    },
    async list(owner) {
      requireLibrary();
      const rows = await orderList(store, owner);
      return rows.map(o => ({
        ...publicOrder(o, now(), config),
        ...(o.used == null || !sameShop(o) ? {} : { used: o.used, remaining: remainingOf(o, o.used) }),
      }));
    },
    async get(id, owner, full = false) {
      requireLibrary();
      return lock(`owner:${owner}`, async db => {
        const order = await refresh(await owned(id, owner, db), db);
        if (full && paymentHold(order, now(), config) === 'refund_review') throw holdError('refund_review', 402);
        if (full && order.status !== 'PAID') throw new PurchaseError('결제 승인 후 상세 풀이와 다운로드를 이용할 수 있습니다.', 402);
        if (full) return order;
        if (order.status !== 'PAID' || !(order.credits || order.members)) return publicOrder(order, now(), config);
        const members = await memberList(order, db);
        return { ...publicOrder(order, now(), config), members, remaining: remainingOf(order, members.length) };
      });
    },
    // 결제한 선택권 주문에 사람을 등록한다. 한 사람당 선택권 하나를 쓰며, 일부만 저장되는 경우는 없다.
    async addMembers(id, owner, body) {
      requireLibrary();
      if (body?.privacyConsent !== true) throw new PurchaseError('출생 정보 처리에 동의해 주세요.');
      const people = body.people;
      if (!Array.isArray(people) || !people.length) throw new PurchaseError('등록할 사람의 출생 정보를 입력해 주세요.');
      if (people.length > BUNDLE_MAX_QUANTITY) throw new PurchaseError(`한 번에 ${BUNDLE_MAX_QUANTITY}명까지 등록할 수 있습니다.`);
      return lock(`owner:${owner}`, async db => {
        let o = await owned(id, owner, db);
        if (!o.credits) throw new PurchaseError('사람을 추가로 등록할 수 있는 주문이 아닙니다.', 409);
        if (!o.tid) throw new PurchaseError('결제 승인 후 사람을 등록할 수 있습니다.', 402);
        o = await refresh(o, db);
        if (paymentHold(o, now(), config) === 'refund_review') throw holdError('refund_review', 402);
        if (o.status !== 'PAID') throw new PurchaseError('결제 승인 후 사람을 등록할 수 있습니다.', 402);
        const current = await db.members(o.id);
        const remaining = remainingOf(o, current.length);
        if (remaining <= 0) throw new PurchaseError('남은 선택권이 없습니다.', 409);
        // 등록 순번은 주문 안에서 재사용하지 않는다. 응답 유실·동시 탭의 같은 시작 순번은 한 번만 쓴다.
        if (body.firstIndex !== current.length + 1) {
          throw new PurchaseError('이미 등록한 사람이 있거나 명단이 바뀌었습니다. 최신 명단과 남은 선택권을 확인해 주세요.', 409);
        }
        if (people.length > remaining) throw new PurchaseError(`남은 선택권은 ${remaining}개입니다. 명단을 ${remaining}명 이하로 줄여 주세요.`, 409);
        const orders = await purchaseKeys(db, owner);
        const previous = orders.filter(row => sameShop(row) && row.status === 'PAID' && row.credits &&
          row.targetYear === o.targetYear && row.tojeongYear === o.tojeongYear).flatMap(row => row.memberKeys ?? []);
        const built = await buildMemberReports(o, people, todayKST(now()),
          (_, scope) => earlierBooks(earlierOrders(orders, scope).history, db),
          prepared => {
            const groups = duplicateMemberPositions(prepared.map(p => p.normalized.people[0]));
            const withinBatch = groups.length > 0 && JSON.stringify(body.confirmedDuplicates) !== JSON.stringify(groups);
            const registered = prepared.flatMap(({ scope }, i) => previous.some(m => namedMatch(scope, m.namedKey)) ? [i + 1] : []);
            const positions = withinBatch ? [...new Set([...groups.flat(), ...registered])].sort((a, b) => a - b) : registered;
            if (!positions.length) return;
            // 확인값은 현재 주문·시작 순번·전체 입력에만 유효하다. 원본과 확인값은 저장하지 않는다.
            const confirmation = sha256(JSON.stringify([o.state, body.firstIndex, prepared.map(p => p.scope.named), registered, withinBatch]));
            if (body.repeatConfirmation === confirmation) return;
            const error = new PurchaseError(withinBatch ? '명단에 같은 사람이 여러 번 있어요. 각각 등록하면 선택권을 추가로 사용합니다.' :
              '같은 연도의 선택권에 이미 등록된 사람이 있어요. 다시 등록하면 선택권을 추가로 사용합니다.', 409);
            error.repeatMembers = { positions, confirmation, ...(withinBatch && { withinBatch }) };
            throw error;
          });
        await db.addMembers(o.id, current.length, built, now());
        return { added: built.map((m, i) => ({ index: current.length + i + 1, name: m.name })), quantity: o.quantity, remaining: remaining - built.length };
      });
    },
    // 결제 확인을 마친 주문(get full)의 사람별 풀이를 읽는다.
    async members(order) { return memberList(order, store); },
    async member(order, index) {
      if (order.members) {
        const m = order.members[index - 1];
        if (!m) throw new PurchaseError('등록한 사람을 찾을 수 없습니다.', 404);
        return withMemberYears({ index, ...m }, order);
      }
      if (!order.credits) throw new PurchaseError('등록한 사람을 찾을 수 없습니다.', 404);
      return withMemberYears(await store.member(order.id, index), order);
    },
    async payment(id, owner, method = 'card') {
      ready();
      if (typeof method !== 'string' || !(config.methods || ['card']).includes(method)) throw new PurchaseError('이용할 수 없는 결제수단입니다. 결제수단을 다시 선택해 주세요.');
      return lock(`owner:${owner}`, async db => {
        const o = await owned(id, owner, db);
        await checkPayable(o, db);
        return { clientId: config.clientId, method, orderId: o.id, amount: o.amount, goodsName: o.members || o.credits ? o.title : productEdition(fortuneProduct(o.productId), o.targetYear).name, returnUrl: `${config.origin}/api/commerce/nicepay/return?state=${o.state}` };
      });
    },
  };
}

function selectEdition(order, reading) {
  if (isEdition(reading)) {
    if (!bundleExtras(order.productId).includes(reading) || !order.reports?.[reading]) throw new PurchaseError('이 주문에 없는 풀이입니다.', 404);
    return { ...order, title: fortuneProduct(reading).name, reports: { book: order.reports[reading] } };
  }
  if (reading !== undefined && reading !== 'book' && isQuestionProduct(order.productId)) throw new PurchaseError('이 주문에 없는 풀이입니다.', 404);
  return order;
}

// 한 번의 요청이 늦어져도 판매 안내는 기다리지 않는다. 동시 접속은 한 번의 저장소 검사를 공유한다.
function storageProbe(store, reportPaymentError, timeout) {
  let running, outage = false;
  async function check() {
    if (!store) throw new Error('Storage unavailable');
    if (store.checkReady) await store.checkReady();
    else await store.ready?.();
  }
  async function probe() {
    let timer;
    try {
      await Promise.race([check(), new Promise((_, reject) => { timer = setTimeout(reject, timeout); })]);
      outage = false;
      return true;
    } catch {
      if (!outage) reportPaymentError({ operation: 'storage', status: 503 });
      outage = true;
      return false;
    } finally { clearTimeout(timer); }
  }
  return () => running ??= probe().finally(() => { running = null; });
}

export function createCommerceRouter({ config = nicepayConfig(), store, gateway, probeTimeout = 2500, reportPaymentError = event => console.error('fortune_payment_failed', JSON.stringify(event)) } = {}) {
  // Express 앱은 Vite의 Connect에서도 요청·응답 API를 초기화한다.
  const router = express();
  router.disable('x-powered-by');
  const orders = store || (config.databaseUrl ? createPostgresOrderStore(config.databaseUrl) : config.directory ? createOrderStore(config.directory) : null);
  const service = createCommerceService({ config, store: orders, gateway: gateway || createNicepayGateway(config) });
  router.use((req, res, next) => { res.set('X-Robots-Tag', 'noindex, noarchive, nosnippet'); res.set('Cache-Control', 'no-store'); res.set('Referrer-Policy', 'no-referrer'); res.set('X-Content-Type-Options', 'nosniff'); next(); });
  // 명단 등록만 최대 인원의 출생 정보를 받을 수 있게 따로 허용한다.
  const json = express.json({ limit: '24kb' }), rosterJson = express.json({ limit: '128kb' });
  router.use((req, res, next) => (/^\/orders\/[^/]+\/members$/.test(req.path) ? rosterJson : json)(req, res, next));
  // 외부 POST에는 Lax 쿠키가 없다. 주문 state와 서명으로 인증하며 구매자 쿠키를 바꾸지 않는다.
  router.post('/nicepay/return', express.urlencoded({ extended: false, limit: '16kb' }), async (req, res) => {
    let verifiedId;
    try { const id = await service.callback(req.body, req.query.state, id => { verifiedId = id; }); res.redirect(303, `/shop/result/?orderId=${encodeURIComponent(id)}`); }
    catch (e) {
      // 콜백 본문·인증 토큰·서명·상점 키·PG 원문은 로그에 남기지 않는다.
      const event = { orderId: validOrderId(req.body?.orderId) ? req.body.orderId : undefined, status: e instanceof PurchaseError ? e.status : 500 };
      if (['approve', 'lookup', 'netCancel'].includes(e.paymentOperation)) event.operation = e.paymentOperation;
      if (typeof e.resultCode === 'string' && /^[A-Za-z0-9]{4}$/.test(e.resultCode)) event.resultCode = e.resultCode;
      if (Number.isInteger(e.httpStatus)) event.httpStatus = e.httpStatus;
      reportPaymentError(event);
      if (validOrderId(e.creditOrder)) return res.redirect(303, `/shop/result/?orderId=${encodeURIComponent(e.creditOrder)}`);
      if (verifiedId && (!e.refreshReading || e.reason)) return res.redirect(303, `/shop/result/?orderId=${encodeURIComponent(verifiedId)}`);
      res.redirect(303, e.refreshReading ? '/shop/orders/?payment=refresh' : '/shop/orders/?payment=check');
    }
  });
  // 명단 템플릿은 주문과 무관한 공개 파일이다.
  router.get('/roster-template.xlsx', (req, res) => { res.attachment('운세 명단 템플릿.xlsx'); res.send(Buffer.from(rosterTemplateXlsx())); });
  router.get('/roster-template.csv', (req, res) => { res.attachment('운세 명단 템플릿.csv'); res.type('text/csv; charset=utf-8').send(rosterTemplateCsv()); });
  router.use((req, res, next) => {
    const raw = /(?:^|;\s*)fortune_buyer=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
    const token = raw || randomBytes(32).toString('hex');
    if (!raw) res.cookie('fortune_buyer', token, { httpOnly: true, sameSite: 'lax', secure: config.origin.startsWith('https:'), maxAge: 365 * 86400000, path: '/' });
    req.fortuneOwner = sha256(token);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const expected = config.origin || `${req.protocol}://${req.get('host')}`;
      if (req.get('origin') !== expected) return res.status(403).json({ message: '같은 사이트에서 다시 시도해 주세요.' });
    }
    next();
  });
  installHandoff(router, service, handoffOptions(process.env));
  const storageReady = storageProbe(orders, reportPaymentError, probeTimeout);
  router.get('/config', async (req, res) => {
    const offline = config.enabled && !await storageReady();
    res.json({ enabled: config.enabled && !offline, mode: config.mode, methods: config.methods || ['card'],
      ...(offline && { reason: 'storage_unavailable' }) });
  });
  router.post('/preview', (req, res, next) => {
    try {
      requireSaleProduct(req.body, config);
      if (req.body.quantity !== undefined && req.body.quantity !== 1) throw new PurchaseError('미리보기는 한 사람의 운세에서 이용할 수 있습니다.');
      const today = todayKST();
      const r = renderReading(normalizeReading(req.body, today), today, req.body.previewArea, true);
      res.json({ productId: r.product.id, title: r.title, summary: r.areaPreview || r.summary,
        ...(r.excerpt ? { excerpt: r.excerpt } : {}), amount: r.product.price, people: r.normalized.people, targetYear: r.normalized.targetYear });
    } catch (e) { next(e); }
  });
  router.post('/orders', async (req, res, next) => { try { const order = await service.create(req.body, req.fortuneOwner); res.status(201).json(publicOrder(order, Date.now(), config)); } catch (e) { next(e); } });
  router.get('/orders', async (req, res, next) => { try { res.json(await service.list(req.fortuneOwner)); } catch (e) { next(e); } });
  router.get('/orders/:id', async (req, res, next) => { try { res.json(await service.get(req.params.id, req.fortuneOwner)); } catch (e) { next(e); } });
  router.post('/orders/:id/payment', async (req, res, next) => { try { res.json(await service.payment(req.params.id, req.fortuneOwner, req.body?.method)); } catch (e) { next(e); } });
  router.post('/orders/:id/members', async (req, res, next) => { try { res.status(201).json(await service.addMembers(req.params.id, req.fortuneOwner, req.body)); } catch (e) { next(e); } });
  // from·to(1부터, 포함)로 방금 올린 명단만 ZIP으로 받을 수 있다. 지정하지 않으면 등록한 모든 사람이다.
  router.get('/orders/:id/pdf-zip', async (req, res, next) => {
    try {
      const order = await service.get(req.params.id, req.fortuneOwner, true);
      const all = await service.members(order);
      const from = req.query.from === undefined ? 1 : Number(req.query.from), to = req.query.to === undefined ? all.length : Number(req.query.to);
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > all.length) throw new PurchaseError('PDF로 받을 사람을 다시 선택해 주세요.', 404);
      const { sendGroupZip } = await import('./group-pdf.js');
      await sendGroupZip({ id: order.id, entries: all.slice(from - 1, to), load: index => service.member(order, index) }, res);
    } catch (err) { if (!res.destroyed && !res.headersSent) next(err); }
  });
  // 구매한 풀이는 PDF로만 내려받는다. 여러 사람 주문은 사람별 PDF와 ZIP을 쓴다.
  router.get('/orders/:id/pdf', async (req, res, next) => {
    try {
      const order = await service.get(req.params.id, req.fortuneOwner, true);
      if (order.members || order.credits) throw new PurchaseError('여러 사람 주문은 사람별 PDF나 전체 ZIP으로 받아 주세요.', 404);
      const { sendOrderPdf } = await import('./group-pdf.js');
      await sendOrderPdf(selectEdition(order, req.query.reading), order.reports ? null : presentStoredReport(order), res);
    } catch (err) { if (!res.destroyed && !res.headersSent) next(err); }
  });
  router.get('/orders/:id/members/:index/pdf', async (req, res, next) => {
    try {
      const order = await service.get(req.params.id, req.fortuneOwner, true);
      const member = await service.member(order, Number(req.params.index));
      const { sendMemberPdf } = await import('./group-pdf.js');
      await sendMemberPdf(member, res);
    } catch (err) { if (!res.destroyed && !res.headersSent) next(err); }
  });
  // 상품 페이지의 운세책 미리보기: 고정 견본의 실제 운세책. 날짜가 바뀔 때만 다시 만든다.
  let sampleBook = { date: '', html: '' };
  router.get('/sample/book', (req, res, next) => {
    try {
      const today = todayKST(), date = `${today.y}-${today.m}-${today.d}`;
      if (sampleBook.date !== date) {
        const people = [{ name: '공개 견본', calendar: 'solar', gender: 'M', y: 1990, m: 5, d: 17, time: '14:30' }];
        const report = createFortuneReport({ productId: 'bundle', targetYear: bundleYear(today), people, privacyConsent: true }, today);
        sampleBook = { date, html: presentStoredReport({ productId: 'book', html: report.reports.book }) };
      }
      res.set('X-Robots-Tag', 'noindex, nofollow');
      res.set('Cache-Control', 'public, max-age=3600');
      res.set('Content-Security-Policy', `${REPORT_CSP}; sandbox; frame-ancestors 'self'`);
      res.type('html').send(sampleBook.html);
    } catch (e) { next(e); }
  });
  router.get('/orders/:id/report', async (req, res, next) => {
    try {
      const o = await service.get(req.params.id, req.fortuneOwner, true);
      res.set('X-Robots-Tag', 'noindex, nofollow');
      res.set('Content-Security-Policy', `${REPORT_CSP}; sandbox; frame-ancestors 'self'`);
      if (isEdition(req.query.reading) || isQuestionProduct(o.productId)) {
        const selected = selectEdition(o, req.query.reading);
        return res.type('html').send(presentStoredReport({ html: selected.reports.book }));
      }
      const bundled = o.productId === 'bundle';
      const member = req.query.member === undefined ? 1 : Number(req.query.member);
      if (!Number.isInteger(member) || member < 1) throw new PurchaseError('등록한 사람을 선택해 주세요.', 404);
      const reports = o.members || o.credits ? memberReports(await service.member(o, member)) : o.reports;
      // 새 묶음은 운세책 한 권(book), 예전 묶음은 세 풀이를 따로 보관한다.
      const reading = bundled && reports?.book ? 'book' : req.query.reading ?? (bundled ? LEGACY_BUNDLE_READINGS[0].id : o.productId);
      if (bundled ? !(reading === 'book' || LEGACY_BUNDLE_READINGS.some(r => r.id === reading)) : reading !== o.productId) throw new PurchaseError('이 주문에 포함된 풀이를 선택해 주세요.', 404);
      const selected = bundled ? { productId: reading, html: reports[reading] } : o;
      res.type('html').send(presentStoredReport(selected));
    } catch (e) { next(e); }
  });
  router.use((err, req, res, next) => {
    const message = err instanceof PurchaseError ? err.message : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    // PDF 링크를 직접 연 경우 JSON 대신 돌아갈 수 있는 안내 화면을 보여 준다.
    if (req.method === 'GET' && /\/(pdf-zip|pdf)$/.test(req.path) && req.accepts(['json', 'html']) === 'html') {
      const html = message.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      return res.status(err.status || 500).type('html').send(`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PDF를 만들지 못했습니다</title><body style="font-family:sans-serif;max-width:32rem;margin:3rem auto;padding:0 16px;line-height:1.6"><h1 style="font-size:1.3rem">PDF를 만들지 못했습니다</h1><p>${html}</p><p>브라우저의 뒤로 가기로 돌아가 다시 시도하거나 <a href="/shop/orders/">구매 보관함</a>에서 주문을 열어 주세요.</p></body></html>`);
    }
    const details = err instanceof PurchaseError ? {
      ...(err.reason && { reason: err.reason }),
      ...(err.refreshReading && { refreshReading: true }),
      ...(err.ownership && { ownership: err.ownership }),
      ...(err.creditOrder && { creditOrder: err.creditOrder }),
      ...(err.creditCancelled && { creditCancelled: true }),
      ...(err.repeatMembers && { repeatMembers: err.repeatMembers }),
    } : {};
    res.status(err.status || 500).json({ message, ...details });
  });
  return router;
}
