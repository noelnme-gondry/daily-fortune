import test from 'node:test';
import assert from 'node:assert/strict';
import { periodScene } from '../src/domain/period-scene.js';
import { sharedTopic } from '../src/domain/book-bridge.js';
import { workPair, appraisalFindings } from '../src/content/career-choices.js';
import { careerBook, cycleOpportunity } from '../src/server/career-book.js';
import { jointRoute, secondaryBasis } from '../src/domain/edition-actions.js';
import { experiments } from '../src/content/edition-choices.js';
import { fieldBalance, yearDecision } from '../src/domain/field-balance.js';
import { fieldLinks } from '../src/content/field-links.js';
import { stakes, tradeActions, specificTasks } from '../src/content/edition-stakes.js';
import { biggestShift, lifeTurn, monthlyTurn } from '../src/domain/period-shifts.js';
import { interviewQuestions } from '../src/server/career-book.js';
import { CATS, yearMonths, year } from '../src/engine/fortune.js';
import { yearBook } from '../src/engine/book.js';
import { buildChart } from '../src/engine/chart.js';
import { editions, editionIds } from '../src/content/editions.js';
import { editionMonths } from '../src/domain/editions.js';
import { josa } from '../src/engine/core.js';
const cat=(key,score)=>({key,name:({career:'직장운',health:'건강운',money:'금전운'})[key],score});
const row=(job,pay,rest)=>[cat('career',job),cat('money',pay),cat('health',rest)];

test('같은 직장운도 실제로 약한 분야에 따라 보수와 업무 인계가 갈린다',()=>{
  const pay=fieldBalance('career',row(79,41,65)),rest=fieldBalance('career',row(79,65,41));
  assert.match(pay.action,/보수/);
  assert.match(rest.action,/검수/);
  assert.equal(fieldBalance('career',row(79,41,41)),null);
  assert.equal(fieldBalance('career',row(50,45,49)),null);
  assert.equal(fieldBalance('career',row(60,55,58)),null);
  const seen=new Set();
  const months=row(79,41,51);
  assert.ok(fieldBalance('career',months,seen));
  assert.equal(fieldBalance('career',months,seen),null);
});

test('한 해 최고점과 최저점은 동점을 모두 보이고 실제 달의 다른 분야를 인용한다',()=>{
  const months=[row(62,40,66),row(50,33,65),row(62,60,60)];
  const {text:message,action}=yearDecision(months,'career','');
  assert.match(action,/보수/);
  assert.match(message,/1월·3월/);
  assert.match(message,/2월 50점/);
  assert.match(message,/1월 금전운\(40점\)/);
  assert.match(message,/실속/);
  assert.equal(yearDecision(months.slice(0,1),'career','유지').text,'유지');
});

test('교차 해석은 양쪽 상황에 알맞은 별도 문장을 갖추고 대사나 빈칸이 없다',()=>{
  const advice=new Set();
  for (const area of CATS) {
    for (const key of CATS.filter(k=>k!==area)) for(const text of fieldLinks[area][key]){
      assert.equal(text.split(/(?<=\.) /).length,2);
      assert.doesNotMatch(text,/[“”]|undefined|NaN/);
      advice.add(text.split(/(?<=\.) /)[1]);
    }
  }
  assert.equal(advice.size,84);
  for (const id of editionIds) {
    const choices=new Set();
    for(const i of [0,1]) {
      for (const [j,target] of stakes[id][i].entries()) for (const sign of [0,1]) {
        const copy=specificTasks[id]?.[i][j][sign] ?? josa(target,'을/를')+' '+tradeActions[id][i][sign];
        assert.doesNotMatch(copy,/undefined|NaN|[“”]|\?/);
        choices.add(copy);
      }
    }
    assert.equal(choices.size,20);
  }
});

test('대운은 연간 분야의 앞뒤 5년 평균을 대조하고 동점이나 작은 편차에는 단정하지 않는다',()=>{
  const start=row(60,40,67);
  const shift=row(63,61,60);
  assert.equal(biggestShift(shift,start)[0].key,'money');
  const years=Array.from({length:10},(_,i)=>({cats:i<5?start:shift}));
  const cycle={years,cats:start,age:33,past:false};
  const seen=new Set();
  assert.match(lifeTurn(cycle,seen,2026),/금전운.*40점.*61점/);
  assert.equal(lifeTurn(cycle,seen,2026),'');
  assert.doesNotMatch(lifeTurn({...cycle,age:6},new Set(),2026),/거래|투자/);
  assert.equal(monthlyTurn(row(65,45,67),start,new Set()),'');
  assert.equal(monthlyTurn(row(64,41,67),start,new Set()),'');
});

test('용신과 월운이 같아도 실제 원국 주성향이 다르면 첫 확인 대상이 바뀐다',()=>{
  const base={yong:0,main:{tags:{move:[['식신',3]],rise:[['정관',4]]}}};
  const ask=i=>interviewQuestions({...base,primaryGroup:i});
  assert.equal(new Set([0,1,2,3,4].map(i=>ask(i)[0])).size,5);
  assert.match(ask(null)[0],/동료 수/);
});

test('연간 무료 풀이와 운세책의 점수 및 강화판에서 재사용하는 점수에는 재가중치를 붙이지 않는다',()=>{
  const c=buildChart({calendar:'solar',y:1990,m:3,d:16,gender:'F',time:null});
  const months=yearMonths(c,2027),book=yearBook(c,2027);
  assert.deepEqual(year(c,2027).cats.map(x=>x.score),book.cats.map(x=>x.score));
  for(const id of editionIds.filter(k=>editions[k].axes)){
    const expected=months.map(m=>editions[id].axes.map(k=>m.cats.find(x=>x.key===k).score));
    assert.deepEqual(editionMonths(id,c,{y:2027,m:1,d:1},12).map(m=>m.scores),expected);
  }
});

