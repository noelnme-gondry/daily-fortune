import test from 'node:test';
import assert from 'node:assert/strict';
import { CATS, TG, buildChart, day, week, month, year, addDays, ttiDay, ttiMonths, ttiYear, yearMonths } from '../src/engine/index.js';
import { annualPlan } from '../src/client/annual-plan.js';
import { sampleCharts } from '../scripts/gen-calibration.mjs';
import { cases, monthCases, passages } from '../src/content/reading-editions.js';
import { publishedReading } from '../src/domain/published-reading.js';
import { myodDailyReadings } from '../src/domain/myod-daily.js';
import { myodZodiacDetail } from '../src/domain/myod-zodiac.js';
import { createFortuneReport } from '../src/server/fortune-report.js';

const bad = /undefined|NaN|\[object Object\]|골라\s*(?:봐|보세요)|정리 노트를 만드세요|메뉴를|끼니|함께 먹을|주근거|반대 근거|보조 근거|가상 인물|(?:해 봐|해봐|해 줘|찾아봐|두자|이야)\./;
const representative = ['비견','식신','정재','정관','정인','역마','운성'];
const variants = representative.flatMap(id => [-1,1].map(value=>({id,value})));
const profiles = [
  {y:1990,m:3,d:13,gender:'M',time:'14:30'},
  {y:1988,m:5,d:23,gender:'F',time:'09:20'},
  {y:2001,m:1,d:29,gender:'F',noTime:true},
];
const date = {y:2026,m:12,d:21};

test('일곱 분야 · 네 등급 · 근거 없음부터 세 근거까지 모든 주제와 방향 순열', () => {
  const lists = [[]];
  let last = lists.slice();
  for (let n = 1; n <= 3; n++) {
    last = last.flatMap(row => variants.map(v=>[...row,v]));
    lists.push(...last);
  }
  assert.equal(lists.length, 1+14+14**2+14**3);
  for (const key of CATS) {
    assert.equal(Object.values(passages[key]).flat().length,14);
    for (const score of [44,45,60,75]) for (const evidence of lists) {
      const row = {key,score,evidence};
      const result = publishedReading(row);
      assert.deepEqual(publishedReading(row),result);
      assert.ok(result.headline && result.reason.length > 15);
      if (evidence.length) assert.ok(result.action && result.why);
      assert.doesNotMatch(Object.values(result).join(' '),bad);
    }
  }
});

test('시점과 작용 방향 보존, 누락된 값은 정상 점수로 표시하지 않음', () => {
  const ids = [...TG,'운성','오행','간합','간충','귀인','양인','역마','문창','홍란','화개','도화',
    ...['년지','월지','일지','시지'].flatMap(p=>['합','삼합','충','형','파','해','원진'].map(r=>p+r))];
  for (const id of ids) for (const source of ['day','month','year','previousDay']) for (const key of CATS) {
    for (const value of [-1,1]) {
      const copy = publishedReading({key,score:53,evidence:[{id,source,value}]});
      assert.ok(copy.why.includes(id) && copy.why.includes(value>0?'도움':'부담'));
    }
  }
  assert.throws(()=>publishedReading({key:'love',score:null,evidence:[]}));
  assert.throws(()=>publishedReading({key:'love',score:42,evidence:[{id:'불명',value:1}]}));
  assert.equal(Object.keys(cases).length,15);
  for (const copy of Object.values(cases)) assert.doesNotMatch(copy.join(' '),bad);
});

