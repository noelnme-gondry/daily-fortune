// 한 상점의 PG 원장과 서버 주문을 읽기 전용으로 대조한다. 출력에는 집계만 남긴다.
import Papa from 'papaparse';
import { Client } from 'pg';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { acquisitionChannel } from '../src/domain/campaign.js';
import { validOrderId } from '../src/domain/fortune-products.js';
import { nicepayConfig } from '../src/server/nicepay.js';

const validDay = day => /^\d{4}-\d{2}-\d{2}$/.test(day) && new Date(day).toISOString().slice(0, 10) === day;
const money = value => /^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(Number(value));
export function paymentLedger(csv) {
  const { data, errors } = Papa.parse(csv, { delimiter: ',', skipEmptyLines: true });
  if (errors.length || JSON.stringify(data.shift()) !== '["day","orderId","approved","refunded"]') throw new Error('Invalid header');
  const ledger = new Map();
  for (const fields of data) {
    const [day, id, approved, refunded] = fields;
    if (fields.length !== 4 || !validDay(day) || !validOrderId(id) || !money(approved) ||
        !money(refunded) || !(+approved || +refunded)) throw new Error('Invalid row');
    const row = ledger.get(id) || { approved: 0, refunded: 0, days: new Set() };
    if (row.days.has(day) || (row.approved && +approved)) throw new Error('Duplicate');
    row.days.add(day);
    if (+approved) { row.approved = +approved; row.day = day; }
    row.refunded += +refunded;
    if (!Number.isSafeInteger(row.refunded)) throw new Error('Invalid refund');
    ledger.set(id, row);
  }
  return ledger;
}

// 승인일은 PG의 한국 날짜만 사용한다. 검증일·생성일이 다른 경우에도 중복 합산하지 않는다.
export function monthlyBuyers(month, ledger, records, fullHistory = false) {
  if (!validDay(month + '-01')) throw new Error('Invalid month');
  const server = new Map(records.map(o => [o.id, o]));
  const previous = new Set(), current = new Map(), unclear = new Set();
  const issues = { missingOrder: 0, missingApproval: 0, pendingReview: 0, amountMismatch: 0, unknownOwner: 0 };
  let approvals = 0, retainedOrders = 0, net = 0, fullRefunds = 0, partialRefunds = 0;
  for (const [id, pg] of ledger) {
    const o = server.get(id);
    if (!o) { issues.missingOrder++; continue; }
    if (!o.owner || typeof o.owner !== 'string') { issues.unknownOwner++; continue; }
    if (!pg.day) { issues.missingApproval++; unclear.add(o.owner); continue; }
    const balance = pg.approved - pg.refunded;
    const statusBalance = o.settlement?.balance ?? (o.status === 'PAID' ? o.amount : 0);
    if (!o.tid || o.settlement?.refundReview || !['PAID', 'CANCELLED'].includes(o.status)) {
      issues.pendingReview++; unclear.add(o.owner); continue;
    }
    if (pg.approved !== o.amount || balance < 0 || balance !== statusBalance ||
        (balance > 0) !== (o.status === 'PAID') || [...pg.days].some(d => d < pg.day)) {
      issues.amountMismatch++; unclear.add(o.owner); continue;
    }
    if (pg.day < month + '-01') previous.add(o.owner);
    if (!pg.day.startsWith(month + '-')) continue;
    approvals++;
    if (!balance) { fullRefunds++; continue; }
    if (pg.refunded) partialRefunds++;
    retainedOrders++;
    net += balance;
    if (!Number.isSafeInteger(net)) throw new Error('Total out of range');
    const prior = current.get(o.owner);
    const channel = acquisitionChannel(o.acquisition);
    if (!prior || prior.day > pg.day) current.set(o.owner, { day: pg.day, channel });
    else if (prior.day === pg.day && prior.channel !== channel) prior.channel = 'unknown';
  }
  for (const o of records) {
    if (ledger.has(o.id)) continue;
    if (o.status === 'REVIEW' || (o.status === 'PENDING' && o.tid)) {
      issues.pendingReview++;
    } else if (o.status === 'PAID' || o.settlement?.balance > 0 ||
               Object.values(o.settlement?.days || {}).some(row => row.approved)) {
      issues.missingApproval++;
    } else continue;
    unclear.add(o.owner);
  }
  const counts = () => ({ first: 0, returning: 0, historyUnknown: 0 });
  const buyers = counts(), channels = {};
  for (const [owner, row] of current) {
    const group = previous.has(owner) ? 'returning' :
      fullHistory && !unclear.has(owner) && !issues.missingOrder && !issues.unknownOwner ? 'first' : 'historyUnknown';
    buyers[group]++;
    (channels[row.channel] ??= counts())[group]++;
  }
  return { month, approvals, fullRefunds, partialRefunds, retainedOrders, net, uniqueOwners: current.size, buyers, channels, issues };
}

export async function readBuyerRecords(config) {
  if (config.databaseUrl) {
    const client = new Client({ connectionString: config.databaseUrl, connectionTimeoutMillis: 10000,
      statement_timeout: 15000, options: '-c default_transaction_read_only=on' });
    try {
      await client.connect();
      return (await client.query(`SELECT id, owner_hash AS owner, status, amount, tid IS NOT NULL AS tid,
        record->'settlement' AS settlement, record->'acquisition' AS acquisition
        FROM fortune_commerce.orders WHERE mode=$1 AND client_id=$2 AND (tid IS NOT NULL OR status='REVIEW')`,
      [config.mode, config.clientId])).rows;
    } finally { await client.end(); }
  }
  const records = [];
  for (const file of await readdir(config.directory, { withFileTypes: true })) {
    if (!file.isFile() || !file.name.endsWith('.json') || !validOrderId(file.name.slice(0,-5))) continue;
    const row = JSON.parse(await readFile(join(config.directory, file.name), 'utf8'));
    if (row.id + '.json' !== file.name) throw new Error('Order mismatch');
    if (row.mode !== config.mode || row.clientId !== config.clientId) continue;
    const { id, owner, status, amount, settlement, acquisition } = row;
    records.push({ id, owner, status, amount, settlement, acquisition, tid: !!row.tid });
  }
  return records;
}

async function main([month, file, flag, ...extra]) {
  const config = nicepayConfig();
  if (!['sandbox','live'].includes(process.env.NICEPAY_MODE) || !config.clientId || !(config.databaseUrl || config.directory) ||
      !file || extra.length || (flag && flag !== '--complete-history')) throw new Error('Invalid arguments');
  const ledger = paymentLedger(await readFile(file, 'utf8'));
  const report = monthlyBuyers(month, ledger, await readBuyerRecords(config), flag === '--complete-history');
  console.log(JSON.stringify({ mode: config.mode, ...report }, null, 2));
  if (Object.values(report.issues).some(Boolean)) process.exitCode = 2;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(() => {
  console.error('월간 구매자 대사 실패. 상점 설정과 승인·취소 원장 형식을 확인하세요.');
  process.exitCode = 1;
});
