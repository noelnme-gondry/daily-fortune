import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { recordBalance } from '../src/server/order-status.js';
import { statement, compare } from '../scripts/reconcile-payments.mjs';

const day = '2027-01-04', header = 'day,orderId,approved,refunded\n';
const id = 'fortune_' + 'a'.repeat(36);
const another = 'fortune_' + 'b'.repeat(36);
const line = [day, id, 2970, 990].join(',');

test('서버에서 확인한 승인과 잔액 감소만 한국 날짜별로 합산한다', () => {
  const order = { status: 'PENDING', amount: 2970 };
  const time = Date.parse('2027-01-04T23:59:59+09:00');
  for (const balance of [2970, 2970, 1980, 1980]) assert.equal(recordBalance(order, balance, time), true);
  assert.equal(recordBalance(order, 2970, time), false);
  for (const balance of [990, 0, 0]) assert.equal(recordBalance(order, balance, time + 1000), true);
  assert.deepEqual(order.settlement.days, {
    [day]: { approved: 2970, refunded: 990 },
    '2027-01-05': { approved: 0, refunded: 1980 },
  });
  const old = { status: 'PAID', amount: 990 };
  recordBalance(old, 990, time);
  assert.deepEqual(old.settlement.days, {});
  const cancelled = { status: 'PENDING', amount: 990 };
  recordBalance(cancelled, 0, time);
  assert.deepEqual(cancelled.settlement.days, {});
  const oldPartial = { status: 'CANCELLED', amount: 2970 };
  assert.equal(recordBalance(oldPartial, 2971, time), false);
  assert.equal(recordBalance(oldPartial, 1980, time), true);
  assert.deepEqual(oldPartial.settlement.days, {});
});

test('날짜·열·주문번호·원 단위 금액이 어긋나거나 한 주문이 여러 줄이면 집계를 중단한다', () => {
  assert.equal(statement(day, header).size, 0);
  for (const csv of [line, header + line + '\n' + line, header + line + ',extra',
    header + line.replace(day, '2027-01-05'), header + line.replace(id, 'invalid'),
    ...['1e9', '10.3', '-990', '9007199254740992', ''].map(value => header + line.replace('2970', value))]) {
    assert.throws(() => statement(day, csv));
  }
});

test('동일한 승인·순액 합계라도 주문별 누락과 금액 차이를 표시한다', () => {
  const server = statement(day, header + line + '\n' + [day, another, 0, 990].join(','));
  const provider = statement(day, header + line.replace(',990', ',0') + '\n' +
    [day, 'fortune_' + 'c'.repeat(36), 0, 1980].join(','));
  const report = compare(server, provider);
  assert.equal(report.server.net, report.nicepay.net);
  assert.deepEqual(report.mismatches, { serverOnly: 1, providerOnly: 1, differentAmounts: 1 });
  assert.ok(!('browser' in report));
  assert.doesNotMatch(JSON.stringify(report), /fortune_/);
});

test('파일 주문 대사는 해당 상점만 읽고 브라우저 승인 격차와 합계만 출력하며 실패해도 개인정보를 숨긴다', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'fortune-reconcile-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const env = { NICEPAY_MODE: 'live', NICEPAY_CLIENT_ID: 'private-shop', FORTUNE_ORDERS_DIR: directory };
  const path = join(directory, 'private-statement.csv');
  const run = (date = day) => spawnSync(process.execPath, ['scripts/reconcile-payments.mjs', date, path, '0', '0'], { env, encoding: 'utf8' });
  const order = { id, mode:'live', clientId:'private-shop', tid:'private-tid', owner:'private-owner',
    settlement:{ days:{ [day]:{ approved:2970, refunded:990 } } } };
  await writeFile(join(directory, id + '.json'), JSON.stringify(order));
  await writeFile(join(directory, another + '.json'), JSON.stringify({ ...order, id:another, mode:'sandbox' }));
  await writeFile(path, header + line);
  const success = run();
  assert.equal(success.status, 0, success.stderr);
  const result = JSON.parse(success.stdout);
  assert.deepEqual(result.server, { approvals:1, refundOrders:1, approved:2970, refunded:990, net:1980 });
  assert.deepEqual(result.nicepay, result.server);
  assert.deepEqual(result.browser, { purchases:0, gross:0, purchaseGap:1, grossGap:2970 });
  assert.doesNotMatch(success.stdout + success.stderr, /private-|fortune_/);
  await writeFile(path, header);
  assert.equal(run().status, 2);
  assert.equal(run('2027-02-31').status, 1);
  await writeFile(path, header + line + ',private-name');
  const failure = run();
  assert.equal(failure.status, 1);
  assert.doesNotMatch(failure.stdout + failure.stderr, /private-|fortune_/);
});
