import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { inflateSync } from 'node:zlib';
import { unzipSync } from 'fflate';
import { buildMemberReports } from '../src/server/group-order.js';
import { memberPdfName, sendGroupZip, sendMemberPdf } from '../src/server/group-pdf.js';

test('가족 파일 이름은 주문에 실제로 남은 연도만 쓰고 동명 순번과 안전한 파일명을 유지한다', () => {
  const old = { index:1, name:'가상봄', id:'private-order-id', y:1993 };
  const one = { ...old, targetYear:2027 };
  const same = { ...one, tojeongYear:2027 };
  const mixed = { ...one, tojeongYear:2026 };
  assert.equal(memberPdfName(old), '1. 가상봄 운세책.pdf');
  assert.equal(memberPdfName(old, true), '1. 가상봄.pdf');
  assert.equal(memberPdfName(one), '1. 가상봄 운세책 · 연간 2027년.pdf');
  assert.equal(memberPdfName({ ...old, tojeongYear:2026 }, true), '1. 가상봄 · 토정비결 2026년.pdf');
  assert.equal(memberPdfName(same), '1. 가상봄 운세책 · 2027년.pdf');
  assert.equal(memberPdfName(mixed, true), '1. 가상봄 · 연간 2027년 · 토정비결 2026년.pdf');
  assert.equal(memberPdfName({ ...mixed, name:'a/b\\c:\n' }), '1. a_b_c__ 운세책 · 연간 2027년 · 토정비결 2026년.pdf');
  for (const inZip of [true, false]) {
    const files = [same, mixed].flatMap(member => [1,2].map(index => memberPdfName({...member,index}, inZip)));
    assert.equal(new Set(files).size, 4);
  }
});

// PDF 단언을 끝낸 뒤에만 임시 서버를 정리한다. 테스트 제한 시간이 지나면
// 열려 있는 요청도 취소해 HTTP 연결 대기 시간이 실제 실패 지점을 가리지 않도록 한다.
async function pdfClient(t, app) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  const base = 'http://127.0.0.1:' + server.address().port;
  return async path => {
    const timer = setTimeout(() => t.diagnostic('PDF 응답 헤더 대기 중 ' + path), 30000);
    try {
      return await fetch(base + path, { signal: t.signal, headers: { connection: 'close' } });
    } finally {
      clearTimeout(timer);
    }
  };
}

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
  const download = await pdfClient(t, app);
  const res = await download('/zip').catch(err => { throw exportError || err; });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /fortune-bundle-une-test-1-3\.zip/);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  assert.deepEqual(Object.keys(files), ['1. 출력 검증 · 2027년.pdf', '2. 출력 검증 · 2027년.pdf', '3. 셋째 · 2027년.pdf']);
  for (const bytes of Object.values(files)) assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), '%PDF-');
  assert.notDeepEqual(files['1. 출력 검증 · 2027년.pdf'], files['2. 출력 검증 · 2027년.pdf']);
  const range = unzipSync(new Uint8Array(await (await download('/zip?from=2&to=3')).arrayBuffer()));
  assert.deepEqual(Object.keys(range), ['2. 출력 검증 · 2027년.pdf', '3. 셋째 · 2027년.pdf']);
  const one = await download('/one');
  assert.equal(one.headers.get('content-type'), 'application/pdf');
  assert.match(decodeURIComponent(one.headers.get('content-disposition')), /3\. 셋째 운세책 · 2027년\.pdf/);
  assert.equal(Buffer.from(await one.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
});

// 압축된 객체 묶음까지 풀어 PDF 안의 글꼴 이름을 읽는다.
function pdfText(pdf) {
  const parts = [pdf.toString('latin1')];
  for (let at = pdf.indexOf('stream'); at !== -1; at = pdf.indexOf('stream', at + 6)) {
    const start = at + (pdf[at + 6] === 0x0d ? 8 : 7), end = pdf.indexOf('endstream', start);
    if (end === -1) break;
    try { parts.push(inflateSync(pdf.subarray(start, end)).toString('latin1')); } catch { /* 글꼴·그림 같은 다른 압축 */ }
    at = end;
  }
  return parts.join('\n');
}

test('단건 주문은 운세책·예전 세 풀이·궁합 모두 PDF 한 개로 받는다', { skip: process.platform !== 'linux', timeout: 240000 }, async t => {
  // 배포 서버처럼 시스템 글꼴이 하나도 없어도 글자(한글·한자)가 PDF에 들어가야 한다.
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(tmpdir() + '/no-fonts-');
  writeFileSync(dir + '/fonts.conf', `<?xml version="1.0"?><fontconfig><dir>${dir}/none</dir><cachedir>${dir}/cache</cachedir></fontconfig>`);
  const savedFontconfig = process.env.FONTCONFIG_FILE;
  process.env.FONTCONFIG_FILE = dir + '/fonts.conf';
  t.after(() => { if (savedFontconfig === undefined) delete process.env.FONTCONFIG_FILE; else process.env.FONTCONFIG_FILE = savedFontconfig; });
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
  let exportError;
  app.get('/:kind', async (req, res) => {
    const order = orders[req.params.kind];
    try { await sendOrderPdf(order, order.reports ? null : presentStoredReport(order), res); } catch (err) { exportError = err; res.destroy(err); }
  });
  const download = await pdfClient(t, app);
  for (const kind of Object.keys(orders)) {
    const res = await download(`/${kind}`).catch(err => { throw exportError || err; });
    assert.equal(res.headers.get('content-type'), 'application/pdf', kind);
    const pdf = Buffer.from(await res.arrayBuffer());
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-', kind);
    const embedded = new Set(pdfText(pdf).match(/\/(?:BaseFont|FontName)\s*\/[A-Z]{6}\+[\w-]+/g)?.map(name => name.split('+')[1].split('-')[0]));
    const korean = kind === 'book' ? 'Pretendard' : 'GowunDodum';
    assert.ok(embedded.has(korean), `${kind}: 한글 글꼴이 PDF에 들어가지 않았습니다 (${[...embedded]})`);
    if (kind !== 'pair') assert.ok(embedded.has('NotoSerifKR'), `${kind}: 한자 글꼴이 PDF에 들어가지 않았습니다 (${[...embedded]})`);
  }
  // 동시에 두 개보다 많이 받아도 거절하지 않고 차례로 만든다.
  const together = await Promise.all(['pair', 'pair', 'pair'].map(kind => download(`/${kind}`).catch(err => { throw exportError || err; })));
  for (const res of together) {
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  }
});
