import { bundleYear } from '../src/domain/book-edition.js';
import test from 'node:test';
import { todayKST, isoDate } from '../src/engine/core.js';
import assert from 'node:assert/strict';
import { postgresTotals } from '../scripts/reconcile-payments.mjs';
import { PGlite } from '@electric-sql/pglite';
import { readingScope } from '../src/server/reading-ownership.js';
import { createPostgresOrderStore } from '../src/server/postgres-orders.js';
import { createCommerceService } from '../src/server/fortune-commerce.js';
import { nicepayConfig, sha256 } from '../src/server/nicepay.js';
import { PurchaseError, normalizeReading, renderReading } from '../src/server/fortune-report.js';

// 동일 PostgreSQL SQL 엔진에서 DDL·JSONB·제약·커밋을 검사한다.
// PGlite는 단일 세션이므로 별도 서버 간 잠금 경쟁은 실 Postgres에서 검증해야 한다.
function embeddedPool(db) {
  let queue = Promise.resolve(), serial = 0;
  const log = [];
  const pool = {
    log,
    async connect() {
      const previous = queue; let unlock;
      queue = new Promise(resolve => { unlock = resolve; });
      await previous;
      const id = ++serial;
      return {
        async query(sql, values) {
          log.push({ id, sql });
          if (!values && sql.includes(';')) { const results = await db.exec(sql); return results.at(-1); }
          return db.query(sql, values);
        },
        release(error) { log.push({ id, release: true, discarded: !!error }); unlock(); },
      };
    },
    async query(sql, values) { const client = await this.connect(); try { return await client.query(sql, values); } finally { client.release(); } },
    end: () => db.close(),
  };
  return pool;
}
const config = { enabled: true, mode: 'sandbox', clientId: 'S2_postgres_test', secretKey: 'test-secret', origin: 'https://fortune.example' };
const input = { productId: 'bundle', targetYear: bundleYear(todayKST()), people: [{ name: 'DB 검증', gender: 'F', calendar: 'solar', y: 1990, m: 5, d: 17, timeMode: 'exact', noTime: true }], privacyConsent: true, purchaseConsent: true };

