import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart,week,month,yearMonths,year } from '../src/engine/index.js';
import { createFortuneReport } from '../src/server/fortune-report.js';
import { editionIds } from '../src/content/editions.js';
import { monthView,weekView } from '../src/client/views.js';
import { annualGuidance } from '../src/domain/annual-guidance.js';
import { partnerReading } from '../src/content/partner-reading.js';
import { sourceConditions } from '../src/content/tojeong-conditions.js';
import { workReading } from '../src/domain/natal-context.js';

const date = {y:2026,m:12,d:28};
const profile = {calendar:'solar',y:1993,m:6,d:7,gender:'F',timeMode:'exact',noTime:true};
const other = {...profile,y:1988,gender:'M',time:'08:30',noTime:false};
const chart = buildChart(profile);

test('발행 원고의 결정 기록은 실제 HTML에 노출된 문장과 일치하며 날짜별 수치가 보존된다',()=>{
  for (const weekly of [true,false]) {
    const log=[];
    const calc = opts=>weekly ? week(chart,date,opts) : month(chart,date.y,date.m,opts);
    const r = calc({published:true,trace:row=>log.push(row)});
    const view = weekly ? weekView(r,date) : monthView(r,date);
    const ref = calc({});
    assert.equal(log.length,7);
    assert.deepEqual(r.days,ref.days);
    r.cats.forEach(({text,score,dates},i)=>{
      assert.equal(score,ref.cats[i].score);
      assert.equal(text,log[i].text);
      assert.ok(text.includes(log[i].action));
      assert.ok(view.includes(text.replace(/\s*가장 높은 날은.*$/, '').trim()));
      assert.doesNotMatch(text,/undefined|NaN|[“”]|해 봐\.|해 줘\./);
      if (!weekly) {
        assert.ok(view.includes(dates));
        assert.ok(dates.includes(Math.max(...log[i].scores)+'점'));
        assert.ok(dates.includes(Math.min(...log[i].scores)+'점'));
      }
    });
  }
});

test('연간은 같은 점수라도 주된 근거가 바뀌면 행동이 달라지며 재계산에 방문 이력을 쓰지 않는다',()=>{
  const choose=key=>annualGuidance('career',65,{main:[key,1]});
  assert.ok(choose('정관') && choose('식신'));
  assert.notEqual(choose('정관'),choose('식신'));
  const before=yearMonths(chart,2027,{areaReadings:true});
  year(buildChart(other),2027);
  assert.deepEqual(before,yearMonths(chart,2027,{areaReadings:true}));
  assert.notEqual(workReading([4,3,2,1,0]),workReading([4,2,3,1,0]));
});

test('일곱 권과 궁합의 새 구매용 본문에서 직접 대사와 답변 연습을 내보내지 않는다',()=>{
  for(const productId of [...editionIds,'compatibility']) {
    const people = productId==='compatibility'?[profile,other]:[profile];
    const report=createFortuneReport({productId,people,privacyConsent:true},date);
    const body=(report.html ?? report.reports.book).split('<body').at(-1).replace(/<[^>]*>/g,' ');
    assert.ok(body.length>600);
    assert.doesNotMatch(body,/undefined|NaN|[“”]|각자 한마디씩|답하기 ·|대화 예시|제[가 ]{1}.{0,26}나요\?/);
  }
});

test('궁합 상대 성향과 토정비결의 두 주제가 바뀌면 설명도 바뀐다',()=>{
  const me={key:'정관',gap:1,secondary:'정인'};
  assert.notEqual(partnerReading('love',me,{key:'편재'}),partnerReading('love',me,{key:'식신'}));
  assert.notDeepEqual(sourceConditions('','money','dispute'),sourceConditions('','money','loss'));
  assert.deepEqual(sourceConditions('',null,null),[]);
});

test('강화판 사례는 약한 반대 신호와 같은 기간의 마찰로 원래 원고를 덮지 않는다', async()=>{
  const {pairedEvidence}=await import('../src/server/edition-guidance.js');
  const first={source:0,value:12}, counter={source:1,value:-8}, support={source:0,value:6};
  assert.equal(pairedEvidence({first,counter}),counter);
  assert.equal(pairedEvidence({first,counter:{...counter,source:0}}),null);
  assert.equal(pairedEvidence({first,counter:{...counter,value:-7},support}),null);
  assert.equal(pairedEvidence({first,support}),support);
  assert.equal(pairedEvidence({first,support:{...support,value:5}}),null);
  assert.equal(pairedEvidence({first:{...first,value:-12},support}),null);
});