test('다른 근거가 충분히 클 때만 두 근거를 함께 읽고 서로 다른 과제를 준다',()=>{
  const first={key:'정재',value:6};
  const support={key:'문창',value:4};
  assert.equal(jointRoute({first,support}),'joint');
  assert.equal(jointRoute({first,support,counter:{key:'정관',value:-4}}),'mixed');
  assert.equal(jointRoute({first,support,counter:{key:'정관',value:-3}}),null);
  assert.equal(jointRoute({first,support:{key:'정재',value:5}}),null);
  assert.equal(jointRoute({first:{...first,value:-6},support:{...support,value:-5}}),null);
  const tasks=editionIds.flatMap(id=>[...experiments[id].mixed,...experiments[id].joint]);
  assert.equal(new Set(tasks).size,editionIds.length*8);
});

test('같은 사주 점수와도 괘의 주제가 같아야 함께 읽고, 두 방향이 다르면 다른 조언을 쓴다',()=>{
  const used=new Set(), cats=row(63,70,44);
  const direct=sharedTopic(cats,['재물'],'good',used);
  assert.match(direct,/거래/);
  assert.equal(sharedTopic(cats,['재물'],'good',used),'');
  assert.match(sharedTopic(cats,['손실'],'low',used),/먼저 쓸 돈/);
  assert.equal(sharedTopic(cats,['일반'],'low',used),'');
});

test('분야 차이가 분명한 두 시점의 과제는 십신에 따라 달라지고 같은 책에서 반복하지 않는다',()=>{
  const seen=new Set(), cats=row(78,68,59);
  const rows=[{d:3,cats:{career:78,money:68},score:80},{d:5,cats:{career:54,money:57},score:60}];
  const read=tg=>periodScene(rows,cats,tg,'일',seen);
  assert.match(read('식신'),/3일.*5일.*직장운.*78점.*54점.*솜씨/);
  assert.equal(read('상관'),'');
  assert.match(read('편재'),/보수/);
  rows[1].cats.money=44;
  assert.equal(read('정인'),'');
  rows[1].cats.money=96;
  assert.equal(read('정인'),'');
});

test('직장운 구입 본문에서 가장 큰 두 성향의 순서가 다르면 실제 일하는 방식도 구별한다',()=>{
  const seen=new Set();
  for (let y=1980;y<=1996;y++) {
    const person={y,m:6,d:7,gender:'F',calendar:'solar',time:'14:30'};
    const c=buildChart(person), next=secondaryBasis(c);
    if (!next) continue;
    const first=c.groupW.indexOf(Math.max(...c.groupW));
    const sentence=workPair[first][next.index];
    assert.ok(sentence);
    const {html}=careerBook(c,person,{y:2026,m:12,d:28});
    assert.ok(html.includes(sentence));
    assert.notEqual(sentence,workPair[next.index][first]);
    seen.add(sentence);
  }
  assert.ok(seen.size>=3);
});

test('단독 최고점과 두 달 이상 강세를 구별하고 연말에서 1월로 건너뛰지 않는다',()=>{
  const at=score=>[{key:'social',name:'대인운',score},{key:'money',name:'금전운',score:65}];
  const forecast=scores=>yearDecision(scores.map(at),'social','');
  assert.match(forecast([55,62,67]).text,/2~3월에는 62점/);
  assert.match(forecast([55,62,67]).action,/다음 약속/);
  assert.doesNotMatch(forecast([62,44,67]).text,/이어집니다/);
  assert.doesNotMatch(forecast([53,59,64]).text,/이어집니다/);
});

test('대운 안에서 실제 이동과 평가 기회의 순서를 보고, 기간 밖의 호재는 끌어오지 않는다',()=>{
  const cycle={startYear:2020};
  const move={y:2027,move:66,rise:56}, rise={y:2028,move:49,rise:67};
  const wide={y:2030,move:72,rise:75};
  const first=cycleOpportunity([move,rise,wide],cycle,'정관');
  assert.match(first,/2027년에서 2028년.*첫 평가일/);
  assert.match(cycleOpportunity([{...rise,y:2026},move],cycle,'정관'),/경력증명/);
  assert.match(cycleOpportunity([wide],{startYear:2030},'식신'),/결과물/);
  assert.doesNotMatch(first,/2030/);
});

test('같은 책 대운의 같은 분야 고저점은 십신만 달라져도 재사용하지 않는다',()=>{
  const seen=new Set(), cats=row(78,68,59);
  const rows=[{y:2030,cats:{career:78,money:68},score:80},{y:2031,cats:{career:54,money:57},score:60}];
  assert.ok(periodScene(rows,cats,'식신','년',seen));
  assert.equal(periodScene(rows,cats,'편재','년',seen),'');
});

test('이웃한 대운의 두 점수가 같은 분류여도 같은 과제를 연달아 쓰지 않는다',()=>{
  const seen=new Set();
  const years=[2028,2030].map(y=>({y,move:64,rise:69}));
  assert.match(cycleOpportunity(years,{startYear:2020},'식신',seen),/결과물/);
  assert.match(cycleOpportunity(years,{startYear:2030},'상관',seen),/관행/);
});

test('직장운에서 인정받기 근거는 이직 비용이 아니라 현 직장의 평가로 해석한다',()=>{
  const person={calendar:'solar',y:1993,m:6,d:7,gender:'F',time:null};
  const {html}=careerBook(buildChart(person),person,{y:2026,m:12,d:28});
  const body=html.split('id="stay"')[1].split('</section>')[0];
  const cues=Object.values(appraisalFindings).flat().map(x=>x.slice(0,-4));
  assert.ok(cues.some(text=>body.includes(text)));
});
