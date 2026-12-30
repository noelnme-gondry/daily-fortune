import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart, CATS, year } from '../src/engine/index.js';
import { yearBook } from '../src/engine/book.js';
import { editYear } from '../src/domain/book-edit.js';
import { bookPreview } from '../src/domain/book-preview.js';
import { dayReadingFactors } from '../src/engine/fortune.js';
import { dayDecision, datedScene, dividedFields } from '../src/domain/book-decisions.js';
import { selectReading, selectPractice, takeDecision } from '../src/domain/reading-plan.js';
import { combinedQuestion } from '../src/domain/edition-balance.js';
import { chartQuestion, habitChoice, monthTransition } from '../src/server/edition-guidance.js';
import { editionIds } from '../src/content/editions.js';
import { wealthReading, partnershipReading } from '../src/domain/natal-context.js';

const person = {calendar:'solar',gender:'F',y:1993,m:6,d:7,time:null};
const chart = buildChart(person);

test('일별과 기간별은 적합도가 우선이고 같은 조건에서만 최근의 일과 장면을 피한다',()=>{
  const a={fit:3,age:14,seen:false}, b={fit:3,age:15,seen:true}, c={fit:2,age:31,seen:false};
  assert.equal(selectReading([a,b,c],{recent:14}),b);
  assert.equal(selectReading([a,b,c],{recent:13}),a);
  assert.equal(selectReading([{fit:0}]),undefined);
  assert.equal(selectPractice([a,b,c],x=>x.age).selected,c);
  const used=new Set();
  const item={fit:1,action:'요금과 회비를 구분',intent:'회비',evidence:'공동 지출'};
  assert.equal(takeDecision([item],used),item);
  assert.equal(takeDecision([{...item,action:'공동 비용에서 교통비를 분리'}],used),null);
  assert.equal(takeDecision([{...item,intent:'경비',evidence:null}],new Set()),null);
});

test('월별 최고점과 점수는 무료 결과와 같고 3부 판단 근거는 실제 해당 날짜와 일치한다',()=>{
  for (const person2 of [person,{...person,y:1972,m:2,d:29,time:'23:48'}, {...person,y:1986,time:'05:30'}]) {
    const c=buildChart(person2), yb=yearBook(c,2028);
    const free=year(c,yb.y);
    const edited=editYear(yb);
    assert.equal(yb.days.length,366);
    const used=new Set();
    for (const [i,field] of edited.areas.entries()) {
      const decision=dayDecision(yb,field,used);
      assert.ok(decision);
      const {day,peer,score,other}=decision.evidence;
      const peak=bookPreview(yb.months,field.key);
      assert.equal(day.m,peak.m);
      assert.equal(day.cats[field.key],score);
      assert.equal(day.cats[peer.key],other);
      assert.equal(field.text,decision.text);
      assert.equal(field.score,free.cats[i].score);
      assert.ok(!field.text.includes(free.cats[i].text));
      const m=edited.months[peak.m-1];
      assert.ok([m.top,m.low,...m.extras].some(x=>x.key===field.key&&x.text===peak.text));
    }
  }
});

test('점수 차이가 불분명하면 다른 분야와 묶지 않고 읽은 장의 과제를 뒤에서 재사용하지 않는다',()=>{
  const field={key:'career',score:68},peer={key:'money',score:40},used=new Set();
  assert.equal(dividedFields(field,[peer,{key:'social',score:40}],used),null);
  assert.equal(dividedFields(field,[{...peer,score:50}],used),null);
  assert.ok(dividedFields(field,[peer],used));
  assert.equal(dividedFields(field,[peer],used),null);
});

test('강화판 7종은 강한 두 성향이 바뀌면 근거와 판단할 일까지 바뀌며 동점은 임의로 가르지 않는다',()=>{
  assert.equal(editionIds.length,7);
  assert.deepEqual([...editionIds].sort(),[...CATS].sort());
  for(const id of editionIds) {
    const items=new Set();
    for(let i=0;i<5;i++) for(let j=0;j<5;j++) if (i!==j) {
      const groupW=[1,1,1,1,1];
      groupW[i]=5; groupW[j]=3;
      const row=chartQuestion(id,{...chart,groupW});
      assert.ok(row.action && !/[“”]|[?]|undefined/.test(row.action));
      items.add(row.action);
    }
    assert.equal(items.size,20,id);
    assert.doesNotMatch(chartQuestion(id,{...chart,groupW:[3,3,1,1,1]}).label,/다음은/);
  }
});

