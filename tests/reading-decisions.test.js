import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine/index.js';
import { myodDailyReadings } from '../src/domain/myod-daily.js';
import { myodWeekText } from '../src/domain/myod-week.js';
import { decide } from '../src/domain/reading-decision.js';
import { readingContext } from '../src/domain/reading-context.js';
import { monthWindow } from '../src/domain/plain-reading.js';
import { sourceDetail, tojeongPlain } from '../src/domain/tojeong-plain.js';
import { READINGS } from '../src/content/tojeong-readings.js';
import { ACTION } from '../src/content/plain-reading.js';
import { actionTag } from '../src/content/decision-tags.js';
const person={calendar:'solar',y:1992,m:8,d:21,noTime:true,timeMode:'exact',gender:'M'};

test('행동 원고 전체에 태그가 있고 공통 팁은 근거 결론에서 제외한다',()=>{
  let count=0;
  for (const [domain,groups] of Object.entries(ACTION)) for (const text of Object.values(groups).flat()) {
    const tag=actionTag(decide(domain,55,['일지충',-1]),text);
    assert.ok(tag?.id,text);
    if (text.includes('한 시간에 한 번')) assert.equal(tag.generic,true);
    count++;
  }
  assert.equal(count,224);
});

test('같은 건강 점수라도 형과 충은 회복과 일정 보류로 구분한다',()=>{
  const scores=[52,44,48,51];
  const plan=id=>{
    const ctx=readingContext('health',49,{main:[id,-1]},{scores,rows:scores.map(()=>['',new Map()])});
    return [ctx.decision,monthWindow('health',scores,'mid',ctx)];
  };
  const [a,first]=plan('일지형'),[b,second]=plan('일지충');
  assert.equal(a.stance,'회복');
  assert.equal(b.target,'일정');
  assert.match(first,/2일.*몸을/);
  assert.match(second,/2일.*익숙한/);
});

test('일간·주간·월간 추적은 원고·점수와 조회 순서를 바꾸지 않는다',()=>{
  for (const date of [{y:2031,m:12,d:31},{y:2032,m:2,d:29}]) {
    const c=E.buildChart(person);
    const get=(chart,trace)=>[myodDailyReadings(chart,E.day(chart,date),'today',trace),
      E.week(chart,date,{formatWeek:myodWeekText,trace}).cats,E.month(chart,date.y,date.m,{trace}).cats];
    const rows=[];
    const observed=get(c,x=>rows.push(x));
    assert.equal(rows.length,21);
    rows.forEach((row,i)=>{
      assert.ok(row.action && row.text && row.manuscript?.id && Array.isArray(row.remaining));
      assert.equal(row.decision.domain,E.CATS[i%7]);
      assert.equal(row.score,observed.flat()[i].score);
      if (i>=7) assert.equal(row.text,observed.flat()[i].text);
    });
    assert.deepEqual(observed,get(E.buildChart(person)));
  }
});

test('연속 구간의 정관은 성과, 귀인은 도움에 연결한다',()=>{
  const c=E.buildChart(person);
  const career=(m,d)=>E.week(c,{y:2031,m,d},{formatWeek:myodWeekText}).cats[0].text;
  assert.match(career(7,21),/성과/);
  assert.match(career(8,11),/물어보고/);
});

test('142괘의 조건과 여러 사람의 도움을 구분하고 부정된 횡재에는 적용하지 않는다',()=>{
  const date={y:2026,m:1,d:1};
  const {months}=tojeongPlain({code:142,targetYear:2026,period:{start:date,end:date}},READINGS[142]);
  assert.match(months[6].line,/견뎌야/);
  assert.match(months[7].line,/여러 사람/);
  assert.deepEqual(sourceDetail('귀인을 만나지 못하니 횡재도 없다.'),[]);
});

test('토정은 재물 손실의 출처와 집안의 조건을 구분한다',()=>{
  const line=(code,m)=>tojeongPlain({code,targetYear:2034,period:{start:{},end:{}}},READINGS[code]).months[m-1].line;
  assert.match(line(351,5),/친분/);
  assert.match(line(623,12),/가족.*계획/);
  assert.match(line(743,8),/도난/);
});

test('시점을 지정한 주간 원고는 지금·오늘과 겹치지 않는다',()=>{
  const c=E.buildChart(person);
  const rows=E.week(c,{y:2026,m:1,d:1},{formatWeek:myodWeekText}).cats;
  for (const row of rows) assert.doesNotMatch(row.text,/요일에 .*지금 해|요일에 .*이번 주 해|약이나 영양제/);
});

test('적합도가 낮거나 적용 조건이 없는 원고는 노출 이력으로 승격되지 않는다',async()=>{
  const {bestEligible,decisionKey}=await import('../src/domain/reading-decision.js');
  const {rankOptions}=await import('../src/domain/reading-context.js');
  const high={fit:2,seen:true};
  assert.deepEqual(bestEligible([{fit:1,seen:false},high,{fit:0}]),[high]);
  const d=decide('money',61,['정재',2],['겁재',-2]);
  assert.equal(d.balance,'even');
  assert.notEqual(decisionKey(d),decisionKey(decide('money',61,['정재',2],['겁재',-3])));
  assert.equal(rankOptions({decision:d,scores:[61]},['등록되지 않은 행동'],'practice',new Set()).choice,'');
});

test('월별 원문에서 도움의 주체와 부정된 횡재를 구별한다',async()=>{
  const {sourceSlots}=await import('../src/domain/tojeong-plain.js');
  assert.equal(sourceSlots('귀인을 만나지 못하니 횡재도 없다.').windfall,false);
  assert.equal(sourceSlots('여러 사람이 도와서 길하고 기쁨이 있다.').helper,'group');
});

test('개인별 한도와 판단 불일치는 집계 평균으로 상쇄할 수 없다',async()=>{
  const {decisionFailures}=await import('../scripts/decision-guard.mjs');
  const worst={'14day-person':{hits:6,n:100},'14day-zodiac':{hits:1,n:100}};
  assert.deepEqual(decisionFailures({'month inconsistent':{hits:1}},worst,'holdout'),
    ['14day-person','month inconsistent']);
});
