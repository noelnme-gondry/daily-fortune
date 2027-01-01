import test from 'node:test';
import assert from 'node:assert/strict';
import { monthlyBuyers, paymentLedger } from '../scripts/monthly-buyers.mjs';
import { campaignChannel, discoveryChannel, orderAttribution } from '../src/domain/campaign.js';
import { friendInvitation, nextMonthFile } from '../src/domain/month-invitation.js';

const id = n => 'fortune_' + String(n).padStart(36, '0');
const record = (i, owner, extra = {}) => ({ id: id(i), owner, status: 'PAID', tid: true, amount: 990, ...extra });
const header = 'day,orderId,approved,refunded\n';
const line = (i, date, amount = 990, refund = 0) => [date, id(i), amount, refund].join(',') + '\n';
test('월간 실승인 · 전월 구매, 자정, 여러 주문·선택권, 부분 취소, 다음 달 전액 취소를 구분한다', () => {
  const pg = paymentLedger(header + line(1,'2026-12-31') + line(2,'2027-01-01') +
    line(3,'2027-01-12') + line(4,'2027-01-31',1980) + line(4,'2027-02-02',0,990) +
    line(5,'2027-01-31') + line(5,'2027-02-01',0,990) + line(6,'2027-02-01'));
  const orders = [record(1,'x'), record(2,'x'), record(3,'x'),
    record(4, 'y', { amount: 1980, quantity: 2, settlement: { balance: 990 }, acquisition: { version: 1, channel: 'naver' } }),
    record(5,'z',{ status: 'CANCELLED' }),record(6,'a')];
  const report = monthlyBuyers('2027-01', pg, orders, true);
  assert.equal(report.uniqueOwners, 2);
  assert.equal(report.net, 2970);
  assert.equal(report.approvals, 4);
  assert.equal(report.fullRefunds, 1);
  assert.equal(report.partialRefunds, 1);
  assert.equal(report.retainedOrders, 3);
  assert.equal(report.channels.naver.first, 1);
  assert.equal(report.channels.unknown.returning, 1);
  assert.equal(monthlyBuyers('2027-01', pg, orders).buyers.historyUnknown, 1);
  assert.doesNotMatch(JSON.stringify(report), /fortune_|"x"|"y"/);
});
test('월간 실승인 · 식별 불가·상태 보류·불일치·원장 누락은 첫 구매로 보고하지 않는다', () => {
  const pg = paymentLedger(header + [1,2,3,4,5].map(i => line(i,'2027-01-12')).join(''));
  const orders = [record(1,'x'),record(2,'y',{ status:'REVIEW' }),record(3,'z',{ amount:1980 }),record(4,null),record(6,'w')];
  const report = monthlyBuyers('2027-01',pg,orders,true);
  assert.equal(report.uniqueOwners,1);
  assert.equal(report.buyers.first,0);
  assert.equal(report.buyers.historyUnknown,1);
  assert.deepEqual(Object.values(report.issues),[1,1,1,1,1]);
  for (const csv of [line(1,'2027-02-29'),line(1,'2027-01-01',-990),line(1,'2027-01-01').repeat(2),
    line(2,'2027-01-01')+line(2,'2027-01-02')]) assert.throws(()=>paymentLedger(header+csv));
});
test('캠페인에는 사전 정의한 채널만, 주문에는 명시적 선택이 있을 때만 저장한다', () => {
  assert.equal(campaignChannel('?utm_campaign=jan27&utm_source=naver&utm_content=secret'), 'naver');
  assert.equal(campaignChannel('?utm_campaign=jan27&utm_source=secret'), null);
  assert.equal(campaignChannel('?utm_medium=share&utm_campaign=friend'), 'share');
  assert.deepEqual(orderAttribution({ campaignChannel:'naver' }), {});
  assert.deepEqual(orderAttribution({ campaignChannel:'private', campaignConsent:true }), {});
  assert.deepEqual(orderAttribution({ campaignChannel:'kakao', campaignConsent:true, note:'secret' }),
    { acquisition:{ channel:'kakao', version:1 } });
});
test('친구 초대와 달력은 주문·프로필을 담지 않고 연말에도 다음 달 하루만 만든다', () => {
  const source = 'https://example.com/shop/result/?orderId=secret#member';
  const url = new URL(friendInvitation(source,2027));
  assert.equal(url.pathname, '/year/2027/');
  assert.equal(campaignChannel(url.search), 'share');
  const file = nextMonthFile(source,{ y:2027, m:12 },new Date('2027-12-01T00:00:00Z'));
  assert.match(file,/DTSTART;VALUE=DATE:20280101\r\nDURATION:P1D/);
  assert.doesNotMatch(file + url, /secret|orderId|RRULE|member/);
});

test('검색·AI 유입은 알려진 도메인만 분류하고 선택에 동의한 순구매만 집계한다', () => {
  const search = discoveryChannel('', 'https://m.search.naver.com/search.naver?query=secret');
  const ai = discoveryChannel('', 'https://chatgpt.com/c/secret');
  assert.equal(search, 'search_referral');
  assert.equal(ai, 'ai_referral');
  assert.equal(discoveryChannel('?utm_source=chatgpt.com', ''), ai);
  for (const url of ['https://google.com.attacker.invalid/', 'https://www.google.com@other.invalid/', 'https://unse.example/', 'invalid', '']) {
    assert.equal(discoveryChannel('', url), null);
  }
  for (const query of ['?gclid=123', '?msclkid=x', '?n_ad=1', '?utm_medium=cpc', '?utm_campaign=jan27&utm_source=naver']) {
    assert.equal(discoveryChannel(query, 'https://www.google.com/'), null);
  }
  const pg = paymentLedger(header + [1, 2, 3].map(i => line(i, '2027-01-12')).join(''));
  const orders = [search, ai, ai].map((campaignChannel, i) => record(i + 1, 'owner' + i,
    orderAttribution({ campaignChannel, campaignConsent: i < 2 })));
  const report = monthlyBuyers('2027-01', pg, orders, true);
  assert.equal(report.channels.search_referral.first, 1);
  assert.equal(report.channels.ai_referral.first, 1);
  assert.equal(report.channels.unknown.first, 1);
  assert.doesNotMatch(JSON.stringify(orders), /secret|chatgpt|naver/);
});