test('두 질문의 주된 기여가 엇갈리면 상황과 실행을 같이 교체하고 모순되거나 같은 주제면 유보한다',()=>{
  const factor=(key,value)=>({key,value,ev:{p:chart.pillars.month},source:0});
  for(const id of editionIds) {
    const items=new Set(),reasons=new Set(),used=new Set();
    for (const a of [-3,3]) for(const b of [-3,3]) {
      const axes=[[factor('편재',a)],[factor('정인',b)]];
      const row=combinedQuestion(id,chart,axes,used);
      assert.ok(row?.reason&&row.action,id);
      items.add(row.action);reasons.add(row.reason);
      assert.equal(combinedQuestion(id,chart,axes,used),null);
    }
    assert.equal(items.size,4);assert.equal(reasons.size,4);
    assert.equal(combinedQuestion(id,chart,[[factor('정인',3)],[factor('편인',3)]],new Set()),null);
    assert.equal(combinedQuestion(id,chart,[[factor('편재',3),factor('정관',-2)],[factor('정인',3)]],new Set()),null);
  }
});

test('재성 외에 남는 성향과 실제 배우자 자리의 관계를 구분한다',()=>{
  const wealth=share=>wealthReading({share,wealth:['weak']});
  assert.notDeepEqual(wealth([4,1,1,2,1]),wealth([1,1,1,2,4]));
  assert.match(wealth([4,1,1,2,4])[0],/공동/);
  const match=pos=>partnershipReading([{rel:'합',pos}]);
  assert.notDeepEqual(match('year'),match('hour'));
  assert.deepEqual(partnershipReading([]),[]);
});

test('연간 본문은 실제 약한 날과 일진을 짝짓고 같은 날의 과제를 다시 싣지 않는다',()=>{
  const book=yearBook(chart,2027);
  const used=new Set();
  const edited=editYear(book,new Set(),chart);
  let n=0;
  for(const field of book.cats) {
    const text=datedScene(book,field,chart,used,null,true);
    if(!text) continue;
    const [,m,d,score]=text.match(/^(\d+)월 (\d+)일\((\d+)점\)/).map(Number);
    const row=book.days.find(day=>day.m===m&&day.d===d);
    const factors=dayReadingFactors(chart,{y:2027,m,d}).find(r=>r.key===field.key);
    assert.equal(score,row.cats[field.key]);
    assert.ok(score<50&&factors.main[1]<0);
    assert.ok(text.includes(factors.main[0]));
    const action=text.split('. ').at(-1);
    assert.ok(used.has(action));
    const shown=[...edited.areas,...edited.months.flatMap(m=>[m.top,m.low,...m.extras])];
    assert.equal(shown.map(f=>f.text).join(' ').split(action).length,2);
    assert.notEqual(datedScene(book,field,chart,used,null,true),text);
    n++;
  }
  assert.ok(n>0);
});

test('일진이 같아도 원국의 주된 성향과 제약에 따라 실천할 일이 달라진다',()=>{
  const first={key:'식신',value:2};
  const chart={groupW:[2,4,0,1,1]};
  assert.equal(habitChoice(chart,{first}).route,'repeatable');
  assert.equal(habitChoice(chart,{first,counter:{key:'정재',value:-1}}).route,'simplify');
  assert.equal(habitChoice(chart,{first,support:{key:'정재',value:1}}).route,'combine');
  assert.equal(habitChoice({groupW:[3,3,1,1,1]},{first}),null);
  assert.equal(habitChoice({groupW:[4,2,1,1,0]},{first}),null);
});

test('강화판 두 달 비교에서는 해당 월 일진이 가리키는 분야와 실제 점수를 쓴다',async()=>{
  const {monthScene}=await import('../src/domain/decision-scene.js');
  const {editionBook}=await import('../src/server/edition-book.js');
  assert.equal(monthScene('money',[{score:70},{score:79}],new Set()),null);
  const today={y:2026,m:12,d:28};
  let count=0;
  for(const id of editionIds.filter(x=>x!=='career')) {
    const {html}=editionBook(id,chart,person,today);
    const excerpt=html.split('id="windows"').at(-1).split('id="cases"')[0].match(/<p class="ed-example">(.*?)<\/p>/)?.[1];
    if(!excerpt?.includes(' 일진 ')) continue;
    const [,y,m,d,score]=excerpt.match(/(\d+)년 (\d+)월 (\d+)일 · [^ ]+ 일진 (\d+)점/).map(Number);
    assert.equal(y,2027);
    assert.ok(m>=1&&m<=3);
    const row=dayReadingFactors(chart,{y,m,d}).find(r=>r.key===id);
    assert.equal(score,row.score);
    assert.ok(excerpt.includes(row.main[0]+(row.main[1]>0?' 도움':' 부담')));
    count++;
  }
  assert.ok(count>0);
});

