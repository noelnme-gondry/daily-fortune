import test from 'node:test';
import assert from 'node:assert/strict';
import { recoveryPlan } from '../src/domain/annual-guidance.js';
import { annualDips } from '../src/engine/fortune.js';
import { buildChart } from '../src/engine/chart.js';
import { lifeCycles, yearBook } from '../src/engine/book.js';
import { longReading, lifeJudgment } from '../src/domain/life-judgment.js';
import { orderPractice, priorities } from '../src/domain/judgment.js';
import { natalPractice } from '../src/domain/natal-context.js';
import { peakAssignment } from '../src/domain/published-reading.js';
import { dayDecision } from '../src/domain/book-decisions.js';
import { yearDecision, periodPair } from '../src/domain/field-balance.js';
import { turningCase, careerSchedule } from '../src/server/edition-guidance.js';
import { otherEditions } from '../src/content/editions.js';
import { careerBook } from '../src/server/career-book.js';
import { editionBook } from '../src/server/edition-book.js';
import { alternatives } from '../src/content/edition-alternates.js';

const today={y:2026,m:12,d:28};
const sample={calendar:'solar',timeMode:'exact',time:'01:10',gender:'F',y:1966,m:10,d:28};
const other={...sample,gender:'M',y:1993,m:12,d:20};

test('저점 직후 회복이 확인될 때에만 두 달로 과제를 나누고 연도 밖은 추측하지 않는다',()=>{
  const act=(scores,month=1,natal=[4,0,0,0,0])=>recoveryPlan('career',{main:['비견',-2],score:41,month},natal,scores);
  const short=act([41,60]), long=act([41,59]);
  assert.equal(short.rebounds,true);
  assert.notEqual(short.action,long.action);
  assert.equal(act([88,41],2).rebounds,false);
  assert.equal(act([41,60],1,[0,5,0,0,0]),null);
});

test('연간이 무난한데 유독 낮은 달만 보호 대상으로 삼고 동점과 작은 차이는 제외한다',()=>{
  assert.deepEqual(annualDips([75,40,70]),[1]);
  assert.deepEqual(annualDips([40,75,75,40,75]),[0,3],'공동 최저 달을 모두 알린다');
  assert.deepEqual(annualDips([70,50,54]),[]);
  assert.deepEqual(annualDips([56,46,50]),[]);
});

test('같은 성향이어도 관계의 충, 재성의 쏠림, 힘의 강약은 각각 해당 생활 판단을 바꾼다',()=>{
  const p={share:[.12,.18,.35,.15,.2],spouse:{rels:[]},wealth:['strong']};
  const a=natalPractice(p,true);
  const b=natalPractice({...p,spouse:{rels:[{rel:'충'}]}},true);
  assert.notEqual(a.love,b.love);
  assert.equal(a.wealth,b.wealth);
  assert.notEqual(a.wealth,natalPractice({...p,wealth:['strong','jaeda']},true).wealth);
  assert.notEqual(a.work,natalPractice(p,false).work);
  assert.notEqual(a.rhythm,natalPractice(p,false).rhythm);
  assert.equal(natalPractice({...p,share:[.25,.25,.25,.15,.1]},false),null);
});

test('같은 식신의 도움이어도 대운과 남은 세운이 다르면 과제와 실제 분야가 달라진다',()=>{
  function read(person,from) {
    const chart=buildChart(person);
    const cycle=lifeCycles(chart,today).find(d=>from>=d.startYear && from<=d.endYear);
    return longReading(chart,cycle,'식신',true,from,from+4,today.y,new Set()).text;
  }
  const a=read(sample,2023), b=read(other,2053);
  assert.match(a,/학업·문서운 대운 69점.*2027년 69점.*정인 도움.*문제/);
  assert.doesNotMatch(a,/2023년|수입/);
  assert.match(b,/금전운 대운 88점.*2057년 93점.*편재.*비용/);
  assert.equal(read({...sample,name:'검수'},2023),a);
});

test('연도별 점수·십신·원국이 같을 때도 대운 점수가 엇갈리면 선택이 달라진다',()=>{
  const field=(key,score)=>({key,name:key,score});
  const row=(a,b)=>[field('study',a),field('money',b)];
  const years=[{y:2027,cats:row(65,65)},{y:2028,cats:row(70,70)}];
  const choose=base=>lifeJudgment(years,'식신',true,[2,1,1,1,1],new Set(),base);
  assert.equal(choose(row(84,50)).key,'study');
  assert.equal(choose(row(50,84)).key,'money');
  assert.notEqual(choose(row(84,50)).action,choose(row(50,84)).action);
});

test('유년기 경험과 지난 시절 회고는 강한 근거가 겹쳐도 같은 과제를 되풀이하지 않는다',()=>{
  const cats=['study','money'].map((key,i)=>({key,name:key,score:85-i*20}));
  for(const stage of ['young','past']) {
    const choose=used=>lifeJudgment([{y:2001,cats}],'식신',true,[2,1,1,1,1],used,cats,stage);
    const a=choose(new Set()), b=choose(new Set([a.topic]));
    assert.notEqual(a.key,b.key);
    assert.notEqual(a.topic,b.topic);
  }
});

