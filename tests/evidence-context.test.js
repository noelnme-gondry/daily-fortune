import test from 'node:test';
import assert from 'node:assert/strict';
import { registerExtra } from '../src/content/decision-tags.js';
import { month, week, buildChart, bandOf } from '../src/engine/index.js';
import { myodWeekText } from '../src/domain/myod-week.js';
import { readingContext, selectFor } from '../src/domain/reading-context.js';
import { monthWindow, plainBand } from '../src/domain/plain-reading.js';
import { natalPortrait } from '../src/domain/natal-portrait.js';
import { cycleSummary } from '../src/domain/book-context.js';
import { pairedReason } from '../src/content/plain-reading.js';
import { DAY_MASTER } from '../src/content/book-text.js';
import { offsetEffect } from '../src/content/driver-decisions.js';

test('경계 점수와 반대 근거의 부호를 보존한다',()=>{
  for(const [s,band] of [[44,'low'],[45,'mid'],[59,'mid'],[60,'good'],[74,'good'],[75,'high']]){
    assert.equal(plainBand(s),band);
    assert.equal(bandOf(s),band);
  }
  assert.equal(offsetEffect('money','겁재',-1,-1),null);
  assert.equal(offsetEffect('money','겁재',-1,undefined),null);
  assert.match(offsetEffect('money','겁재',-1,1),/지출.*늦어지면/);
});

test('기간·사람 식별자가 달라도 같은 근거는 같은 판단을 지지한다',()=>{
  const ctx=(scores,label)=>readingContext('move',66,{main:['역마',1]},
    {identity:label,scores,rows:scores.map(()=>[label,new Map([['역마',1]])])});
  const a=ctx([50,61,70,59],'월요일'),b=ctx([50,61,70,59],'금요일');
  const choose=x=>selectFor(x,['서로 의견을 나눠 보세요.','새 길을 찾아보세요.'],'practice');
  assert.equal(choose(a),choose(b));
  assert.equal(monthWindow('move',[61,50,70,59],'good',a),'');
  assert.match(monthWindow('move',a.scores,'good',a),/2~3일/);
  assert.equal(monthWindow('move',[60,60,60,60],'good',a),'');
  assert.equal(monthWindow('move',[61,61,45,61,61],'good',a).includes('1~2일·4~5일'),true);
});

test('이동운은 떨어져 있는 두 고점이나 가까운 역마일에만 대체 일정을 권한다',()=>{
  const resolve=(scores,day,sign=1)=>{
    const name=i=>'월화수목금토일'[i];
    const context=readingContext('move',66,{main:['역마',sign]},
      {scores,rows:scores.map((_,i)=>[name(i)+'요일',new Map([['역마',i===day?sign:0]])])});
    const high=Math.max(...scores),low=Math.min(...scores);
    const days=n=>scores.flatMap((s,i)=>s===n?[{label:name(i)}]:[]);
    return myodWeekText({conclusion:'이동이 좋은 한 주입니다.',reason:'역마가 있어.',action:'평소와 다른 길로 다녀 보세요.',context},
      {best:days(high),quiet:days(low),high,low,kind:'mixed'},'move');
  };
  const separate=[52,77,61,62,75,62,68];
  assert.match(resolve(separate,1),/화요일이 어렵다면 금요일/);
  assert.doesNotMatch(resolve([52,77,61,62,74,62,68],1),/어렵다면/);
  assert.doesNotMatch(resolve([52,77,76,62,72,62,68],1),/어렵다면/);
  assert.doesNotMatch(resolve(separate,1,-1),/어렵다면/);
  assert.match(resolve([57,62,78,53,70,62,68],4),/수요일이 어렵다면 역마 기운이 강한 금요일/);
  assert.doesNotMatch(resolve([57,62,78,53,69,62,68],4),/어렵다면/);
  assert.doesNotMatch(resolve([57,62,64,53,59,62,60],4),/어렵다면/);
});

test('공동 최고점일 때 첫날만 추천하거나 낮은 날까지 묶지 않는다',()=>{
  const scores=[68,64,72,64,66,87,87];
  const context=readingContext('move',78,{main:['편재',.4]},
    {scores,rows:scores.map((_,i)=>['월화수목금토일'[i]+'요일',new Map([['편재',i===6?1:0]])])});
  const text=myodWeekText({conclusion:'이동이 좋은 한 주입니다.',reason:'편재가 있어.',action:'새로운 동네를 걸어 보세요.',context},
    {best:[{label:'토'},{label:'일'}],quiet:[{label:'화'},{label:'목'}],high:87,low:64,kind:'rising'},'move');
  assert.match(text,/토요일·일요일 중 일정에 맞는 날을 골라 새로운 동네를 걸어 봐\.$/);
  assert.doesNotMatch(text,/하루만 고른다면/);
});