test('상황별 사례는 한 축의 소폭 변동으로 결론을 바꾸지 않는다',()=>{
  const current={scores:[60,60]};
  for (const id of ['money','love','move']) {
    const shift=(...scores)=>monthTransition(id,current,{scores,label:'3월'},0);
    assert.equal(shift(70,64),null);
    const options=[shift(65,65),shift(65,55),shift(55,65),shift(55,55)];
    assert.equal(new Set(options.map(x=>x.row[2])).size,4);
    assert.match(options[1].label,/3월.*5점 상승.*5점 하락/);
  }
});

test('같은 신호로 최고점 날의 조건이 갈릴 때만 약한 분야와 묶어서 안내한다',async()=>{
  const {monthScene}=await import('../src/domain/decision-scene.js');
  const risk={key:'study',score:42,main:['정재',-1]};
  const focus={score:82,main:['정재',2],d:2};
  const check=(...peers)=>monthScene('money',[{score:43,d:1},{...focus,peers}],new Set());
  assert.equal(check(risk)?.peer,risk);
  assert.equal(check({...risk,score:50})?.peer,undefined);
  assert.equal(check({...risk,main:['정인',-1]})?.peer,undefined);
  assert.equal(check(risk,{...risk,key:'love'})?.peer,undefined);
});

test('일곱 분야에 공통인 오행 부담만으로 연인 간 일정 문제를 단정하지 않는다',async()=>{
  const {editionPlan}=await import('../src/domain/editions.js');
  const {editionPassages}=await import('../src/server/edition-book.js');
  const {relationshipLimits}=await import('../src/content/edition-transition.js');
  let checks=0;
  for(const y of [1970,1978,1983,1990,1993,2001,2002,2003]) {
    const c=buildChart({...person,y});
    const plan=editionPlan('love',c,{y:2026,m:12,d:28});
    for(const [i,row]of editionPassages('love',c,plan).cases.entries()){
      if(!/오행 부담/.test(row.label)) continue;
      assert.notEqual(row.situation,relationshipLimits.timing[i][0]);
      checks++;
    }
  }
  assert.ok(checks>0);
});

test('강화판은 동반 강점과 부담을 구분하고 운세책의 첫 장면은 반복하지 않는다',async()=>{
  const {monthScene,decisionScene}=await import('../src/domain/decision-scene.js');
  const peer={key:'study',score:68,main:['정재',2]};
  const peak={score:82,main:['정재',2],d:2};
  const check=(...peers)=>monthScene('money',[{score:52,d:1},{...peak,peers}],new Set());
  assert.equal(check(peer)?.peer,peer);
  assert.equal(check(peer,{...peer,key:'love'})?.peer,undefined);
  assert.equal(check({...peer,score:59})?.peer,undefined);
  assert.equal(check({...peer,main:['정인',2]})?.peer,undefined);
  assert.notEqual(check(peer,{key:'love',score:39,main:['정재',-1]})?.peer,peer);
  const book=decisionScene('money',peak,new Set());
  const paid=check();
  assert.ok(book && paid);
  assert.notEqual(book.action,paid.action);
  assert.notEqual(book.scene,paid.scene);
});

test('운세책과 일곱 강화판의 최종 원고에서 반려된 말투를 대조한다', async()=>{
  const {createFortuneReport}=await import('../src/server/fortune-report.js');
  const date={y:2026,m:12,d:28};
  for (const profile of [person,{...person,y:1990,m:3,d:13,gender:'M',time:'14:30'}]) {
    for (const productId of ['bundle',...editionIds]) {
      const {reports}=createFortuneReport({productId,people:[{...profile,name:'검수',timeMode:'exact',noTime:!profile.time}],privacyConsent:true,targetYear:2027,tojeongYear:2027},date);
      const body=Object.values(reports).join(' ').replace(/<[^>]*>/g,' ');
      assert.ok(body.length>1000,productId);
      assert.equal(body.match(/골라\s*(?:봐|보세요)|끼니|메뉴를|함께 먹을|주근거|반대 근거|보조 근거/)?.[0],undefined,productId);
    }
  }
});