test('직장운 강세가 두 달이어도 그중 한 달만 받쳐 주는 분야를 구별한다',()=>{
  const row=(career,money)=>[{key:'career',score:career,name:'직장운'},{key:'money',score:money,name:'금전운'}];
  const read=n=>yearDecision([row(45,53),row(75,70),row(72,n)],'career','');
  assert.match(read(48).action,/보수/);
  assert.notEqual(read(48).action,read(70).action);
  assert.deepEqual(read(48).span,[2,3]);
});

test('동일한 일별 목적에서 역작용과 다른 업무의 재등장을 고려한다',()=>{
  const context={main:['정재',1],natal:[1,1,4,2,1],score:66};
  const bank=['지출 한도를 정해 두세요.','새 거래의 가격을 제안하세요.'].map(action=>({action}));
  assert.equal(orderPractice(context,bank,[])[0],bank[1]);
  assert.equal(orderPractice({...context,counter:['편관',-1]},bank,[])[0],bank[0]);
  assert.equal(orderPractice(context,bank,[bank[1].action])[0],bank[0]);
  assert.equal(priorities({...context,counter:null}).weights.length,5);
});

test('최고점일의 부담이 뒤에 해소될 때만 대안 날짜가 있다',()=>{
  const at=(score,n)=>[{key:'career',score},{key:'money',score:n}];
  const read=(v,m)=>periodPair('career',[80,v],[at(80,40),at(v,m)]);
  assert.equal(read(76,60).later,1);
  assert.equal(read(74,60).later,null);
  assert.equal(read(76,59).later,null);
  assert.equal(read(80,62),null);
});

test('운세책의 한 달 과제와 두 달 과제는 기간·성향에 따라 구분하고 연말을 넘지 않는다',()=>{
  for(const id of ['career',...otherEditions]) {
    const read=(scores,natal)=>peakAssignment(id,1,{natal,scores,tg:'식신'});
    const a=read([80,74,80],[3,0,1,1,1]), b=read([80,75,73],[3,0,1,1,1]);
    assert.equal(a.end,1);
    assert.equal(b.end,2);
    assert.notEqual(a.task,b.task);
    assert.notEqual(b.task,read([80,75,73],[1,0,3,1,1]).task);
    assert.equal(read([59,52],[3,0,1,1,1]),null);
    assert.equal(read([75,69],[3,0,3,1,1]),null);
    for(const list of Object.values(alternatives[id])) assert.equal(new Set(list).size,4);
  }
});

test('상황별 유료판은 약한 축의 회복과 강한 축의 하락을 구분한다',()=>{
  for(const id of otherEditions) for(const index of [0,1,2]) {
    const pick=(a,b)=>turningCase(id,{scores:[60,72]},{scores:[a,b],label:'3월'},index);
    assert.equal(pick(64,72),null);
    assert.equal(pick(67,67),null);
    assert.equal(pick(60,80),null);
    const up=pick(67,72), down=pick(60,64);
    assert.match(up.label,/60점 → 67점/);
    assert.match(down.label,/72점 → 64점/);
    assert.equal(up.row.length,3);
    assert.ok(up.row.every((text,i)=>text!==down.row[i]));
  }
});

test('운세책의 후속 과제는 같은 달에 두 분야가 함께 높은 두 날짜가 있는 경우만 허용한다',()=>{
  let count=0;
  for (const person of [sample,other]) {
    const chart=buildChart(person);
    const book=yearBook(chart,2027);
    for (const month of book.months) for (const field of month.cats) {
      const choice=dayDecision(book,field,new Set(),month,false,chart);
      if (!choice?.evidence.next) continue;
      const {day,peer,next}=choice.evidence;
      assert.equal(day.m,next.m);
      assert.ok(next.d-day.d>=3 && next.d-day.d<=10);
      for (const row of [day,next]) assert.ok(row.cats[field.key]>=60 && row.cats[peer.key]>=60);
      assert.ok(choice.text.includes(next.d+'일에도'));
      count++;
    }
  }
  assert.ok(count>0);
});

test('직장운은 후보가 좁게 모이는지와 첫 후보만 앞서는지를 실제 세 점수에서 판단한다',()=>{
  const read=(scores,natal=[4,1,0,1,2])=>careerSchedule({groupW:natal},scores.map(score=>({score})),1);
  assert.equal(read([58,58,58]),null);
  assert.equal(read([77,74,70]),null);
  assert.equal(read([77,66,65],[3,3,1,1,1]),null);
  assert.notEqual(read([77,75,74]).action,read([77,69,68]).action);
  assert.notEqual(read([77,75,74]).action,read([77,75,74],[1,4,1,2,1]).action);
});

test('강화판 7종의 마지막 본문까지 이름을 바꿔도 판단이 유지되고 사주가 바뀌면 행동이 달라진다',()=>{
  for(const id of ['career',...otherEditions]) {
    const tasks=person=>{
      const chart=buildChart(person);
      const {html}=id==='career'?careerBook(chart,person,today):editionBook(id,chart,person,today);
      const panel=html.split('id="days"')[1].split('</section>')[0];
      return [...panel.matchAll(/<p>([^<>]+)<\/p>/g)].map(x=>x[1]);
    };
    const a=tasks(sample),b=tasks(other);
    assert.ok(a.length>=4 && b.length>=4);
    assert.ok(a.filter(t=>!b.includes(t)).length>=2,id);
    assert.deepEqual(a,tasks({...sample,name:'매화'}));
  }
});