test('직전 선택이 밀렸을 때는 실제 채택한 조언을 비교하고 같은 근거는 재사용한다',()=>{
  const choices=['함께 계획을 세워 봐.','동료와 계획을 나눠 봐.','함께 계획을 이어 가.'];
  choices.forEach((t,i)=>registerExtra('career','handoff',i,t));
  const ctx=score=>readingContext('career',score,{main:['비견',.5]},
    {scores:Array(7).fill(score),rows:Array(7).fill(['',new Map([['비견',.5]])])});
  const cases=Array.from({length:14},(_,i)=>ctx(i+60));
  const pick=(p,...previous)=>selectFor({...p,previous},choices,'practice');
  const [a,b,c]=cases.filter(p=>cases.filter(q=>pick(p)===pick(q)).length>=3)
    .sort((p,q)=>pick(p).localeCompare(pick(q)));
  assert.equal(pick(a),pick(b));
  assert.equal(pick(a),pick(c));
  assert.equal(new Set([pick(a),pick(b,a),pick(c,b,a)]).size,3);
  assert.equal(pick(b,c,b,a),pick(b,a));
});

test('사주 비중이 동률이면 한쪽을 주된 성격으로 단정하지 않는다',()=>{
  for (let dm=0;dm<10;dm++) {
    const p={dm,share:[.3,.3,.2,.1,.1],roles:{yong:2}};
    assert.equal(natalPortrait(p),DAY_MASTER[dm].core);
    assert.ok(natalPortrait({...p,share:[.41,.3,.09,.1,.1]}).startsWith(DAY_MASTER[dm].core.split('. ')[0]+'.'));
  }
});

test('윤일, 연말·연초, 시간 미상과 캐시 축출 뒤에도 같은 근거와 점수가 유지된다',()=>{
  const input={y:1988,m:2,d:29,calendar:'solar',gender:'F',noTime:true,time:null,timeMode:'exact'};
  const c=buildChart(input);
  for (const d of [{y:2028,m:2,d:29},{y:2027,m:1,d:1},{y:2026,m:12,d:31}]) {
    const trace=[],args={formatWeek:myodWeekText,trace:t=>trace.push(t)};
    const w=week(c,d,args);
    assert.equal(trace.length,7);
    assert.deepEqual(w.cats.map(x=>x.score),week(c,d).cats.map(x=>x.score));
    const result=month(c,d.y,d.m);
    for(let m=1;m<=9;m++) month(c,2029,m);
    assert.deepEqual(month(c,d.y,d.m),result);
    assert.deepEqual(month(buildChart(input),d.y,d.m),result);
    assert.deepEqual(week(buildChart(input),d,{formatWeek:myodWeekText}),w);
  }
});

test('오행과 자리의 방향을 유지하고 확인되지 않은 오행은 덧붙이지 않는다',()=>{
  assert.equal(pairedReason('money',['정재',1],['오행',.4],null),null);
  assert.match(pairedReason('money',['정재',1],['오행',-.4],[0,0,-1,0,0]),/흙.*빠져나갑니다/);
  assert.match(pairedReason('career',['정관',1],['월지충',-1]),/직장·사회.*충.*흔들립니다/);
  assert.match(pairedReason('career',['정관',1],['월지합',1]),/직장·사회.*합.*손을 보탭니다/);
});

test('대운 요약에 동점 분야와 앞뒤 실제 5년 평균을 모두 반영한다',()=>{
  const years=Array.from({length:10},(_,i)=>({score:i<5?55:64}));
  const cats=['연애운','이동운','건강운'].map((name,i)=>({name,score:i===2?61:74}));
  const summary=cycleSummary({score:65,cats,years});
  assert.match(summary,/뒤 5년의 연도별 평균이 9점 더 높습니다/);
  assert.match(summary,/연애운·이동운\(74점\)/);
  assert.match(summary,/건강운\(61점\)도 좋은 흐름/);
  assert.doesNotMatch(summary,/조심해야/);
});
