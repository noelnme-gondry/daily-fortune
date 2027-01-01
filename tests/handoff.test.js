import test from 'node:test';
import assert from 'node:assert/strict';
import { handoffOptions } from '../src/domain/handoff.js';
import { createHandoff } from '../src/server/handoff.js';

const orderId = 'fortune_00000000-0000-4000-8000-000000000047';
const receiver = 'receiving-browser', buyer = 'original-browser';
function setup(kind = 'pdf') {
  let time = 0;
  const order = { status: 'PAID', productId:'bundle', reports:{ book:'one' },
    ...(kind === 'gift' && { credits:true, members:[], remaining:2 }) };
  let code;
  const service = {
    async get(id, owner) {
      if (id !== orderId || owner !== buyer || order.status !== 'PAID') throw new Error('Denied');
      return order;
    },
    async addMembers(id, owner, input) {
      await this.get(id,owner);
      if (input.firstIndex !== order.members.length + 1 || !order.remaining || !input.privacyConsent) throw new Error('Stale');
      order.members.push({ name: input.people[0].name });
      order.remaining--;
    },
    async member(o, index) { return o.members[index - 1]; },
  };
  const api = createHandoff(service, { [kind]:true }, () => time);
  code = api.issue(receiver,kind).code;
  const body = { code, kind, orderId, consent:true };
  return { api, order, body, expire:() => { time = 300000; } };
}
test('기기 이전과 가족 신청은 기본 비활성이고 권한을 서로 대체할 수 없다', () => {
  assert.deepEqual(handoffOptions({}), { pdf:false, gift:false });
  assert.throws(()=>createHandoff({},handoffOptions({})).issue(receiver,'pdf'));
  assert.throws(()=>setup().api.issue(receiver,'gift'));
});
test('원 기기의 승인과 수신 쿠키가 모두 있어야 한 번만 PDF를 받을 수 있다', async () => {
  const { api, body } = setup();
  await assert.rejects(api.claim(receiver,body));
  await assert.rejects(api.approve(receiver,body));
  await assert.rejects(api.approve('other',body));
  await assert.rejects(api.approve(buyer,{ ...body, consent:false }));
  await api.approve(buyer,body);
  await assert.rejects(api.approve(buyer,body));
  await assert.rejects(api.claim('stranger',body));
  assert.throws(()=>api.cancel('other',body.code));
  const results = await Promise.allSettled([api.claim(receiver,body),api.claim(receiver,body)]);
  assert.deepEqual(results.map(r=>r.status), ['fulfilled','rejected']);
  assert.equal(results[0].value.order.reports.book,'one');
});
test('취소·5분 만료·재발급·승인 후 부분취소 검토 시 이전 권한은 무효다', async () => {
  for (const change of [
    ({api,body})=>api.cancel(buyer,body.code),
    ({api,body})=>api.cancel(receiver,body.code),
    ({api})=>api.issue(receiver,'pdf'),
    ({order})=>{ order.status='REVIEW'; },
    ({expire})=>expire(),
  ]) {
    const setupCase = setup(), { api, body } = setupCase;
    await api.approve(buyer,body);
    change(setupCase);
    await assert.rejects(api.claim(receiver,body));
  }
});
test('가족 초대는 상호 확인과 동의 후 해당 순번만 1회 등록한다', async () => {
  const { api, body, order } = setup('gift');
  const { reply } = await api.approve(buyer,body);
  const input = { ...body, reply, person:{ name:'예시' } };
  await assert.rejects(api.claim(receiver,{ ...input, reply:'invalid' }));
  await assert.rejects(api.claim(receiver,{ ...input, consent:false }));
  assert.equal(order.remaining,2);
  const result = await api.claim(receiver,input);
  assert.deepEqual(result,{ member:{ name:'예시' } });
  await assert.rejects(api.claim(receiver,input));
  assert.equal(order.remaining,1);
});
test('가족 초대 중 원기기에서 먼저 등록했다면 다른 사람을 차감하지 않는다', async () => {
  const { api, body, order } = setup('gift');
  const { reply } = await api.approve(buyer,body);
  order.members.push({name:'먼저 등록'});
  await assert.rejects(api.claim(receiver,{...body, reply, person:{ name:'늦은 등록' }}), /보관함/);
  assert.deepEqual(order.members,[{name:'먼저 등록'}]);
});
