import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoster } from '../src/domain/bundle-roster.js';
import { purchasePrice, fortuneProduct } from '../src/domain/fortune-products.js';
import { todayKST } from '../src/engine/core.js';
import { buildOrderReport, memberReports } from '../src/server/group-order.js';

test('수량별 가격은 묶음 전체에 20명부터 할인을 적용한다', () => {
  const bundle = fortuneProduct('bundle');
  for (const [q,total] of [[1,990],[2,1980],[19,18810],[20,15840],[21,16632],[30,23760],[31,24552]]) assert.equal(purchasePrice(bundle,q).total,total);
  for (const q of [0,-1,2.5,'20',null,Infinity]) assert.equal(purchasePrice(bundle,q), null);
  assert.equal(purchasePrice(fortuneProduct('compatibility'),2),null);
});

test('명단 원본 행 번호, 시각 세 형식, 평달·윤달과 동명이인 순서를 보존한다', () => {
  const r = parseRoster('이름\t생년월일\t달력\t성별\t시각\n같은이름\t1990-05-17\t양력\t여\t모름\n\n같은이름\t1990-05-18\t양력\t남\t묘시\n세번째\t1990-05-19\t양력\t여\t9:03\n오류\t1990-02-31\t양력\t여\t9:03');
  assert.equal(r.count,4);
  assert.deepEqual(r.people.map(p=>[p.name, p.noTime || p.timeBranch || p.time]),[['같은이름',true],['같은이름','3'],['세번째','09:03']]);
  assert.match(r.errors[0],/^6행 .*31일/);
  assert.match(parseRoster('윤달,2023-02-01,음력,,여,모름').errors[0],/평달 또는 윤달/);
  assert.equal(parseRoster('윤달,2023-02-01,음력,윤달,여,모름').people[0].leap,true);
});

test('주문은 명단 수를 검증하고 각 구매자의 세 풀이를 구매 당시 순서로 보관한다', async () => {
  const today = todayKST(), people=parseRoster('첫째,1990-05-17,양력,여,모름\n둘째,1993-06-21,양력,남,묘시').people;
  const input={productId:'bundle',quantity:2,privacyConsent:true,targetYear:today.y+1,people};
  await assert.rejects(buildOrderReport({...input,quantity:20},today),/명단 인원/);
  const {report,price}=await buildOrderReport({...input,amount:1},today);
  assert.equal(price.total,1980);
  for(const [i,m] of report.members.entries()) {
    const parts=memberReports(m);
    assert.deepEqual(Object.keys(parts),['tojeong','lifetime','annual']);
    for (const html of Object.values(parts)) assert.ok(html.includes('<h1>'+people[i].name+'의 '));
  }
});
