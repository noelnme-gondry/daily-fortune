import assert from 'node:assert/strict';
import test from 'node:test';
import { CATS, buildChart, day, addDays } from '../src/engine/index.js';
import { dayView } from '../src/client/views.js';
import { myodDailyReadings } from '../src/domain/myod-daily.js';
import { publishedDay } from '../src/domain/published-day.js';

const profile = {y:1993,m:6,d:7,gender:'F',calendar:'solar',timeMode:'exact',noTime:true};
const end = { y:2026, m:12, d:28 };

test('한국어 편지형의 최종 조언을 같은 사람·분야에서 14일 및 30일 비교한다', (t) => {
  const doc = globalThis.document;
  globalThis.document = {documentElement: {dataset:{design:'B'}}};
  t.after(() => { if (doc) globalThis.document = doc; else delete globalThis.document; });
  const chart = buildChart(profile);
  const rows = Array.from({length:30}, (_,i) => {
    const report = day(chart,addDays(end,i-29),'today');
    const html = dayView(report, {scope:'reading',chart});
    const texts = [...html.matchAll(/data-daily-action>([^<]*)<\/p>/g)].map(m=>m[1]);
    assert.equal(texts.length,CATS.length);
    for (const action of texts) {
      assert.doesNotMatch(action, /장바구니|장\s*보기|메뉴를|식사|끼니| (?:봐|둬|줘)\.|undefined|NaN/);
    }
    return texts;
  });
  for (const n of [14,30]) for (const [index,key] of CATS.entries()) {
    const series=rows.slice(-n).map(r=>r[index]);
    assert.ok(new Set(series).size >= n*0.8, key+' / '+n);
  }
});

test('같은 날짜의 시제만 바뀌며 검토한 조언이 실제 본문에 남는다', () => {
  const chart=buildChart(profile);
  for(const when of ['today','tomorrow','dated']){
    const report=day(chart,end,when);
    const [reviewed]=myodDailyReadings(chart,report,when);
    const [shown]=publishedDay(chart,report,when);
    assert.match(reviewed.action,/한 주에 추가로/);
    assert.equal(shown.action,reviewed.practice.action.replace(/봐\.$/,'보세요.'));
    assert.equal(shown.change,report.cats[0].reading.change);
  }
});

test('개인 결과의 근거와 조언은 최종 일간 화면에서 직전 14일 및 30일과 비교한다', () => {
  const before = globalThis.document;
  globalThis.document = {documentElement:{dataset:{design:'B'}}};
  const hits = [0,0], same = [0,0];
  let total = 0;
  try {
    for (const person of [profile, {...profile,y:1986,m:2,d:16,gender:'M'}, {...profile,y:1990,m:5,d:17,time:'14:30',noTime:false}]) {
      const chart = buildChart(person), last = new Map();
      for (let n=0;n<60;n++) {
        const r=day(chart,addDays({y:2026,m:12,d:1},n),'today');
        const html=dayView(r,{chart,scope:'reading',dayType:'today'});
        const rows=[...html.matchAll(/<div class="daily-reading-body is-plain">([\s\S]*?)<\/div>/g)];
        assert.equal(rows.length,CATS.length);
        for (const [i,[,card]] of rows.entries()) {
          const paragraphs=[...card.matchAll(/<p class="(daily-outlook|daily-reason|m-daily-scene|m-daily-advice)"[^>]*>(.*?)<\/p>/gs)];
          const fields=paragraphs.map(m=>m[2]);
          assert.equal(fields.length,4);
          assert.doesNotMatch(fields.join(' '),/[“”]|undefined|NaN|밥을 먹|대화 예시/);
          if (n>=30) total++;
          // 독자가 펼쳐 보는 순서가 바뀌어도 근거와 행동만 비교한다.
          for (const [slot,kind] of ['daily-reason','m-daily-advice'].entries()) {
            const value=paragraphs.find(m=>m[1]===kind)?.[2];
            assert.ok(value,kind);
            const key=[i,slot,value.replace(/\d+/g,'#')].join('/');
            if (n>=30) {
              if (n-last.get(key)<=14) hits[slot]++;
              if (n-last.get(key)<=30) same[slot]++;
            }
            last.set(key,n);
          }
        }
      }
    }
    assert.equal(total,630);
    assert.ok(hits.every(n=>n/total<0.01),String(hits));
    assert.ok(same.every(n=>n/total<0.10),String(same));
  } finally {
    if (before===undefined) delete globalThis.document;
    else globalThis.document=before;
  }
});
