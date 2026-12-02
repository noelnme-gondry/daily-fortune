import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { unzipSync } from 'fflate';
import { buildMemberReports } from '../src/server/group-order.js';
import { sendGroupZip, sendMemberPdf } from '../src/server/group-pdf.js';

test('배포용 Linux Chromium으로 등록한 사람별 운세책을 순번 PDF로 내보내고, 범위·한 사람 PDF를 지원한다', { skip: process.platform !== 'linux', timeout: 120000 }, async t => {
  const birth = { name: '출력 검증', y: 1990, m: 5, d: 17, calendar: 'solar', gender: 'F', noTime: true };
  const members = await buildMemberReports({ targetYear: 2027, tojeongYear: 2027, createdAt: Date.UTC(2026, 11, 1) }, [birth, { ...birth, d: 18 }, { ...birth, name: '셋째', d: 19 }], { y: 2026, m: 12, d: 1 });
  const stored = members.map((m, i) => ({ index: i + 1, ...m }));
  const app = express();
  let exportError;
  app.get('/zip', async (req, res) => {
    const from = Number(req.query.from || 1), to = Number(req.query.to || stored.length);
    try { await sendGroupZip({ id: 'fortune-test', entries: stored.slice(from - 1, to), load: async index => stored[index - 1] }, res); }
    catch (err) { exportError = err; res.destroy(err); }
  });
  app.get('/one', async (req, res) => {
    try { await sendMemberPdf(stored[2], res); }
    catch (err) { exportError = err; res.destroy(err); }
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  const res = await fetch(url + '/zip').catch(err => { throw exportError || err; });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /fortune-bundle-une-test-1-3\.zip/);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  assert.deepEqual(Object.keys(files), ['1. 출력 검증.pdf', '2. 출력 검증.pdf', '3. 셋째.pdf']);
  for (const bytes of Object.values(files)) assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), '%PDF-');
  assert.notDeepEqual(files['1. 출력 검증.pdf'], files['2. 출력 검증.pdf']);
  const range = unzipSync(new Uint8Array(await (await fetch(url + '/zip?from=2&to=3')).arrayBuffer()));
  assert.deepEqual(Object.keys(range), ['2. 출력 검증.pdf', '3. 셋째.pdf']);
  const one = await fetch(url + '/one');
  assert.equal(one.headers.get('content-type'), 'application/pdf');
  assert.match(decodeURIComponent(one.headers.get('content-disposition')), /3\. 셋째 운세책\.pdf/);
  assert.equal(Buffer.from(await one.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
});

test('단건 주문은 운세책·예전 세 풀이·궁합 모두 PDF 한 개로 받는다', { skip: process.platform !== 'linux', timeout: 120000 }, async t => {
  const { createFortuneReport } = await import('../src/server/fortune-report.js');
  const { sendOrderPdf } = await import('../src/server/group-pdf.js');
  const { presentStoredReport } = await import('../src/server/premium-report.js');
  const today = { y: 2026, m: 12, d: 1 };
  const me = { name: '단건', y: 1990, m: 5, d: 17, calendar: 'solar', gender: 'F', noTime: true };
  const book = createFortuneReport({ productId: 'bundle', people: [me], targetYear: 2027, privacyConsent: true }, today);
  const pair = createFortuneReport({ productId: 'compatibility', people: [me, { ...me, name: '상대', gender: 'M', y: 1989 }], privacyConsent: true }, today);
  const legacy = Object.fromEntries(['tojeong', 'lifetime', 'annual'].map(id => [id, createFortuneReport({ productId: id, people: [me], targetYear: id === 'tojeong' ? 2026 : 2027, privacyConsent: true }, today).html]));
  const orders = { book: { title: book.title, reports: book.reports }, legacy: { title: '예전 묶음', reports: legacy }, pair: { title: pair.title, productId: 'compatibility', html: pair.html } };
  const app = express();
  app.get('/:kind', async (req, res) => {
    const order = orders[req.params.kind];
    try { await sendOrderPdf(order, order.reports ? null : presentStoredReport(order), res); } catch (err) { res.destroy(err); }
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  for (const kind of Object.keys(orders)) {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/${kind}`);
    assert.equal(res.headers.get('content-type'), 'application/pdf', kind);
    assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString(), '%PDF-', kind);
  }
});
