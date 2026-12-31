// 로컬 체험 전용. 운영 설정과 주문 저장소, 외부 결제망을 사용하지 않는다.
import express from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { createCommerceRouter, createCommerceService } from '../src/server/fortune-commerce.js';
import { PurchaseError } from '../src/server/fortune-report.js';
import { sha256 } from '../src/server/nicepay.js';
import { readAssets } from '../src/site/assets.js';
import { createSite } from '../src/site/render.js';
import { isoDate, todayKST } from '../src/engine/core.js';

Object.assign(process.env, {
  FORTUNE_PAID_READINGS: '1', FORTUNE_QUESTION_PRODUCTS: '1', ADSENSE_CLIENT: 'off', GA_MEASUREMENT_ID: '',
});
const port = 4197;
const host = `127.0.0.1:${port}`;
const origin = 'http://' + host;
const config = { origin, questions: true, enabled: true, mode: 'sandbox', methods: ['card'],
  clientId: 'local-preview', secretKey: randomBytes(32).toString('hex') };
const orders = new Map(), payments = new Map(), members = new Map();
const store = {
  get(id) {
    if (!orders.has(id)) throw new PurchaseError('체험 주문을 찾지 못했어요. 새로 주문해 주세요.', 404);
    return globalThis.structuredClone(orders.get(id));
  },
  put(order) { orders.set(order.id, globalThis.structuredClone(order)); },
  own(owner) { return [...orders.values()].filter(o => o.owner === owner).sort((a,b) => b.createdAt - a.createdAt); },
  purchaseKeys(owner) {
    return this.own(owner).map(order => ({ ...order,
      memberKeys: (members.get(order.id) || []).map(({ index, namedKey }) => ({ index, namedKey })),
    }));
  },
  members(id) { return (members.get(id) || []).map(({ index, name, createdAt }) => ({ index, name, createdAt })); },
  member(id, index) {
    const entry = members.get(id)?.[index - 1];
    if (!entry) throw new PurchaseError('등록한 사람이 없습니다.', 404);
    return entry;
  },
  addMembers(id, start, list, createdAt) {
    const rows = members.get(id) || [];
    if (rows.length !== start) throw new PurchaseError('남은 선택권을 확인해 주세요.', 409);
    members.set(id, rows.concat(list.map((m,i) => ({ ...m, index: start + i + 1, createdAt }))));
  },
};
const gateway = {
  approve(tid, amount) {
    const orderId = payments.get(tid)?.orderId;
    if (!orderId || store.get(orderId).amount !== amount) throw new PurchaseError('금액을 확인해 주세요.', 409);
    const ediDate = new Date().toISOString();
    const signature = sha256(tid + amount + ediDate + config.secretKey);
    const payment = { tid, amount, ediDate, signature, orderId, status: 'paid', currency: 'KRW', balanceAmt: amount };
    payments.set(tid, payment);
    return payment;
  },
  lookup(tid) { return payments.get(tid); },
  netCancel(orderId) {
    for (const p of payments.values()) if (p.orderId === orderId) p.status = 'cancelled';
  },
};
const app = express();
const assets = readAssets(resolve('dist'));
const commerce = { config, store, gateway };
const service = createCommerceService(commerce);
app.use((req, res, next) => {
  if (req.headers.host !== host || (req.method === 'POST' && req.headers.origin !== origin)) return res.sendStatus(403);
  res.set('Referrer-Policy', 'same-origin').set('X-Robots-Tag', 'noindex').set('Cache-Control', 'no-store');
  res.set('Content-Security-Policy', "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; form-action 'self'; frame-ancestors 'self'");
  next();
});
app.get('/__local/pay.js', (req, res) => res.sendFile(resolve('scripts/preview-payment.js')));
app.post('/__local/confirm', express.json({ limit: '1kb' }), async (req, res) => {
  try {
    const token = /(?:^|;\s*)fortune_buyer=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
    if (!token) return res.sendStatus(403);
    const { orderId, amount, clientId } = await service.payment(req.body.orderId, sha256(token));
    if (amount !== req.body.amount) return res.sendStatus(409);
    const tid = randomUUID(), authToken = randomUUID();
    payments.set(tid, { orderId });
    res.json({ orderId, amount, clientId, tid, authToken, authResultCode: '0000',
      signature: sha256(authToken + clientId + amount + config.secretKey) });
  } catch (err) { res.sendStatus(err instanceof PurchaseError ? err.status : 500); }
});
app.use('/api/commerce', createCommerceRouter(commerce));
let day, site;
app.use((req, res, next) => {
  if (!req.path.endsWith('/')) return next();
  const today = isoDate(todayKST());
  if (today !== day) {
    site = createSite({ site: origin, assets });
    day = today;
  }
  const html = site.render(req.path);
  if (!html) return next();
  res.type('html').send(html.replace('<head>', '<head><script src="/__local/pay.js"></script>'));
});
app.use(express.static(resolve('dist'), { index: false, redirect: false }));
app.listen(port, '127.0.0.1', () => console.log(origin + '/shop/bundle/#report-start'));
