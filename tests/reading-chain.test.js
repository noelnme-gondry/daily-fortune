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
  ['day',36,'hearFirst',/순서|의견/,/윗사람의 말.*네 생각/],
  ['day',37,'bill',/먼저 낼 돈/,/먼저 내야 하는 금액.*남|먼저 내야 하는 금액.*나머지/],
  ['day',53,'scheduleGap',/시각|일정/,/다음 일정.*돌아올/],
  ...[55,1273].map(n=>['day',n,'network',/업무|맡은 일/,/고민하는 업무.*경험.*도움/]),
  ['day',326,'returnSpot',/다시 찾|기록/,/장소.*저장/],
  ['day',68,'endurance',/힘|속도/,/절반.*속도/],
  ['day',257,'recovery',/휴식|회복/,/쉬기 전.*편해/],
  ['day',124,'smallChallenge',/도전/,/남은 기운.*목표.*무리 없이/],
  ['week',45,'intro',/새로운 만남.*준비/,/첫 대화.*관심.*이유/],
  ['week',37,'rhythm/money/sustained/schedule',/지출.*시간/,/지출.*시간/],
  ['month',37,'rhythm/money/sustained/buffer',/지출.*시간/,/지출.*시간/],
  ['month',396,'inspiration',/발상.*정리/,/평소.*비교.*떠오른 생각/],
  ['month',68,'mentalRest',/마음을 가라앉힐 시간/,/당장 처리하지 않아도 될 일.*신경/],
  ['month',604,'reschedule',/변경에 드는 돈/,/옮길 때 드는 비용.*취소/],
];
for (const [period,n,id,title,action] of cases) test('해석과 행동 · '+period+' '+n+' '+id,()=>{
  const row=render(...input('for037sealed:new',n-1,2071),period)[(n-1)%7];
  assert.equal(row.selection.purpose,id);
  assert.match(row.text.split(/[.!?]/)[0],title);
  assert.match(row.action,action);
});

test('해석과 행동 · day combineWork',()=>{
  const chart=E.buildChart({calendar:'solar',y:1960,m:1,d:1,gender:'M',timeMode:'exact',noTime:false,time:'00:01'});
  const row=render(chart,{y:2031,m:1,d:13},'day').find(r=>r.cat==='career');
  assert.equal(row.selection.purpose,'combineWork');
  assert.match(row.text.split(/[.!?]/)[0],/대조|합치|합칠/);
  assert.match(row.action,/초안.*채워|공통 항목.*합쳐/);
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
