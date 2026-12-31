import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Pool } from 'pg';
import { LEGACY_BUNDLE_READINGS, validOrderId } from '../domain/fortune-products.js';
import { PurchaseError } from './fortune-report.js';

const schema = readFileSync(new URL('./sql/fortune-orders-v1.sql', import.meta.url), 'utf8');
const lockId = key => createHash('sha256').update(`fortune-commerce:${key}`).digest().readBigInt64BE(0).toString();
const databaseError = e => e instanceof PurchaseError ? e : new PurchaseError(e?.code === '23505' ? '이미 다른 주문에 연결된 결제입니다. 주문 상태를 확인해 주세요.' : '주문 저장소에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.', e?.code === '23505' ? 409 : 503);

export function createPostgresOrderStore(connectionString, { pool: suppliedPool } = {}) {
  const pool = suppliedPool || new Pool({ connectionString, max: 5, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000, statement_timeout: 10000, application_name: 'fortune-commerce' });
  pool.on?.('error', () => {}); // 비동기 idle 연결 오류에 출생 정보·접속 URL을 출력하지 않는다.
  let initialization;
  async function ready() {
    if (!initialization) initialization = (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [lockId('schema:v1')]);
        await client.query(schema);
        await client.query('COMMIT');
      } catch (e) { try { await client.query('ROLLBACK'); } catch { /* 원래 오류 유지 */ } throw e; }
      finally { client.release(); }
    })().catch(e => { initialization = null; throw databaseError(e); });
    return initialization;
  }
  function operations(executor) {
    return {
      async get(id) {
        if (!validOrderId(id)) throw new PurchaseError('주문을 찾을 수 없습니다.', 404);
        const result = await executor.query('SELECT record FROM fortune_commerce.orders WHERE id = $1', [id]);
        if (!result.rows.length) throw new PurchaseError('주문을 찾을 수 없습니다.', 404);
        return result.rows[0].record;
      },
      async own(owner) {
        const result = await executor.query('SELECT record FROM fortune_commerce.orders WHERE owner_hash = $1 ORDER BY created_at DESC', [owner]);
        return result.rows.map(row => row.record);
      },
      // 원문, 표시 이름 목록과 회원별 파일은 상세에서만 읽는다.
      async summaries(owner) {
        const rows = await executor.query(`
          SELECT o.id, o.mode, o.client_id AS "clientId", o.status, o.amount, o.tid IS NOT NULL AS tid,
            o.record->'settlement' AS settlement,
            o.created_at AS "createdAt", o.record->>'productId' AS "productId",
            o.record->>'title' AS title, o.record->'quantity' AS quantity,
            o.record->'targetYear' AS "targetYear", o.record->'tojeongYear' AS "tojeongYear",
            o.record->'credits' AS credits,
            (NOT (o.record->'reports' ? 'book') AND o.record->'reports' ?& $2::text[]) AS "legacyBundle",
            CASE WHEN o.status = 'PAID' THEN
              CASE WHEN jsonb_typeof(o.record->'members') = 'array' THEN jsonb_array_length(o.record->'members')
                   WHEN o.record->'credits' = 'true' THEN (SELECT count(*)::int FROM fortune_commerce.order_members m WHERE m.order_id = o.id)
              END
            END AS used
          FROM fortune_commerce.orders o WHERE o.owner_hash = $1 ORDER BY o.created_at DESC`,
        [owner, LEGACY_BUNDLE_READINGS.map(part => part.id)]);
        return rows.rows.map(row => ({ ...row, createdAt: Number(row.createdAt) }));
      },
      async purchaseKeys(owner) {
        const { rows } = await executor.query(`
          SELECT id, status, mode, client_id AS "clientId", fingerprint, created_at AS "createdAt",
            tid IS NOT NULL AS tid, record->'scope' AS scope, record->'targetYear' AS "targetYear",
            record->'tojeongYear' AS "tojeongYear", record->'pairKeys' AS "pairKeys", record->>'productId' AS "productId",
            record->'calendarChecked' AS "calendarChecked", record->'quantity' AS quantity, record->'credits' AS credits,
            CASE WHEN status = 'PAID' AND record->'credits' = 'true' THEN
              (SELECT jsonb_agg(jsonb_build_object('index', position, 'namedKey', named_key) ORDER BY position)
               FROM fortune_commerce.order_members m WHERE m.order_id = o.id AND named_key IS NOT NULL)
            END AS "memberKeys"
          FROM fortune_commerce.orders o WHERE owner_hash = $1 AND status IN ('PENDING', 'PAID', 'REVIEW')
          ORDER BY created_at DESC`, [owner]);
        return rows;
      },
      // 원고와 이력 지문만 교체한다. 결제 시작 또는 다른 변경이 먼저 저장되면 덮어쓰지 않는다.
      async updatePendingReports(order, reports, adviceHistory) {
        const result = await executor.query(`UPDATE fortune_commerce.orders
          SET record = record || jsonb_build_object('reports', $2::jsonb, 'adviceHistory', $3::text)
          WHERE id = $1 AND status = 'PENDING' AND tid IS NULL AND record ? 'reports' AND record = $4::jsonb
          RETURNING id`, [order.id, JSON.stringify(reports), adviceHistory, JSON.stringify(order)]);
        if (!result.rows.length) throw new PurchaseError('주문 상태가 바뀌었습니다. 구매 보관함에서 다시 확인해 주세요.', 409);
      },
      // 구판 미결제 궁합은 같은 입력을 다시 받았을 때만 이전 입력 방식의 지문을 보완한다.
      async bindPairKeys(order, pairKeys) {
        const result = await executor.query(`UPDATE fortune_commerce.orders
          SET record = record || jsonb_build_object('pairKeys', $2::jsonb, 'calendarChecked', true)
          WHERE id = $1 AND status = 'PENDING' AND tid IS NULL AND record = $3::jsonb
            AND record->>'productId' = 'compatibility' AND NOT (record ? 'calendarChecked') AND $2::jsonb ? fingerprint
            AND $2::jsonb @> COALESCE(record->'pairKeys', '[]'::jsonb)
          RETURNING id`, [order.id, JSON.stringify(pairKeys), JSON.stringify(order)]);
        if (!result.rows.length) throw new PurchaseError('주문 상태가 바뀌었습니다. 구매 보관함에서 다시 확인해 주세요.', 409);
      },
      // 원래 인물·상품·원문은 그대로 두고 다른 달력의 지문만 보완한다.
      async bindCalendarAlias(order, alias) {
        const result = await executor.query(`UPDATE fortune_commerce.orders
          SET record = jsonb_set(record, '{scope,alias}', $2::jsonb)
          WHERE id = $1 AND status = 'PENDING' AND tid IS NULL AND record = $3::jsonb
            AND record ? 'scope' AND NOT (record->'scope' ? 'alias')
          RETURNING id`, [order.id, JSON.stringify(alias), JSON.stringify(order)]);
        if (!result.rows.length) throw new PurchaseError('주문 상태가 바뀌었습니다. 구매 보관함에서 다시 확인해 주세요.', 409);
      },
      async put(order) {
        if (!validOrderId(order.id)) throw new PurchaseError('주문번호를 확인해 주세요.');
        const result = await executor.query(`INSERT INTO fortune_commerce.orders AS existing
          (id, owner_hash, fingerprint, mode, client_id, status, amount, created_at, tid, record)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)
          ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, tid = EXCLUDED.tid, record = EXCLUDED.record
          WHERE existing.owner_hash = EXCLUDED.owner_hash AND existing.fingerprint = EXCLUDED.fingerprint
            AND existing.mode = EXCLUDED.mode AND existing.client_id = EXCLUDED.client_id
            AND existing.amount = EXCLUDED.amount AND existing.created_at = EXCLUDED.created_at
            AND (existing.tid IS NULL OR existing.tid = EXCLUDED.tid)
            AND (existing.record - 'status' - 'tid' - 'settlement') = (EXCLUDED.record - 'status' - 'tid' - 'settlement')
          RETURNING id`, [order.id, order.owner, order.fingerprint, order.mode, order.clientId, order.status, order.amount, order.createdAt, order.tid || null, JSON.stringify(order)]);
        if (!result.rows.length) throw new PurchaseError('기존 주문의 구매 대상과 소유권을 변경할 수 없습니다.', 409);
      },
      async members(id) {
        if (!validOrderId(id)) throw new PurchaseError('주문을 찾을 수 없습니다.', 404);
        const result = await executor.query('SELECT position, name, created_at FROM fortune_commerce.order_members WHERE order_id = $1 ORDER BY position', [id]);
        return result.rows.map(row => ({ index: row.position, name: row.name, createdAt: Number(row.created_at) }));
      },
      async member(id, index) {
        if (!validOrderId(id) || !Number.isSafeInteger(index)) throw new PurchaseError('등록한 사람을 찾을 수 없습니다.', 404);
        const result = await executor.query('SELECT position, name, content FROM fortune_commerce.order_members WHERE order_id = $1 AND position = $2', [id, index]);
        if (!result.rows.length) throw new PurchaseError('등록한 사람을 찾을 수 없습니다.', 404);
        return { index: result.rows[0].position, name: result.rows[0].name, content: result.rows[0].content };
      },
      // 한 문장으로 모두 저장하거나 하나도 저장하지 않는다. 같은 순번의 중복 등록은 기본 키가 막는다.
      async addMembers(id, start, members, createdAt) {
        if (!validOrderId(id)) throw new PurchaseError('주문을 찾을 수 없습니다.', 404);
        await executor.query(`INSERT INTO fortune_commerce.order_members (order_id, position, name, content, created_at, named_key)
          SELECT $1, start + ordinality, item.name, item.content, $5::bigint, item.named_key
          FROM (SELECT $2::int AS start) s, unnest($3::text[], $4::text[], $6::text[]) WITH ORDINALITY AS item(name, content, named_key, ordinality)`,
        [id, start, members.map(m => m.name), members.map(m => m.content), createdAt, members.map(m => m.namedKey ?? null)]);
      },
    };
  }
  async function run(method, ...args) {
    try { await ready(); return await operations(pool)[method](...args); } catch (e) { throw databaseError(e); }
  }
  return {
    ready,
    // 테이블 초기화 성공을 현재 연결 상태로 간주하지 않는다. 주문 원문을 가져오지 않는다.
    async checkReady() {
      await ready();
      try { await pool.query('SELECT 1 FROM fortune_commerce.orders LIMIT 0'); }
      catch (error) { throw databaseError(error); }
    },
    get: id => run('get', id),
    own: owner => run('own', owner),
    summaries: owner => run('summaries', owner),
    purchaseKeys: owner => run('purchaseKeys', owner),
    put: order => run('put', order),
    members: id => run('members', id),
    member: (id, index) => run('member', id, index),
    async withLock(key, operation) {
      await ready();
      let client, held = false, discard;
      const disconnected = e => { discard = e; };
      try {
        client = await pool.connect();
        client.on?.('error', disconnected);
        await client.query('SELECT pg_advisory_lock($1::bigint)', [lockId(key)]);
        held = true;
        // 세션 잠금 동안 각 변경을 즉시 커밋해 승인 직전 거래번호를 재시작에도 보존한다.
        return await operation(operations(client));
      } catch (e) { throw databaseError(e); }
      finally {
        if (client) {
          if (held) try {
            const result = await client.query('SELECT pg_advisory_unlock($1::bigint) AS unlocked', [lockId(key)]);
            if (!result.rows[0]?.unlocked) discard = new Error('Order lock was not released');
          } catch (e) { discard = e; }
          client.release(discard);
          client.removeListener?.('error', disconnected);
        }
      }
    },
    close: () => pool.end(),
  };
}
