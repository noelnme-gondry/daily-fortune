import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChart,addDays,day,week} from '../src/engine/index.js';
import {myodDailyReadings} from '../src/domain/myod-daily.js';
import {myodWeekText} from '../src/domain/myod-week.js';
import {createFortuneReport} from '../src/server/fortune-report.js';

// Synthetic examples from the independent review. No user records.
const start={y:2039,m:12,d:12};
const input=(y,m,d,gender,time)=>({calendar:'solar',timeMode:'exact',noTime:!time,y,m,d,gender,time});
function weekly(person,field,j) {
  const rows=[];
  week(buildChart(person),addDays(start,j*7),{formatWeek:myodWeekText,trace:r=>rows.push(r)});
  return rows.find(r=>r.cat===field);
}

test('신체 부담을 짚은 날은 취침 전 할 일 기록보다 활동량을 조절하도록 한다',()=>{
  const c=buildChart(input(1977,8,15,'M',null));
  const rows=[];
  myodDailyReadings(c,day(c,start),'today',r=>rows.push(r));
  const row=rows.find(r=>r.cat==='health');
  assert.equal(row.main[0],'일지형');
  assert.match(row.action,/분량|자세|움직|몸|쉬|줄이/);
  assert.doesNotMatch(row.action,/아침에 제일 먼저|적어 둬/);
});

test('근거가 탐구에서 응용으로 바뀌면 같은 요약 행동을 반복하지 않는다',()=>{
  const person=input(1976,11,13,'M','23:58');
  const [first,next]=[11,13].map(j=>weekly(person,'study',j));
  assert.deepEqual([first.main[0],next.main[0]],['편인','정인']);
  assert.notEqual(first.manuscript.id,next.manuscript.id);
  assert.match(first.action,/차이|설명|대조|전제|근거|질문|개념|탐구/);
  assert.match(next.action,/원리|문제|예시|조건|적용|실력|설명|풀이/);
});

test('수입 가능성은 입금이나 저축 여력으로 단정하지 않는다',()=>{
  const person=input(1990,7,27,'F','00:02');
  for (const j of [11,14]) {
    const row=weekly(person,'money',j);
    assert.ok(['식신','상관'].includes(row.main[0]));
    assert.doesNotMatch(row.text,/저축 금액|적금|큰돈이 들어오는|여유가 생긴 김에|지갑이 넉넉/);
    assert.match(row.action,/조건|정산|비용|지급|거래|받을|대가/);
  }
});

test('지나간 대운에서는 과거의 사건을 단정하거나 그때 직장·연애 계획을 지시하지 않는다',()=>{
  const report=createFortuneReport({productId:'bundle',people:[input(1976,11,13,'M','23:58')],
    targetYear:2040,tojeongYear:2040,privacyConsent:true},start);
  const cycles=[...report.reports.book.matchAll(/<article class="book-cycle is-past"[^>]*>([\s\S]*?)<\/article>/g)];
  assert.ok(cycles.length>=3);
  for(const [,html] of cycles) {
    assert.doesNotMatch(html,/계획을 잡아|밀어붙이지|먼저 시간을 내고|움직이세요/);
    assert.match(html,/떠올려 보세요|돌아보세요/);
    assert.match(html,/최고 .*년|매년 /);
  }
});

test('주간 부담은 근거가 강한 날과 실제 조치에 연결한다',()=>{
  const cases=[
    [input(1988,9,23,'F',null),2,10,'health','일지형','posture',/목요일.*자세/],
    [input(1963,6,12,'M','00:01'),4,28,'health','편관','workload',/화요일.*(?:마칠 시각.*쉬|쉴 시간을 먼저 빼고.*남은 시간)/],
    [input(2000,2,24,'M','00:01'),7,7,'love','비견','disagree',/금요일.*상대의 이유/],
  ];
  for (const [profile,m,d,cat,driver,scope,action] of cases) {
    const rows=[];
    week(buildChart(profile),{y:2031,m,d},{formatWeek:myodWeekText,trace:r=>rows.push(r)});
    const row=rows.find(r=>r.cat===cat);
    assert.equal(row.main[0],driver);
    assert.equal(row.manuscript.requires.direction,'burden');
    assert.equal(row.manuscript.scope,scope);
    assert.match(row.action,action);
    assert.ok(row.text.endsWith(row.action));
  }
});

test('일간 비용 부담은 원인에 따라 공동 정산과 구매 보류를 구분한다',()=>{
  for (const [profile,date,driver,pattern] of [
    [input(1971,10,23,'F',null),{y:2032,m:1,d:28},'비견',/영수증.*함께 쓴/],
    [input(1986,1,11,'M','14:21'),{y:2031,m:6,d:2},'편인',/다음 수입 전까지 필요한 금액/],
  ]) {
    const c=buildChart(profile),rows=[];
    myodDailyReadings(c,day(c,date),'today',r=>rows.push(r));
    const row=rows.find(r=>r.cat==='money');
    assert.equal(row.main[0],driver);
    assert.match(row.action,pattern);
    assert.doesNotMatch(row.text,/감면 조건/);
  }
});
