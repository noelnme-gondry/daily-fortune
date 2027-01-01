// KST 하루의 PG 내역과 서버가 확인한 금액을 대조한다. 주문 식별자는 메모리 안에서만 쓴다.
import { readFile, readdir } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';
import { Client } from 'pg';
import { validOrderId } from '../src/domain/fortune-products.js';
import { nicepayConfig } from '../src/server/nicepay.js';

function integer(value) {
  if (!/^(0|[1-9]\d*)$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('Invalid integer');
  return Number(value);
}

function add(rows, id, totals) {
  if (!validOrderId(id) || rows.has(id)) throw new Error('Invalid order');
  const approved = integer(totals.approved), refunded = integer(totals.refunded);
  if (!approved && !refunded) throw new Error('No activity');
  rows.set(id, { approved, refunded });
}

export function statement(day, csv) {
  const { data, errors } = Papa.parse(csv, { delimiter: ',', skipEmptyLines: true });
  if (errors.length || !isDeepStrictEqual(data.shift(), ['day', 'orderId', 'approved', 'refunded'])) throw new Error('Invalid columns');
  const rows = new Map();
  for (const fields of data) {
    const [date, id, approved, refunded] = fields;
    if (fields.length !== 4 || date !== day) throw new Error('Invalid row');
    add(rows, id, { approved, refunded });
  }
  return rows;
}

export async function postgresTotals(db, { mode, clientId }, day) {
  const result = await db.query(`SELECT id, record->'settlement'->'days'->$3::text AS totals
    FROM fortune_commerce.orders WHERE mode = $1 AND client_id = $2 AND tid IS NOT NULL
      AND (record->'settlement'->'days') ? $3::text`, [mode, clientId, day]);
  const rows = new Map();
  for (const { id, totals } of result.rows) add(rows, id, totals);
  return rows;
}

async function serverTotals(config, day) {
  if (config.databaseUrl) {
    const client = new Client({
      connectionString: config.databaseUrl, connectionTimeoutMillis: 10000, statement_timeout: 15000,
      options: '-c default_transaction_read_only=on',
    });
    try {
      await client.connect();
      return await postgresTotals(client, config, day);
    } finally { await client.end(); }
  }
  const rows = new Map();
  for (const entry of await readdir(config.directory, { withFileTypes: true })) {
    const id = entry.name.slice(0, -5);
    if (!entry.isFile() || !entry.name.endsWith('.json') || !validOrderId(id)) continue;
    const order = JSON.parse(await readFile(join(config.directory, entry.name), 'utf8'));
    if (order.id !== id) throw new Error('Invalid order record');
    if (!order.tid || order.mode !== config.mode || order.clientId !== config.clientId) continue;
    const totals = order.settlement?.days?.[day];
    if (totals !== undefined) add(rows, id, totals);
  }
  return rows;
}

function summarize(rows) {
  let approvals = 0, refundOrders = 0, approved = 0, refunded = 0;
  for (const row of rows.values()) {
    if (row.approved) approvals++;
    if (row.refunded) refundOrders++;
    approved = integer(approved + row.approved);
    refunded = integer(refunded + row.refunded);
  }
  return { approvals, refundOrders, approved, refunded, net: approved - refunded };
}

export function compare(server, provider, browser) {
  const mismatches = { serverOnly: 0, providerOnly: 0, differentAmounts: 0 };
  for (const [id, row] of server) {
    const pg = provider.get(id);
    if (!pg) mismatches.serverOnly++;
    else if (row.approved !== pg.approved || row.refunded !== pg.refunded) mismatches.differentAmounts++;
  }
  for (const id of provider.keys()) if (!server.has(id)) mismatches.providerOnly++;
  const nicepay = summarize(provider);
  const result = { server: summarize(server), nicepay, mismatches };
  if (browser) result.browser = {
    purchases: browser.purchases, gross: browser.gross,
    purchaseGap: nicepay.approvals - browser.purchases, grossGap: nicepay.approved - browser.gross,
  };
  return result;
}

async function main(args) {
  const [day, csvPath, purchases, gross] = args;
  const config = nicepayConfig();
  if (![2, 4].includes(args.length) || !/^\d{4}-\d{2}-\d{2}$/.test(day) || new Date(day).toISOString().slice(0, 10) !== day ||
      !['live', 'sandbox'].includes(process.env.NICEPAY_MODE) || !config.clientId || !(config.databaseUrl || config.directory)) {
    throw new Error('Invalid arguments');
  }
  const browser = args.length === 4 ? { purchases: integer(purchases), gross: integer(gross) } : null;
  const pg = statement(day, await readFile(csvPath, 'utf8'));
  const report = compare(await serverTotals(config, day), pg, browser);
  console.log(JSON.stringify({ day, mode: config.mode, currency: 'KRW', ...report }, null, 2));
  if (Object.values(report.mismatches).some(Boolean)) process.exitCode = 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(() => {
    // 경로, 접속 문자열, 주문번호나 파일 원문을 오류 로그에 복사하지 않는다.
    console.error('대사 실패. 날짜와 CSV 형식, 상점 설정, 주문 저장소 연결을 확인하세요. docs/payment-reconciliation.md 참고');
    process.exitCode = 1;
  });
}