test('Postgres 전환: 실제 SQL 엔진에서 주문·승인·권한·재시작·기존 데이터 보존', async t => {
  const db = new PGlite(), pool = embeddedPool(db);
  t.after(() => db.close());
  await db.exec('CREATE TABLE public.unrelated_marker (value TEXT); INSERT INTO public.unrelated_marker VALUES (\'keep\')');
  const store = createPostgresOrderStore('', { pool }), second = createPostgresOrderStore('', { pool });
  const payments = new Map(); let approvals = 0;
  function payment(order, status = 'ready') {
    const p = { resultCode: '0000', tid: 'PG_TEST_TID', orderId: order.id, amount: 990, balanceAmt: status === 'cancelled' ? 0 : 990, ediDate: '2026-11-16T12:00:00+09:00', currency: 'KRW', status };
    p.signature = sha256(`${p.tid}${p.amount}${p.ediDate}${config.secretKey}`); return p;
  }
  const gateway = { lookup: async tid => { if (!approvals) throw new PurchaseError('승인 전 조회 결과 없음', 502); return payments.get(tid); }, approve: async tid => { approvals++; const p = { ...payments.get(tid), status: 'paid' }; payments.set(tid, p); return p; }, netCancel: async () => ({}) };
  const one = createCommerceService({ config, store, gateway }), two = createCommerceService({ config, store: second, gateway });
  let order;
  await t.test('스키마 초기화 재시도에도 다른 서비스의 데이터를 보존한다', async () => {
    await Promise.all([store.ready(), second.ready()]);
    assert.deepEqual((await db.query('SELECT value FROM public.unrelated_marker')).rows, [{ value: 'keep' }]);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_indexes WHERE schemaname='fortune_commerce'")).rows[0].n, 4);
  });
  await t.test('두 서비스의 중복 주문과 JSONB 운세 파일 보존', async () => {
    const orders = await Promise.all([one.create(input, 'owner-db'), two.create(input, 'owner-db')]);
    order = orders[0]; assert.equal(orders[0].id, orders[1].id);
    const loaded = await second.get(order.id); assert.deepEqual(loaded, order); assert.match(loaded.reports.book, /DB 검증의 운세/);
    assert.deepEqual(await second.own('someone-else'), []);
  });
  await t.test('미결제 책은 다른 구매 후 보관함에서 재검사를 요구하고 같은 주문의 원고만 갱신한다', async () => {
    const today = { y: 2026, m: 12, d: 31 }, owner = 'draft-buyer';
    const make = store => createCommerceService({ store, config: { ...config, questions: true }, gateway: {}, now: () => Date.parse('2026-12-31T12:00:00+09:00') });
    const first = make(store), other = make(second);
    const book = { ...input, targetYear: 2027, people: [{ ...input.people[0], gender: 'M' }] };
    const pending = await first.create(book, owner);
    assert.equal((await first.payment(pending.id, owner)).amount, 990);
    const love = await other.create({ ...book, productId: 'love', start: '2026-12-31', confirmedAmount: 990 }, owner);
    await second.put({ ...love, status: 'PAID', tid: 'PG_LOVE' });
    await assert.rejects(first.payment(pending.id, owner), { status: 409, refreshReading: true });
    const auth = { orderId: pending.id, tid: 'PG_STALE', amount: '990', clientId: config.clientId, authToken: 'test-auth', authResultCode: '0000' };
    auth.signature = sha256(`${auth.authToken}${auth.clientId}${auth.amount}${config.secretKey}`);
    await assert.rejects(first.callback(auth, pending.state), { status: 409, refreshReading: true });
    assert.deepEqual(await second.get(pending.id), pending);
    const updated = await other.create(book, owner);
    const expected = renderReading(normalizeReading(book, today), today, undefined, false, [love.reports.book]).reports;
    assert.deepEqual(updated, { ...pending, adviceHistory: updated.adviceHistory, reports: expected });
    assert.notEqual(sha256(updated.reports.book), sha256(pending.reports.book));
    assert.deepEqual(await store.get(pending.id), updated);
    assert.equal((await first.payment(pending.id, owner)).orderId, pending.id);
    assert.equal((await first.list(owner)).length, 2);
    await assert.rejects(store.put({ ...updated, reports: pending.reports }), { status: 409 });
    await assert.rejects(store.put({ ...updated, amount: 1 }), { status: 409 });
    await assert.rejects(store.withLock('owner:' + owner, db => db.updatePendingReports(pending, {}, null)), { status: 409 });
    const started = { ...updated, tid: 'PG_STARTED' };
    await store.put(started);
    await assert.rejects(store.withLock('owner:' + owner, db => db.updatePendingReports(started, {}, null)), { status: 409 });
    await store.put({ ...started, status: 'PAID' });
    await assert.rejects(store.withLock('owner:' + owner, db => db.updatePendingReports({ ...started, status: 'PAID' }, {}, null)), { status: 409 });
    assert.deepEqual((await store.get(pending.id)).reports, expected);
  });
  await t.test('구판 궁합 두 주문 사이에 대조할 입력이 없을 때만 재입력을 요청하고 기존 결제는 건드리지 않는다', async () => {
    const owner = 'old-pair-buyer';
    const request = { ...input, productId: 'compatibility', people: [...input.people, { ...input.people[0], name: '상대', gender: 'M' }] };
    const normalized = normalizeReading(request, todayKST());
    const pending = {
      id: 'fortune_' + '6'.repeat(36), owner, productId: 'compatibility', fingerprint: sha256(JSON.stringify(normalized)),
      amount: 990, status: 'PENDING', mode: config.mode, clientId: config.clientId, createdAt: Date.now(), html: '기존 궁합',
    };
    const paid = { ...pending, id: 'fortune_' + '7'.repeat(36), fingerprint: sha256('another pair'), status: 'PAID', tid: 'OLDER_PAIR' };
    await store.put(paid);
    await store.put(pending);
    await assert.rejects(one.payment(pending.id, owner), { status: 409, refreshReading: true });
    const restored = await two.create(request, owner);
    assert.equal(restored.id, pending.id);
    assert.equal(restored.pairKeys.length, 16);
    assert.deepEqual(await store.get(pending.id), { ...pending, pairKeys: restored.pairKeys, calendarChecked: true });
    assert.deepEqual(await store.get(paid.id), paid);
    assert.equal((await one.payment(pending.id, owner)).orderId, pending.id);
    await assert.rejects(store.withLock('owner:' + owner, db => db.bindPairKeys(paid, [paid.fingerprint])), { status: 409 });
  });
  await t.test('기존 990원 DB에서 선택권 주문으로 전환하고 사람별 풀이를 별도 표에 원자적으로 저장한다', async () => {
    await db.exec('ALTER TABLE fortune_commerce.orders DROP CONSTRAINT orders_amount_positive, ADD CONSTRAINT orders_amount_check CHECK (amount = 990)');
    const migrated = createPostgresOrderStore('', { pool });
    let group;
    const creditGateway = { lookup: async tid => {
      const p = { ...payment(group, 'paid'), tid, amount: group.amount, balanceAmt: group.amount };
      p.signature = sha256(`${tid}${p.amount}${p.ediDate}${config.secretKey}`);
      return p;
    } };
    const groups = createCommerceService({ config, store:migrated, gateway: creditGateway });
    const payload = { productId:'bundle', targetYear:input.targetYear, quantity:20, purchaseConsent:true };
    group = await groups.create(payload, 'group-owner');
    assert.equal((await migrated.get(order.id)).amount, 990);
    assert.equal(group.amount,15840);
    assert.equal((await groups.payment(group.id,'group-owner')).amount,15840);
    assert.equal((await groups.create(payload,'group-owner')).id,group.id);
    await assert.rejects(groups.get(group.id,'group-owner',true),e=>e.status===402);
    await assert.rejects(groups.get(group.id,'other-owner',true),e=>e.status===404);
    await migrated.put({ ...group, status:'PAID', tid:'PG_GROUP_TID' });
    const people = [1, 2].map(i => ({ ...input.people[0], name:'참여자'+i }));
    const solar = { name:'구름', calendar:'solar', y:1990, m:5, d:17, gender:'F', noTime:true };
    const lunar = { ...solar, calendar:'lunar', m:4, d:23, leap:false };
    await assert.rejects(groups.addMembers(group.id, 'group-owner', { people:[lunar, solar], privacyConsent:true, firstIndex:1 }),
      e => e.status === 409 && e.repeatMembers.withinBatch);
    assert.deepEqual(await second.members(group.id), []);
    assert.deepEqual((await groups.addMembers(group.id, 'group-owner', { people, privacyConsent:true, firstIndex:1 })).remaining, 18);
    await assert.rejects(groups.addMembers(group.id, 'group-owner', { people, privacyConsent:true, firstIndex:1 }), e => e.status === 409);
    assert.deepEqual((await second.members(group.id)).map(m => [m.index, m.name]), [[1,'참여자1'],[2,'참여자2']]);
    const listing = await groups.list('group-owner');
    assert.equal(listing.length, 1);
    assert.equal(listing[0].used, 2);
    assert.equal(listing[0].remaining, 18);
    assert.equal(listing[0].amount, 15840);
    assert.equal(listing[0].tojeongYear, input.targetYear);
    assert.ok(!('scope' in listing[0]) && !('members' in listing[0]));
    assert.deepEqual(await migrated.summaries('other-owner'), []);
    assert.equal((await migrated.summaries('owner-db'))[0].reports, undefined);
    assert.match((await second.member(group.id, 2)).content, /^[A-Za-z0-9+/]+=*$/);
    // 같은 순번을 다시 쓰면 한 행도 저장하지 않는다.
    await assert.rejects(migrated.withLock(group.id, scoped => scoped.addMembers(group.id, 1, [{ name:'새 사람', content:'x' }, { name:'중복', content:'x' }], Date.now())), e => e.status === 409);
    assert.equal((await second.members(group.id)).length, 2);
    await assert.rejects(second.member(group.id, 3), e => e.status === 404);
    assert.equal((await migrated.get(group.id)).members, undefined, '주문 원문에 풀이를 넣지 않는다');
    const [privateOrder] = await migrated.purchaseKeys('group-owner');
    assert.equal(privateOrder.memberKeys.length, 2);
    assert.notEqual(privateOrder.memberKeys[0].namedKey, privateOrder.memberKeys[1].namedKey);
    assert.doesNotMatch(JSON.stringify(await migrated.members(group.id)), /namedKey|memberKeys|content/);
    const next = createCommerceService({ config: { ...config, questions: true }, store: second, gateway: {} });
    const start = pool.log.length;
    const edition = await next.create({ ...input, productId: 'love', people: [people[1]], start: isoDate(todayKST()), confirmedAmount: 990 }, 'group-owner');
    assert.equal(edition.adviceHistory, sha256(JSON.stringify([group.id + ':2'])));
    assert.equal(pool.log.slice(start).filter(e => e.sql?.includes('SELECT position, name, content')).length, 1);
    assert.equal((await next.payment(edition.id, 'group-owner')).amount, 990);
    const maintenance = createCommerceService({ config: { ...config, enabled:false, canRead:true }, store:second, gateway:creditGateway });
    const repeat = { people: [people[0]], privacyConsent: true, firstIndex: 3 };
    const warning = await maintenance.addMembers(group.id, 'group-owner', repeat).catch(e => e);
    assert.deepEqual(warning.repeatMembers.positions, [1]);
    assert.equal((await maintenance.addMembers(group.id, 'group-owner', { ...repeat, repeatConfirmation: warning.repeatMembers.confirmation })).remaining, 17);
    const other = await groups.create(payload, 'group-owner');
    await migrated.put({ ...other, status:'REVIEW', tid:'REVIEW_GROUP' });
    const retry = createCommerceService({ config, store:second, gateway: { lookup: async () => { throw Error('timeout'); } } });
    await assert.rejects(retry.create(payload, 'group-owner'), { status:409, creditOrder: other.id });
    await assert.rejects(retry.payment(other.id, 'group-owner'), { status:409, creditOrder: other.id });
    await assert.rejects(retry.payment(group.id, 'group-owner'), { status:409, creditOrder: group.id });

    // 한 명 환불로 20명 미만이 되어도 실제 결제 단가 792원을 적용한다.
    const lookup = creditGateway.lookup;
    creditGateway.lookup = async tid => ({ ...await lookup(tid), status:'partialCancelled', balanceAmt: 792 * 19 });
    const reduced = await groups.get(group.id, 'group-owner');
    assert.deepEqual([reduced.quantity, reduced.usableQuantity, reduced.remaining], [20, 19, 16]);
    const projection = (await maintenance.list('group-owner')).find(row => row.id === group.id);
    assert.deepEqual([projection.status, projection.remaining, projection.balanceAmount], ['PAID', 16, 792 * 19]);
    assert.ok(!('settlement' in projection) && !('clientId' in projection));
    const different = createCommerceService({ config:{ ...config, clientId:'other' }, store:second, gateway:creditGateway });
    assert.ok((await different.list('group-owner')).every(row =>
      row.reason === 'shop_changed' && row.status === 'REVIEW' && !row.canPay && row.remaining == null));
    await migrated.checkReady();
    const day = isoDate(todayKST());
    assert.deepEqual((await postgresTotals(db, config, day)).get(group.id), { approved: 0, refunded: 792 });
    assert.equal((await postgresTotals(db, { ...config, clientId:'other' }, day)).size, 0);
  });
  await t.test('선택권 20건 목록의 사용 수와 미사용 수를 본문과 이름 없이 한 번에 읽는다', async () => {
    const owner = 'summary-owner', rows = 20;
    const service = createCommerceService({ config, store, gateway:{} });
    for (let i = 0; i < rows; i++) {
      const id = 'fortune_' + String(i).padStart(36,'0');
      await store.put({ ...order, id, owner, quantity:2, amount:1980, credits:true, createdAt:order.createdAt+i,
        status:'PAID', tid:'summary-'+i, reports:undefined });
      await store.withLock(id, scoped => scoped.addMembers(id, 0, [{name:'비공개',content:'private'}], Date.now()));
    }
    const selectCount = start => pool.log.slice(start).filter(row => row.sql?.trim().startsWith('SELECT')).length;
    const fallback = createCommerceService({ config, store:{ own:store.own, members:store.members }, gateway:{} });
    const start = pool.log.length;
    const reference = await fallback.list(owner);
    assert.equal(selectCount(start), rows + 1);
    const next = pool.log.length;
    const list = await service.list(owner);
    assert.equal(selectCount(next), 1);
    assert.deepEqual(list, reference);
    assert.equal(list.length, rows);
    assert.ok(list.every(o => o.used === 1 && o.remaining === 1));
    assert.doesNotMatch(JSON.stringify(list), /비공개|private|members|fingerprint|scope/);
    const keys = await store.purchaseKeys(owner);
    assert.equal(keys.length, rows);
    assert.ok(keys.every(row => row.memberKeys == null), '구판 명단은 지문을 만들지 않는다');
    assert.ok(keys.every(row => !('reports' in row || 'html' in row || 'title' in row)));
  });
  await t.test('승인 이전·타인 접근 차단과 재전송 승인 멱등성', async () => {
    await assert.rejects(one.get(order.id, 'owner-db', true), e => e.status === 402);
    await assert.rejects(one.get(order.id, 'not-owner', true), e => e.status === 404);
    payments.set('PG_TEST_TID', payment(order));
    const auth = { orderId: order.id, tid: 'PG_TEST_TID', amount: '990', clientId: config.clientId, authToken: 'test-auth', authResultCode: '0000' };
    auth.signature = sha256(`${auth.authToken}${auth.clientId}${auth.amount}${config.secretKey}`);
    await Promise.all([one.callback(auth, order.state), two.callback(auth, order.state)]);
    assert.equal(approvals, 1); assert.equal((await two.get(order.id, 'owner-db', true)).reports.book, order.reports.book);
  });
  await t.test('구판의 달력 지문은 결제 전에만 같은 입력으로 보완하며 양력과 음력은 한 번 청구한다', async () => {
    const owner = 'legacy-calendar';
    const scope = readingScope(normalizeReading(input, todayKST()), owner);
    delete scope.alias;
    const legacy = { ...order, id:'fortune_' + '8'.repeat(36), owner, scope, status:'PENDING', tid:undefined };
    await store.put(legacy);
    const bound = await one.create(input, owner);
    assert.equal(bound.id, legacy.id);
    assert.ok(bound.scope.alias?.book);
    assert.equal(bound.scope.subject, legacy.scope.subject);
    await store.put({ ...bound, status:'PAID', tid:'CALENDAR_OLD' });
    const lunar = { ...input.people[0], calendar:'lunar', m:4, d:23, leap:false };
    assert.equal((await two.create({ ...input, people:[lunar] }, owner)).id, legacy.id);
    await assert.rejects(store.withLock('owner:' + owner, db => db.bindCalendarAlias(legacy, null)), { status:409 });
  });
  await t.test('소유자·보고서 원문 변경 및 같은 상점의 거래번호 중복을 거절한다', async () => {
    const paid = await store.get(order.id);
    await assert.rejects(store.put({ ...paid, status: 'PENDING', tid: undefined }), e => e.status === 409);
    await assert.rejects(store.put({ ...paid, owner: 'hijack' }), e => e.status === 409);
    await assert.rejects(store.put({ ...paid, html: '<h1>changed</h1>' }), e => e.status === 409);
    await assert.rejects(store.put({ ...paid, id: 'fortune_00000000-0000-4000-8000-000000000099' }), e => e.status === 409);
    assert.equal((await store.get(order.id)).html, order.html);
  });
  await t.test('실패 후 잠금 해제와 승인 직전 저장의 커밋을 확인한다', async () => {
    const fresh = await one.create({ ...input, differentPerson: true, people: [{ ...input.people[0], name: '별도 주문' }] }, 'owner-db');
    await assert.rejects(store.withLock(fresh.id, async scoped => { await scoped.put({ ...fresh, tid: 'DURABLE_BEFORE_APPROVAL' }); throw new PurchaseError('intentional'); }));
    assert.equal((await second.get(fresh.id)).tid, 'DURABLE_BEFORE_APPROVAL');
    await store.withLock(fresh.id, async scoped => assert.equal((await scoped.get(fresh.id)).id, fresh.id));
    const sessions = new Map();
    for (const entry of pool.log) {
      if (entry.sql?.startsWith('SELECT pg_advisory_lock(')) sessions.set(entry.id, false);
      if (entry.sql?.startsWith('SELECT pg_advisory_unlock(')) { assert.ok(sessions.has(entry.id)); sessions.set(entry.id, true); }
    }
    assert.ok([...sessions.values()].every(Boolean));
  });
  await t.test('취소 후에는 DB에 남은 파일도 다운로드 권한을 열지 않는다', async () => {
    payments.set('PG_TEST_TID', payment(order, 'cancelled'));
    await assert.rejects(two.get(order.id, 'owner-db', true), e => e.status === 402);
    assert.equal((await store.get(order.id)).status, 'CANCELLED');
  });
});

