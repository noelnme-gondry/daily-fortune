import { isEdition } from '../content/editions.js';
import { bundleYear } from '../domain/book-edition.js';
import { todayKST, isoDate } from '../engine/core.js';
import { BUNDLE_MAX_QUANTITY, LEGACY_BUNDLE_READINGS, forSale, hasBook, bundleExtras, isQuestionProduct, fortuneProduct, productEdition } from '../domain/fortune-products.js';
import express from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createFortuneReport, PurchaseError } from './fortune-report.js';
import { presentStoredReport, REPORT_CSP } from './premium-report.js';
import { buildOrderReport, buildMemberReports, memberReports, withMemberYears } from './group-order.js';
import { nicepayConfig, createNicepayGateway, sha256, matchesSignature, verifyNicepayPayment } from './nicepay.js';
import { createPostgresOrderStore } from './postgres-orders.js';
import { rosterTemplateCsv, rosterTemplateXlsx } from '../domain/roster-file.js';

const idPattern = /^fortune_[a-f0-9-]{36}$/;
export function createOrderStore(directory) {
  const file = id => { if (!idPattern.test(id || '')) throw new PurchaseError('주문을 찾을 수 없습니다.', 404); return path.join(directory, `${id}.json`); };
  return {
    async get(id) { try { return JSON.parse(await readFile(file(id), 'utf8')); } catch (e) { if (e.code === 'ENOENT') throw new PurchaseError('주문을 찾을 수 없습니다.', 404); throw e; } },
    async put(order) {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const dest = file(order.id), temp = `${dest}.${randomUUID()}.tmp`;
      await writeFile(temp, JSON.stringify(order), { mode: 0o600, flag: 'wx' });
      await rename(temp, dest);
    },
    async members(id) {
      file(id);
      try { return JSON.parse(await readFile(path.join(directory, 'members', id, 'index.json'), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
    },
    async member(id, index) {
      file(id);
      if (!Number.isSafeInteger(index) || index < 1) throw new PurchaseError('등록한 사람을 찾을 수 없습니다.', 404);
      try { return JSON.parse(await readFile(path.join(directory, 'members', id, `${index}.json`), 'utf8')); } catch (e) { if (e.code === 'ENOENT') throw new PurchaseError('등록한 사람을 찾을 수 없습니다.', 404); throw e; }
    },
    // 호출자는 주문 잠금을 잡고 있어야 한다. 사람별 파일을 먼저 쓰고 목록을 마지막에 교체한다.
    async addMembers(id, start, members, createdAt) {
      const list = await this.members(id);
      if (list.length !== start) throw new PurchaseError('다른 등록이 먼저 처리되었습니다. 남은 선택권을 확인해 주세요.', 409);
      const dir = path.join(directory, 'members', id);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      for (const [i, m] of members.entries()) {
        const index = start + i + 1, dest = path.join(dir, `${index}.json`), temp = `${dest}.${randomUUID()}.tmp`;
        await writeFile(temp, JSON.stringify({ index, name: m.name, content: m.content }), { mode: 0o600, flag: 'wx' });
        await rename(temp, dest);
        list.push({ index, name: m.name, createdAt });
      }
      const index = path.join(dir, 'index.json'), temp = `${index}.${randomUUID()}.tmp`;
      await writeFile(temp, JSON.stringify(list), { mode: 0o600, flag: 'wx' });
      await rename(temp, index);
    },
    async own(owner) {
      let names;
      try { names = await readdir(directory); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
      const orders = [];
      for (const name of names.filter(n => idPattern.test(n.replace(/\.json$/, '')) && n.endsWith('.json'))) {
        const order = await this.get(name.slice(0, -5));
        if (order.owner === owner) orders.push(order);
      }
      return orders.sort((a, b) => b.createdAt - a.createdAt);
    },
  };
}
function requireSaleProduct(input, config) {
  if (!forSale(input?.productId, config.questions)) throw new PurchaseError('상품 구성이 바뀌었습니다. 운세 상품 목록에서 다시 선택해 주세요.', 409);
}
const retiredAnnual = (o, now) => o.productId === 'annual' && o.targetYear <= todayKST(now).y;
const expiredBundle = (order, now) => hasBook(order.productId) && order.targetYear !== bundleYear(todayKST(now));
const staleQuestion = (o, time) => isQuestionProduct(o.productId) && isoDate(todayKST(o.createdAt)) !== isoDate(todayKST(time));
const publicOrder = (o, time = Date.now(), questions = false) => ({
  id: o.id, productId: o.productId, targetYear: o.targetYear,
  ...((hasBook(o.productId) || o.credits) && Number.isInteger(o.tojeongYear) ? { tojeongYear: o.tojeongYear } : {}),
  ...(o.productId === 'bundle' && o.reports && !o.reports.book &&
    LEGACY_BUNDLE_READINGS.every(part => o.reports[part.id]) ? { legacyBundle: true } : {}),
  ...(o.credits ? { credits: true } : {}),
  freeAnnual: retiredAnnual(o, time), title: o.title, amount: o.amount, quantity: o.quantity ?? 1,
  status: o.status, mode: o.mode, createdAt: o.createdAt,
  canPay: (!isQuestionProduct(o.productId) || (questions && !staleQuestion(o, time))) && !retiredAnnual(o, time) &&
    !expiredBundle(o, time) && o.status === 'PENDING' && !o.tid && time - o.createdAt < 86400000,
});
// 결제 전 명단을 받던 이전 단체 주문(members 내장)과 선택권 주문(별도 저장)을 같은 목록으로 읽는다.
const legacyMembers = o => o.members.map((m, i) => ({ index: i + 1, name: m.name }));
async function memberList(o, db) { return o.members ? legacyMembers(o) : o.credits ? db.members(o.id) : []; }
const remainingOf = (o, members) => o.credits ? o.quantity - members.length : 0;

// 같은 구매자가 질문이나 표시 이름만 바꿔 남은 기간을 다시 사지 않도록 한다.
// 공개 주문 정보에는 대상 식별값과 생년월일을 싣지 않는다.
function reportScope(normalized, through, owner) {
  const { productId, people, targetYear, tojeongYear } = normalized;
  if (!people || (!hasBook(productId) && !isQuestionProduct(productId))) return null;
  const subject = { ...people[0] };
  delete subject.name;
  if (subject.noTime) delete subject.timeMode;
  const scope = { subject: sha256(JSON.stringify([owner, subject])) };
  if (hasBook(productId)) {
    scope.book = sha256(JSON.stringify({ productId: 'bundle', people, targetYear, tojeongYear }));
  }
  if (isEdition(productId)) scope.editions = { [productId]: through };
  if (bundleExtras(productId).length) scope.editions = through;
  return scope;
}

function matchingPurchase(orders, scope, config, date) {
  const requested = Object.keys(scope.editions || {});
  for (const o of orders) {
    if (o.status !== 'PAID' || o.mode !== config.mode || o.clientId !== config.clientId) continue;
    const same = o.scope?.subject === scope.subject;
    const book = scope.book && (o.scope?.book === scope.book || o.fingerprint === scope.book);
    const prior = o.scope;
    const usable = key => prior.editions?.[key] ?? (key === 'career' ? prior.career : prior.edition?.id === key ? prior.edition.through : null);
    const owned = same ? requested.filter(key => usable(key) >= date) : [];
    if (!book && !owned.length) continue;
    if ((!scope.book || book) && requested.length === owned.length) return o;
    const titles = [...(book ? ['운세책'] : []), ...owned.map(key => fortuneProduct(key).name)];
    throw new PurchaseError(`이미 ${titles.join(' · ')} 구매 내역이 있어요. 보관함에서 열거나 아직 구매하지 않은 책만 골라 주세요.`, 409);
  }
}

export function createCommerceService({ config, store, gateway, now = Date.now }) {
  const locks = new Map();
  async function lock(key, fn) {
    const previous = locks.get(key) || Promise.resolve();
    const task = previous.catch(() => {}).then(() => store.withLock ? store.withLock(key, fn) : fn(store));
    locks.set(key, task);
    try { return await task; } finally { if (locks.get(key) === task) locks.delete(key); }
  }
  const ready = () => { if (!config.enabled) throw new PurchaseError('결제 준비 중입니다. 지금은 미리보기만 이용할 수 있습니다.', 503); };
  const owned = async (id, owner, db) => { const o = await db.get(id); if (o.owner !== owner) throw new PurchaseError('이 브라우저의 주문이 아닙니다.', 404); return o; };
  const sameShop = o => { if (o.mode !== config.mode || o.clientId !== config.clientId) throw new PurchaseError('이 주문의 결제 상점 설정을 확인해야 합니다. 운영자에게 문의해 주세요.', 409); };
  async function refresh(o, db) {
    sameShop(o);
    if (!o.tid) return o;
    const p = await gateway.lookup(o.tid);
    const paid = verifyNicepayPayment(p, o, config);
    o.status = paid ? 'PAID' : ['cancelled', 'partialCancelled', 'expired', 'failed'].includes(p.status) ? 'CANCELLED' : 'PENDING';
    await db.put(o);
    return o;
  }
  return {
    async create(input, owner) {
      ready();
      if (input.purchaseConsent !== true) throw new PurchaseError('상품과 단건 결제 금액을 확인해 주세요.');
      requireSaleProduct(input, config);
      const today = todayKST(now());
      const { report, price } = await buildOrderReport(input, today);
      const date = isoDate(today);
      if (isQuestionProduct(input.productId) && (input.start !== date || input.confirmedAmount !== price.total)) {
        throw new PurchaseError('기준일이나 결제 금액이 바뀌었습니다. 새로고침하고 다시 확인해 주세요.', 409);
      }
      const credits = report.credits === true;
      const fingerprint = sha256(JSON.stringify(report.normalized));
      const scope = config.questions && !credits ? reportScope(report.normalized, report.through, owner) : null;
      const fresh = o => o.status === 'PENDING' && now() - o.createdAt < 24 * 60 * 60 * 1000;
      return lock(`owner:${owner}`, async db => {
        // 같은 대상의 단건은 결제한 주문도 다시 연다. 선택권은 매번 새로 사므로 아직 결제하지 않은 주문만 이어 쓴다.
        const orders = await db.own(owner);
        if (scope) {
          const owned = matchingPurchase(orders, scope, config, date);
          if (owned) return owned;
        }
        const existing = orders.find(o => o.fingerprint === fingerprint && o.mode === config.mode && o.clientId === config.clientId && (credits ? fresh(o) && !o.tid : o.status === 'PAID' || fresh(o)));
        if (existing) return existing;
        const state = randomBytes(32).toString('hex');
        const order = {
          id: `fortune_${randomUUID()}`, owner, productId: report.product.id, targetYear: report.normalized.targetYear,
          ...(hasBook(report.product.id) ? { tojeongYear: report.normalized.tojeongYear } : {}),
          amount: price.total, title: report.title, ...(scope ? { scope } : {}),
          ...(credits ? { credits: true, quantity: price.quantity } : report.reports ? { reports: report.reports } : { html: report.html }),
          fingerprint, state, status: 'PENDING', createdAt: now(), mode: config.mode, clientId: config.clientId,
          consentVersion: ['2026-12-01', '2026-11-26', '2026-11-23'].includes(input.consentVersion) ? input.consentVersion : '2026-11-16',
        };
        await db.put(order);
        return order;
      });
    },
    async callback(body, state) {
      ready();
      return lock(body.orderId, async db => {
        const o = await db.get(body.orderId);
        sameShop(o);
        if (typeof state !== 'string' || !matchesSignature(sha256(state), sha256(o.state))) throw new PurchaseError('결제 요청을 확인할 수 없습니다.', 403);
        if (body.authResultCode !== '0000') throw new PurchaseError('결제가 완료되지 않았습니다. 구매 보관함에서 다시 시도해 주세요.');
        if (body.clientId !== config.clientId || String(body.amount) !== String(o.amount) || typeof body.authToken !== 'string' || !matchesSignature(body.signature, sha256(`${body.authToken}${body.clientId}${body.amount}${config.secretKey}`))) throw new PurchaseError('결제 인증 정보가 일치하지 않습니다.', 409);
        if (typeof body.tid !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(body.tid) || (o.tid && o.tid !== body.tid)) throw new PurchaseError('결제 거래번호를 확인해 주세요.', 409);
        if (o.status === 'CANCELLED') throw new PurchaseError('취소된 주문입니다. 상품을 다시 선택해 주세요.', 409);
        if (!o.tid && now() - o.createdAt > 24 * 60 * 60 * 1000) throw new PurchaseError('주문 시간이 지났습니다. 상품을 다시 선택해 주세요.', 409);
        const resuming = !!o.tid;
        o.tid = body.tid;
        await db.put(o); // 승인 전에 거래번호를 보존: 응답 유실·재시작 시 조회로 복구한다.
        let payment;
        if (resuming) {
          // 이미 승인 요청을 보냈을 수 있는 거래는 조회로만 복구하며 재청구하지 않는다.
          payment = await gateway.lookup(o.tid);
          if (!verifyNicepayPayment(payment, o, config)) throw new PurchaseError('결제 승인 여부를 확인해야 합니다. 주문 상태를 확인해 주세요.', 409);
        } else {
          // Server 승인 모델은 인증 검증 → 승인 순서다. 승인 전에는 조회할 거래가 없을 수 있다.
          try {
            payment = await gateway.approve(o.tid, o.amount);
            if (!verifyNicepayPayment(payment, o, config)) throw new PurchaseError('결제가 승인되지 않았습니다.', 409);
          }
          catch (e) {
            // 응답만 유실됐거나 중복 콜백이 도착했으면 이미 승인된 동일 거래를 복구한다.
            let recovered = false;
            try { const p = await gateway.lookup(o.tid); if (verifyNicepayPayment(p, o, config)) { payment = p; recovered = true; } } catch { /* 불확실한 거래는 아래 망취소로 보상 */ }
            if (!recovered) {
              try { await gateway.netCancel(o.id); o.status = 'CANCELLED'; } catch { o.status = 'REVIEW'; }
              await db.put(o);
              throw e;
            }
          }
        }
        if (!verifyNicepayPayment(payment, o, config)) throw new PurchaseError('결제가 승인되지 않았습니다.', 409);
        o.status = 'PAID';
        await db.put(o);
        return o.id;
      });
    },
    async list(owner) {
      ready();
      const orders = [];
      for (const o of await store.own(owner)) {
        const used = o.status === 'PAID' && (o.credits || o.members) ? (await memberList(o, store)).length : undefined;
        orders.push({ ...publicOrder(o, now(), config.questions), ...(used === undefined ? {} : { used, remaining: o.credits ? o.quantity - used : 0 }) });
      }
      return orders;
    },
    async get(id, owner, full = false) {
      ready();
      return lock(id, async db => {
        const order = await refresh(await owned(id, owner, db), db);
        if (full && order.status !== 'PAID') throw new PurchaseError('결제 승인 후 상세 풀이와 다운로드를 이용할 수 있습니다.', 402);
        if (full) return order;
        if (order.status !== 'PAID' || !(order.credits || order.members)) return publicOrder(order, now(), config.questions);
        const members = await memberList(order, db);
        return { ...publicOrder(order, now(), config.questions), members, remaining: remainingOf(order, members) };
      });
    },
    // 결제한 선택권 주문에 사람을 등록한다. 한 사람당 선택권 하나를 쓰며, 일부만 저장되는 경우는 없다.
    async addMembers(id, owner, body) {
      ready();
      if (body?.privacyConsent !== true) throw new PurchaseError('출생 정보 처리에 동의해 주세요.');
      const people = body.people;
      if (!Array.isArray(people) || !people.length) throw new PurchaseError('등록할 사람의 출생 정보를 입력해 주세요.');
      if (people.length > BUNDLE_MAX_QUANTITY) throw new PurchaseError(`한 번에 ${BUNDLE_MAX_QUANTITY}명까지 등록할 수 있습니다.`);
      return lock(id, async db => {
        let o = await owned(id, owner, db);
        if (!o.credits) throw new PurchaseError('사람을 추가로 등록할 수 있는 주문이 아닙니다.', 409);
        if (o.status !== 'PAID') o = await refresh(o, db);
        if (o.status !== 'PAID') throw new PurchaseError('결제 승인 후 사람을 등록할 수 있습니다.', 402);
        const current = await db.members(o.id);
        const remaining = o.quantity - current.length;
        if (remaining <= 0) throw new PurchaseError('남은 선택권이 없습니다.', 409);
        // 등록 순번은 주문 안에서 재사용하지 않는다. 응답 유실·동시 탭의 같은 시작 순번은 한 번만 쓴다.
        if (body.firstIndex !== current.length + 1) {
          throw new PurchaseError('이미 등록한 사람이 있거나 명단이 바뀌었습니다. 최신 명단과 남은 선택권을 확인해 주세요.', 409);
        }
        if (people.length > remaining) throw new PurchaseError(`남은 선택권은 ${remaining}개입니다. 명단을 ${remaining}명 이하로 줄여 주세요.`, 409);
        const built = await buildMemberReports(o, people, todayKST(now()));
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
      const o = await owned(id, owner, store); sameShop(o);
      if (isQuestionProduct(o.productId) && (!config.questions || staleQuestion(o, now()))) throw new PurchaseError('판매 상태나 기준일이 바뀌었습니다. 상품에서 다시 확인해 주세요.', 409);
      if (o.scope && matchingPurchase(await store.own(owner), o.scope, config, isoDate(todayKST(now())))) throw new PurchaseError('이미 구매한 풀이입니다. 구매 보관함에서 열어 주세요.', 409);
      if (expiredBundle(o, now())) throw new PurchaseError('신년운세 연도가 바뀌었습니다. 새 묶음을 선택해 주세요.', 409);
      if (retiredAnnual(o, now())) throw new PurchaseError('해당 연도의 상세 운세는 이제 무료입니다.', 409);
      if (o.status !== 'PENDING' || o.tid || now() - o.createdAt > 24 * 60 * 60 * 1000) throw new PurchaseError('구매 보관함에서 주문 상태를 확인해 주세요.', 409);
      return { clientId: config.clientId, method, orderId: o.id, amount: o.amount, goodsName: o.members || o.credits ? o.title : productEdition(fortuneProduct(o.productId), o.targetYear).name, returnUrl: `${config.origin}/api/commerce/nicepay/return?state=${o.state}` };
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

export function createCommerceRouter({ config = nicepayConfig(), store, gateway, reportPaymentError = event => console.error('fortune_payment_failed', JSON.stringify(event)) } = {}) {
  // Express 앱은 Vite의 Connect에서도 요청·응답 API를 초기화한다.
  const router = express();
  router.disable('x-powered-by');
  const orders = store || (config.databaseUrl ? createPostgresOrderStore(config.databaseUrl) : config.directory ? createOrderStore(config.directory) : null);
  const service = createCommerceService({ config, store: orders, gateway: gateway || createNicepayGateway(config) });
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); res.set('Referrer-Policy', 'no-referrer'); res.set('X-Content-Type-Options', 'nosniff'); next(); });
  // 명단 등록만 최대 인원의 출생 정보를 받을 수 있게 따로 허용한다.
  const json = express.json({ limit: '24kb' }), rosterJson = express.json({ limit: '128kb' });
  router.use((req, res, next) => (/^\/orders\/[^/]+\/members$/.test(req.path) ? rosterJson : json)(req, res, next));
  // 외부 POST에는 Lax 쿠키가 없다. 주문 state와 서명으로 인증하며 구매자 쿠키를 바꾸지 않는다.
  router.post('/nicepay/return', express.urlencoded({ extended: false, limit: '16kb' }), async (req, res) => {
    try { const id = await service.callback(req.body, req.query.state); res.redirect(303, `/shop/result/?orderId=${encodeURIComponent(id)}`); }
    catch (e) {
      // 콜백 본문·인증 토큰·서명·상점 키·PG 원문은 로그에 남기지 않는다.
      const event = { orderId: typeof req.body?.orderId === 'string' && idPattern.test(req.body.orderId) ? req.body.orderId : undefined, status: e instanceof PurchaseError ? e.status : 500 };
      if (['approve', 'lookup', 'netCancel'].includes(e.paymentOperation)) event.operation = e.paymentOperation;
      if (typeof e.resultCode === 'string' && /^[A-Za-z0-9]{4}$/.test(e.resultCode)) event.resultCode = e.resultCode;
      if (Number.isInteger(e.httpStatus)) event.httpStatus = e.httpStatus;
      reportPaymentError(event);
      res.redirect(303, '/shop/orders/?payment=check');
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
  router.get('/config', async (req, res) => {
    let enabled = config.enabled;
    if (enabled) try { await orders?.ready?.(); } catch { enabled = false; }
    res.json({ enabled, mode: config.mode, methods: config.methods || ['card'] });
  });
  router.post('/preview', (req, res, next) => {
    try {
      requireSaleProduct(req.body, config);
      if (req.body.quantity !== undefined && req.body.quantity !== 1) throw new PurchaseError('미리보기는 한 사람의 운세에서 이용할 수 있습니다.');
      const r = createFortuneReport(req.body);
      res.json({ productId: r.product.id, title: r.title, summary: r.areaPreview || r.summary,
        ...(r.excerpt ? { excerpt: r.excerpt } : {}), amount: r.product.price, people: r.normalized.people, targetYear: r.normalized.targetYear });
    } catch (e) { next(e); }
  });
  router.post('/orders', async (req, res, next) => { try { const order = await service.create(req.body, req.fortuneOwner); res.status(201).json(publicOrder(order, Date.now(), config.questions)); } catch (e) { next(e); } });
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
    res.status(err.status || 500).json({ message });
  });
  return router;
}