test('모바일 반려 사례와 신규 입력 · 같은 점수라도 근거에 맞는 문단이 이어짐', () => {
  for (const input of profiles) {
    const chart = buildChart({...input, calendar:'solar',timeMode:'exact'});
    for (let j = 0; j < 60; j++) {
      const report = day(chart,addDays(date,j));
      myodDailyReadings(chart,report).forEach(({evidence},i)=>{
        const cat = report.cats[i], row = {...cat,evidence};
        const copy = publishedReading(row);
        assert.doesNotMatch(Object.values(copy).join(' '),bad);
        if (input === profiles[0] && !j && cat.key === 'love') {
          assert.equal(row.score,60);
          assert.equal(copy.headline,'마음을 전하기 좋은 날입니다.');
          assert.match(copy.why,/식신.*겁재/);
        }
      });
    }
    const months = yearMonths(chart,2027,{areaReadings:true});
    for (const month of months) for (const cat of month.cats) assert.doesNotMatch(cat.text,bad);
    const {reports} = createFortuneReport({productId:'bundle',people:[{...input, name:'검수',calendar:'solar',timeMode:'exact'}],privacyConsent:true,targetYear:2027,tojeongYear:2027},date);
    assert.doesNotMatch(reports.book.replace(/<[^>]*>/g,' '), bad);
  }
});

test('육십갑자 × 12띠의 총운과 일곱 분야 및 연간·출생연도별 월별 출력', () => {
  for (let t=0;t<12;t++) {
    for (let i=0;i<60;i++) {
      const d=addDays(date,i), r=ttiDay(t,d);
      for(const period of ['today','tomorrow']) {
        const copy=myodZodiacDetail(r,d,period);
        assert.doesNotMatch(JSON.stringify(copy),bad);
        assert.equal(Object.keys(copy.areas).length,7);
      }
    }
    for (const y of [2026,2027]) {
      const annual=ttiYear(t,y);
      assert.doesNotMatch(JSON.stringify(annual),bad);
      for(const birth of [null,...annual.cohorts.map(c=>c.birthYear)]) {
        const months=ttiMonths(t,y,birth);
        assert.equal(months.length,12);
        for(const m of months) assert.doesNotMatch(m.text,bad);
      }
    }
  }
});

test('개인 월간·주간 및 연간 계획의 일곱 분야에서 생활 과제와 메뉴 제안을 빼고 실제 점수만 표시한다', () => {
  for (const input of profiles) {
    const chart = buildChart({...input,calendar:'solar',timeMode:'exact'});
    const annual = year(chart,2027);
    const plan = annualPlan(annual,yearMonths(chart,2027));
    assert.doesNotMatch(plan,bad);
    for (let m=1;m<=12;m++) {
      const original = month(chart,2027,m);
      const result = month(chart,2027,m,{published:true});
      assert.deepEqual(result.days,original.days);
      assert.equal(result.overall.score,original.overall.score);
      assert.equal(result.overall.headline,original.overall.headline);
      assert.doesNotMatch(result.overall.outlook,bad);
      assert.deepEqual(result.cats.map(c=>c.score),original.cats.map(c=>c.score));
      const weekly = week(chart,{y:2027,m,d:10},{published:true});
      for (const cat of [...weekly.cats,...result.cats]) assert.doesNotMatch(cat.text,bad);
      for (const cat of result.cats) assert.match(cat.dates,/일에 \d+점|날짜별 점수/);
    }
  }
});

// 정확한 점수로 원고를 찾던 때에는 점수 기준이 바뀌자 21편 중 17편이 아무에게도 나오지 않았다.
test('직접 쓴 월간 원고 21편은 모두 실제 사주에 나오고 한 사람의 열두 달에서 되풀이되지 않는다', () => {
  assert.equal(Object.keys(monthCases).length,21);
  const shown = new Set();
  for (const chart of sampleCharts(200,7)) {
    const texts = yearMonths(chart,2027,{areaReadings:true}).flatMap(m=>m.cats.map(c=>c.text));
    for (const [key,edition] of Object.entries(monthCases)) {
      const n = texts.filter(text=>edition.every(sentence=>text.includes(sentence))).length;
      assert.ok(n<=1,key);
      if (n) shown.add(key);
    }
  }
  assert.deepEqual(Object.keys(monthCases).filter(key=>!shown.has(key)),[]);
});
