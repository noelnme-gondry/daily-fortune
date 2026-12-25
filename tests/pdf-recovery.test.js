import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Writable } from 'node:stream';
import { gzipSync } from 'node:zlib';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';
import { sendGroupZip, sendOrderPdf } from '../src/server/group-pdf.js';

const PDF = Buffer.from('%PDF-1.7 test');
const never = () => new Promise(() => {});

class FakeBrowser extends EventEmitter {
  connected = true;
  constructor(dies) { super(); this.dies = dies; }
  isConnected() { return this.connected; }
  // 실제 Chromium처럼 죽으면 연결은 끊기지만 보낸 요청은 끝나지 않는다.
  crash() { setTimeout(() => { this.connected = false; this.emit('disconnected'); }, 5); return never(); }
  async newPage() {
    // 서버용 Chromium은 두 번째 페이지를 열면 죽는다.
    if (this.opened) return this.crash();
    this.opened = true;
    if (this.dies === 'page') return this.crash();
    return { route: async () => {}, emulateMedia: async () => {}, setContent: async () => {}, close: async () => {},
      evaluate: async () => ['Pretendard'], pdf: async () => this.dies === 'print' ? this.crash() : PDF };
  }
  async close() { this.connected = false; }
}

function response() {
  const chunks = [];
  const res = new Writable({ write(chunk, _, done) { chunks.push(chunk); done(); } });
  for (const name of ['set', 'type', 'attachment', 'setHeader']) res[name] = () => res;
  res.send = body => { res.end(body); return res; };
  res.body = () => Buffer.concat(chunks);
  return res;
}

const order = { title: '검증의 운세 · 2027년', reports: { book: '<!doctype html><html><head><style></style></head><body><main></main></body></html>' } };

test('PDF를 만들다 브라우저가 죽어도 새로 띄워 끝내고, 다음 사람의 차례를 막지 않는다', { timeout: 20000 }, async t => {
  const queue = ['page', null, 'print', null, 'page', 'page', null];
  let launched = 0;
  const { launch } = chromium;
  chromium.launch = async () => new FakeBrowser(queue[launched++]);
  t.after(() => { chromium.launch = launch; });
  for (const count of [2, 4]) {
    const res = response();
    await sendOrderPdf(order, null, res);
    assert.deepEqual(res.body(), PDF);
    assert.equal(launched, count);
  }
  await assert.rejects(sendOrderPdf(order, null, response()), error => error.status === 503);
  const next = response();
  await sendOrderPdf(order, null, next);
  assert.deepEqual(next.body(), PDF);
});

test('여러 사람의 ZIP은 사람마다 브라우저를 새로 띄워 한 번에 만든다', { timeout: 20000 }, async t => {
  const { launch } = chromium;
  let launched = 0;
  chromium.launch = async () => { launched++; return new FakeBrowser(null); };
  t.after(() => { chromium.launch = launch; });
  const res = response();
  res.flushHeaders = () => {};
  const entries = [1, 2, 3].map(index => ({ index, name: '사람' + index }));
  await sendGroupZip({ id: 'order-12345678', entries, load: async () => ({ content: gzipSync(JSON.stringify(order.reports)).toString('base64') }) }, res);
  assert.equal(launched, 3);
  assert.equal(Object.keys(unzipSync(res.body())).length, 3);
});
