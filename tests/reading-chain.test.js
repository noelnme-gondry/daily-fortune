import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as E from '../src/engine/index.js';
import { myodDailyReadings } from '../src/domain/myod-daily.js';
import { myodWeekText } from '../src/domain/myod-week.js';

function input(seed,i,year) {
  const b=createHash('sha256').update(seed+':'+i).digest();
  const chart=E.buildChart({calendar:'solar',y:1958+b[0]%48,m:1+b[1]%12,d:1+b[2]%28,
    gender:i%2?'M':'F',timeMode:'exact',noTime:i%4===0,time:i%4===0?null:['14:21','22:03','00:01'][i%3]});
  return [chart,E.addDays({y:year,m:1,d:1},b[3]+i*9)];
}

function render(chart,date,period) {
  const rows=[],trace=x=>rows.push(x);
  const output=period==='day' ? myodDailyReadings(chart,E.day(chart,date),'today',trace)
    : period==='week' ? E.week(chart,date,{formatWeek:myodWeekText,trace}).cats
      : E.month(chart,date.y,date.m,{trace}).cats;
  assert.equal(rows.length,7);
  return rows.map((x,i)=>({...x,output:output[i]}));
}

// Expectations describe the independent reader's objection, not a snapshot
// of the generator. Do not use these patterns for production selection.
const cases=[
  ['day',36,'hearFirst',/순서|의견/,/의견.*결론/],
  ['day',37,'bill',/입금 전|잔액/,/낼 돈.*잔액/],
  ['day',53,'scheduleGap',/시각|일정/,/다음 일정.*돌아올/],
  ...[55,83].map(n=>['day',n,'network',/업무|맡은 일/,/고민하는 업무.*경험.*도움/]),
  ['day',67,'returnSpot',/다시 찾|기록/,/장소.*저장/],
  ['day',68,'endurance',/힘|속도/,/절반.*속도/],
  ['day',82,'recovery',/휴식|회복/,/쉬기 전.*편해/],
  ['day',99,'combineWork',/대조|합치/,/초안.*채워/],
  ['day',124,'smallChallenge',/도전/,/남은 기운.*목표.*무리 없이/],
  ['week',10,'intro',/새로운 만남.*준비/,/첫 대화.*관심.*이유/],
  ['week',37,'rhythm/money/sustained/schedule',/지출.*시간/,/지출.*시간/],
  ['month',37,'rhythm/money/sustained/buffer',/지출.*시간/,/지출.*시간/],
  ['month',60,'inspiration',/발상.*정리/,/평소.*비교.*떠오른 생각/],
  ['month',68,'mentalRest',/마음을 가라앉힐 시간/,/알 수 없는 일.*결론.*서두르지/],
  ['month',79,'reschedule',/변경.*수수료/,/일정.*돌려받/],
];
for (const [period,n,id,title,action] of cases) test('해석과 행동 · '+period+' '+n+' '+id,()=>{
  const row=render(...input('for037sealed:new',n-1,2071),period)[(n-1)%7];
  assert.equal(row.selection.purpose,id);
  assert.match(row.text.split(/[.!?]/)[0],title);
  assert.match(row.action,action);
});

// Rotate inputs with the UTC day. Print the seed so CI failures can be replayed.
const seed=process.env.READING_QA_SEED || new Date().toISOString().slice(0,10);
test('최종 노출 원고 · 전 분야 일주월 · '+seed,()=>{
  for (let i=0;i<28;i++) {
    const args=input(seed,i,2030+i);
    for (const period of ['day','week','month']) {
      for (const {cat,selection,output,text,action,scene,manuscript} of render(...args,period)) {
        const {intent,purpose}=selection;
        const where=[seed,i,period,cat,purpose,text].join(' ');
        assert.ok(intent?.subject && intent.row && intent.id===purpose,where);
        assert.ok(action && text.endsWith(action),where);
        assert.doesNotMatch(text,/undefined|null|\{U\}|[!?。.]\.|(하기|할)하기/,where);
        if (period==='day') {
          assert.equal(output.id,intent.row,where);
          assert.equal(text,[output.headline,output.reason,scene,output.action].join(' '),where);
        } else {
          assert.equal(intent.row,manuscript.id,where);
          assert.equal(output.text,text,where);
          assert.ok(text.includes(intent.subject),where);
          if (period==='week') assert.equal(output.focus,intent.subject+'하기',where);
        }
      }
    }
  }
});
