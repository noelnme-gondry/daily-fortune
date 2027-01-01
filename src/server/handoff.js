import { randomBytes } from 'node:crypto';
import { PurchaseError } from './fortune-report.js';
import { validOrderId } from '../domain/fortune-products.js';

const expired = () => new PurchaseError('사용할 수 없는 코드입니다. 받은 기기에서 새로 시작해 주세요.', 409);
const ttl = 300000;

// 수신 브라우저가 만든 코드를 구매자가 직접 확인한다. 주문 번호, 쿠키, 출생 정보는 코드에 없다.
// 단일 서버 메모리에서만 사용한다. 재시작·만료·취소 때 모든 임시 권한은 소멸한다.
export function createHandoff(service, enabled, now = Date.now) {
  const entries = new Map();
  function discard(code) {
    clearTimeout(entries.get(code)?.timer);
    entries.delete(code);
  }
  function check(code) {
    const entry = typeof code === 'string' && entries.get(code);
    if (!entry || entry.until <= now()) throw expired();
    return entry;
  }
  function issue(receiver, kind) {
    if (!receiver || !['gift', 'pdf'].includes(kind) || !enabled[kind]) throw expired();
    const at = now();
    for (const [code, entry] of entries) {
      if (entry.until <= at || (entry.receiver === receiver && entry.kind === kind)) discard(code);
    }
    if (entries.size >= 512) throw new PurchaseError('잠시 후 다시 시도해 주세요.', 429);
    const code = randomBytes(12).toString('hex');
    const session = { receiver, kind, until: at + ttl };
    entries.set(code, session);
    session.timer = setTimeout(() => discard(code), ttl).unref();
    return { code, expiresIn: ttl / 1000 };
  }
  async function approve(owner, { code, orderId, kind, consent }) {
    const entry = check(code);
    if (!owner || consent !== true || entry.kind !== kind || entry.receiver === owner || entry.owner ||
        !validOrderId(orderId)) throw expired();
    const order = await service.get(orderId, owner);
    if (check(code) !== entry || entry.owner || order.status !== 'PAID' || order.reason) throw expired();
    if (kind === 'pdf') {
      if (order.credits || order.members || order.productId !== 'bundle' || order.legacyBundle) throw expired();
    } else {
      if (!order.credits || !order.remaining || !Array.isArray(order.members)) throw expired();
      entry.firstIndex = order.members.length + 1;
    }
    // 동일한 주문의 이전 승인을 무효화한다. 선물은 승인 때의 순번에만 유효하다.
    for (const [key, prior] of entries) if (prior.orderId === orderId) discard(key);
    const reply = kind === 'gift' ? randomBytes(8).toString('hex') : undefined;
    Object.assign(entry, { owner, orderId, reply });
    return { approved: true, reply, expiresIn: Math.max(1, Math.floor((entry.until - now()) / 1000)) };
  }
  function cancel(user, code) {
    const entry = check(code);
    if (!user || (user !== entry.owner && user !== entry.receiver)) throw expired();
    discard(code);
    return { cancelled: true };
  }
  async function claim(receiver, { code, kind, consent, person, reply }) {
    const entry = check(code);
    if (!entry.owner || receiver !== entry.receiver || entry.kind !== kind || consent !== true || (kind === 'gift' && entry.reply !== reply)) throw expired();
    // 첫 await 이전에 코드를 소비한다. 응답 유실 시 같은 권한으로 재시도할 수 없다.
    discard(code);
    const { orderId, owner, firstIndex } = entry;
    if (kind === 'gift') {
      try {
        if (typeof person?.name !== 'string' || !person.name.trim()) throw expired();
        await service.addMembers(orderId, owner, { people: [person], firstIndex, privacyConsent: true });
      } catch {
        // 구매자의 기존 등록 여부, 원주문 번호나 중복 확인값을 수신자에게 노출하지 않는다.
        throw new PurchaseError('등록 여부와 남은 선택권을 구매자의 보관함에서 먼저 확인하세요. 새 코드가 필요합니다.', 409);
      }
    }
    const order = await service.get(orderId, owner, true);
    if (order.status !== 'PAID') throw expired();
    if (kind === 'gift') return { member: await service.member(order, firstIndex) };
    if (order.productId !== 'bundle' || !order.reports?.book || order.credits || order.members) throw expired();
    return { order };
  }
  return { issue, approve, claim, cancel };
}

export function installHandoff(router, service, flags) {
  if (!flags.pdf && !flags.gift) return;
  const api = createHandoff(service, flags);
  router.post('/handoff/:action', async (req, res, next) => {
    try {
      const { action } = req.params;
      const owner = req.fortuneOwner;
      const data = req.body || {};
      if (action === 'issue') return res.json(api.issue(owner, data.kind));
      if (action === 'approve') return res.json(await api.approve(owner, data));
      if (action === 'cancel') return res.json(api.cancel(owner, data.code));
      if (action !== 'claim') throw expired();
      const { order, member } = await api.claim(owner, data);
      const { sendOrderPdf, sendMemberPdf } = await import('./group-pdf.js');
      if (member) await sendMemberPdf(member, res, { anonymous:true });
      else await sendOrderPdf(order, null, res);
    } catch (error) {
      if (!res.destroyed && !res.headersSent) next(error);
    }
  });
}