test('DB 초기화 실패는 재시도 가능하고 연결 URL·비밀번호를 오류로 노출하지 않는다', async () => {
  let fail = true, releases = 0;
  const pool = { connect: async () => ({ query: async () => { if (fail) { fail = false; throw new Error('postgres://private-secret@db/'); } return { rows: [] }; }, release: () => { releases++; } }), end: async () => {} };
  const store = createPostgresOrderStore('', { pool });
  await assert.rejects(store.ready(), e => e.status === 503 && !e.message.includes('private-secret'));
  await store.ready(); assert.equal(releases, 2);
});

test('DATABASE_URL 우선순위, 기존 파일 경로 호환과 실결제 허용 설정을 검증한다', () => {
  const env = { NICEPAY_MODE: 'sandbox', NICEPAY_CLIENT_ID: 'S2_test', NICEPAY_SECRET_KEY: 'test', SITE_URL: 'https://fortune.example', DATABASE_URL: 'postgresql://user:password@postgres.railway.internal/railway' };
  assert.equal(nicepayConfig(env).enabled, true);
  assert.equal(nicepayConfig({ ...env, FORTUNE_ORDERS_DIR: '/tmp/unused' }).directory, '');
  assert.equal(nicepayConfig({ ...env, DATABASE_URL: 'invalid', FORTUNE_ORDERS_DIR: '/tmp/valid' }).enabled, false);
  assert.equal(nicepayConfig({ ...env, DATABASE_URL: '', FORTUNE_ORDERS_DIR: '/tmp/valid' }).enabled, true);
  for (const flag of [undefined, 'false', '0']) assert.equal(nicepayConfig({ ...env, NICEPAY_MODE: 'live', PAYMENTS_LIVE_ENABLED: flag }).enabled, false);
  assert.equal(nicepayConfig({ ...env, NICEPAY_MODE: 'live', PAYMENTS_LIVE_ENABLED: 'true' }).enabled, true);
  assert.equal(nicepayConfig({ ...env, NICEPAY_APPROVAL_MODEL: 'client' }).enabled, false);
  assert.equal(nicepayConfig({ ...env, PAYMENTS_PROVIDER: 'other' }).enabled, false);
  assert.equal(nicepayConfig({ ...env, NICEPAY_METHODS: 'vbank' }).enabled, false);
});
