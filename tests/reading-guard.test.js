import test from 'node:test';
import assert from 'node:assert/strict';
import { cycleWindow, themeReading } from '../src/domain/book-context.js';
import { myodDailyReadings } from '../src/domain/myod-daily.js';
import { myodZodiacDetail } from '../src/domain/myod-zodiac.js';
import { yearOverview } from '../src/engine/fortune.js';
import { CATS, month, buildChart, year, addDays, ttiDay, day, dayPillar, sexIndex } from '../src/engine/index.js';
import { periodReading, monthRhythm, yearRhythm } from '../src/domain/plain-reading.js';
import { reasonText } from '../src/content/plain-reading.js';

test('일간 12띠는 같은 날과 직전 14일 모두 겹치지 않는다', () => {
  const prior = Array.from({length: 12}, () => []);
  for (let j = -14; j < 60; j++) {
    const date = addDays({y:2026,m:1,d:1},j);
    const signs = prior.map((history, sign) => {
      const {areas} = myodZodiacDetail(ttiDay(sign,date),date,'today');
      for (const [key, text] of Object.entries(areas)) {
        assert.ok(!history.some(last => last[key] === text));
      }
      history.push(areas);
      if (history.length > 14) history.shift();
      return areas;
    });
    for (const k of Object.keys(signs[0])) assert.equal(new Set(signs.map(row => row[k])).size, 12);
  }
});

test('연간 요약과 운세책의 계산 점수가 같고 분기·월간 비교는 동점과 미세한 차이를 과장하지 않는다', () => {
  const c = buildChart({y:1990,m:4,d:1,gender:'M',calendar:'solar',noTime:true});
  for (const y of [1990,2026,2027]) {
    const brief = yearOverview(c,y);
    const r = year(c,y);
    assert.deepEqual(brief.overall, {score:r.overall.score,headline:r.overall.headline});
    assert.deepEqual(brief.cats, r.cats.map(({key,name,score}) => ({key,name,score})));
  }
  const stable = Array.from({length: 31}, (_, j) => [60 + (j % 3)]);
  assert.equal(monthRhythm(stable,0,'study'),'');
  assert.equal(yearRhythm(stable.slice(0,12),0,'study'),'');
  const rising = stable.map((_,j) => [j < 10 ? 50 : 70]);
  assert.match(monthRhythm(rising,0,'career'), /초순보다 중순·하순/);
  assert.match(yearRhythm(rising.slice(0,12),0,'career'), /1분기·2분기·3분기보다 4분기/);
});

test('학업운 중간 점수에서 오행의 근거와 반대되는 집중력 문구가 없다', () => {
  for (let seed=0;seed<64;seed++) {
    const text = periodReading('study',52,{main:['오행',1],seed,unit:'달'});
    assert.doesNotMatch(text.conclusion,/집중이 오래가지 않는/);
    assert.match(text.reason,/집중이 잘 됩니다/);
  }
});

test('이동운에서 같은 오행·편재라도 서로 다른 시기에서 부담이 겹치면 설명에 반영한다', () => {
  let date = {y:1956,m:7,d:1};
  while (sexIndex(dayPillar(date)) !== 30) date = addDays(date, 1);
  const c = buildChart({...date,calendar:'solar',timeMode:'exact',time:'07:10',gender:'F'});
  const read = d => myodDailyReadings(c,day(c,{y:2026,m:6,d}))[CATS.indexOf('move')];
  const [first, later] = [read(11), read(13)];
  assert.deepEqual([first.score, later.score], [55,43]);
  assert.notEqual(first.reason, later.reason);
  assert.match(later.reason, /오행 기운은 부담을 더하는/);
});

test('대운은 어린 시절에 맞는 예시와 구간 안의 연도·동점을 보존한다', () => {
  const years = [100,75,88,88,90].map((score,i)=>({y:2001+i,score}));
  const result = cycleWindow(years,2002,2004,new Map(),'편재');
  assert.match(result,/2003년·2004년/);
  assert.doesNotMatch(result,/2001|2005|부담/);
  const early = themeReading(new Map(),'편재',true,'사업 확장과 투자',result,5);
  assert.match(early,/친구/);
  assert.doesNotMatch(early,/사업|투자/);
});

test('월·연간에서 앞 분야가 같은 이유를 쓰더라도 주 근거와 반대 근거를 모두 보존한다', () => {
  const factors = {main:['귀인',1],counter:['겁재',-1],unit:'달',seed:42};
  for (const k of ['career','study','social']) {
    const x = periodReading(k, 63, factors);
    for (const [i,[id,v]] of [factors.main,factors.counter].entries()) {
      assert.ok(x.reason.includes(reasonText(id,v,k,i>0)), k + x.reason);
    }
  }
  const c = buildChart({y:1950,m:1,d:1,gender:'F',calendar:'solar',time:'01:10',timeMode:'exact'});
  for (const r of [month(c,2026,7),year(c,2027)]) for (const area of r.cats) {
    assert.doesNotMatch(area.text,/오늘|내일|어제/);
    assert.ok(area.text.split(/(?<=[.!?])\s+/).length >= 3);
  }
});
