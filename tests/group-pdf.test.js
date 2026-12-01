import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { unzipSync } from 'fflate';
import { buildOrderReport } from '../src/server/group-order.js';
import { sendGroupZip } from '../src/server/group-pdf.js';

test('배포용 Linux Chromium으로 동명이인 두 명의 3종 풀이를 순번별 PDF ZIP으로 내보낸다', { skip:process.platform !== 'linux', timeout:90000 }, async t => {
  const birth = { name:'출력 검증', y:1990, m:5, d:17, calendar:'solar', gender:'F', noTime:true };
  const {report} = await buildOrderReport({ productId:'bundle', quantity:2, targetYear:2027, privacyConsent:true, people:[birth, {...birth, d:18}] }, {y:2026,m:12,d:1});
  const order = {...report, id:'fortune-test'};
  const app = express();
  let exportError;
  app.get('/', async (req, res) => {
    try { await sendGroupZip(order, res); }
    catch (err) { exportError = err; res.destroy(err); }
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening',resolve));
  t.after(() => new Promise(resolve=>server.close(resolve)));
  const res = await fetch('http://127.0.0.1:'+server.address().port).catch(err => { throw exportError || err; });
  assert.equal(res.status,200);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  assert.deepEqual(Object.keys(files),['1. 출력 검증.pdf','2. 출력 검증.pdf']);
  for (const bytes of Object.values(files)) assert.equal(Buffer.from(bytes.subarray(0,5)).toString(),'%PDF-');
  assert.notDeepEqual(files['1. 출력 검증.pdf'],files['2. 출력 검증.pdf']);
});
