// Exercise the shipping generators with synthetic profiles. No accounts, orders or network.
import { compareReadings } from './reading-regression.mjs';
import assert from 'node:assert/strict';
import * as E from '../src/engine/index.js';
import { myodDailyReadings } from '../src/domain/myod-daily.js';
import { myodZodiacDetail } from '../src/domain/myod-zodiac.js';
import { homePick } from '../src/domain/myod-home.js';
import { EXAMPLE_INPUT } from '../src/site/public-examples.js';
import { myodIlju } from '../src/content/myod-ilju.js';
import { pairStories } from '../src/content/myod-pairs.js';
import { rankGuidance } from '../src/engine/rank-guidance.js';
import rankTable from '../src/content/rank-table.js';
import { myodCharacterTitle } from '../src/content/myod-character-names.js';
import { bookPreview } from '../src/domain/book-preview.js';
import { createFortuneReport } from '../src/server/fortune-report.js';
import { READINGS } from '../src/content/tojeong-readings.js';
import { tojeongPlain } from '../src/domain/tojeong-plain.js';

const normalize = s => s.normalize('NFKC').replace(/[\p{P}\s]/gu, '');
import { sentences, overlap, sharedFragment, calendarOnly } from './reading-overlap.mjs';
const totals = new Map();
const samples = new Map();
const review = new Map();
function inspectFragments(name, current, past) {
  const stat = review.get(name) ?? {n:0,hits:0};
  stat.n++;
  stat.hits+=Number(sharedFragment(current,past));
  review.set(name,stat);
}
function sample(name, hit, cap, label) {
  for (const [metric, flag] of Object.entries(hit)) {
    const key = name + ' 문장 ' + metric;
    if (!samples.has(key)) samples.set(key,{ n:0, hits:0, cap });
    const row = samples.get(key);
    row.n++;
    if (flag) { row.hits++; row.example ??= label; }
  }
}
function scan(name, rows, label, cap, window = 0) {
  const chunks = rows.map(sentences);
  chunks.forEach((s,i) => {
    if (i < window) return;
    const others = window ? chunks.slice(i-window,i) : chunks.filter((_,j)=>j!==i);
    const past = others.flat();
    sample(name,overlap(s,past),cap,label);
    if (window) {
      inspectFragments(name,s,past);
      sample(name,{calendar:calendarOnly(s,past)},cap,label);
    }
  });
}
// Apply limits before aggregation. Two equal texts in a 12-sign set
// are already 16.7%, even if they occur only once in an entire year.
const groupLimits = new Map([
  ['개인 연간 분야', 0.05], ['개인 월간 분야', 0.05], ['개인 연간 안의 월별', 0.05],
  ['월·연 숫자 제외', 0.05], ['유료 궁합 실천 점수 제외', 0.05],
  ['일간 14일 basis', 0.01],
]);
function check(key, hits, n, limit = 0, example = '') {
  assert.ok(Number.isInteger(n) && n > 0 && hits <= n, key);
  const m = totals.get(key) ?? { hits: 0, n: 0, max: 0, failures: 0, limit };
  assert.equal(limit, m.limit, key);
  m.hits += hits;
  m.n += n;
  if (hits / n > m.max) {
    m.max = hits / n;
    m.example = example;
  }
  // Apply the ceiling to each group before aggregating.
  if (hits / n > limit) m.failures++;
  totals.set(key, m);
}
function distinct(key, rows, label, limit = groupLimits.get(key) ?? 0) {
  const limits = { '토정 한 괘 12개월':0.2, '띠 연간 분야':0.1, '연생 총운':0.15, '연생 월간':0.15, '캐릭터 단계별 본문':0.25, '2부 시기 해설':0.15, '4부 종합 조언':0.1 };
  if (key in limits) scan(key,rows,label,limits[key]);
  const freq = new Map();
  for (const text of rows) {
    assert.ok(text?.trim() && !/undefined|NaN/.test(text), key + ' ' + label);
    const s = normalize(text);
    freq.set(s, (freq.get(s) ?? 0) + 1);
  }
  check(key, [...freq.values()].filter(n => n > 1).reduce((sum, n) => sum + n, 0), rows.length, limit, label);
}
function profiles() {
  return Array.from({ length: 120 }, (_, i) => {
    let date = { y: 1950 + (i * 17) % 72, m: i % 12 + 1, d: 1 };
    while (E.sexIndex(E.dayPillar(date)) !== i % 60) date = E.addDays(date, 1);
    const noTime = i >= 60 && i % 3 === 0;
    const hour = 1 + 2 * ((i * 7 + Math.floor(i / 12)) % 11);
    return { ...date, gender: (i + Number(i >= 60)) % 2 ? 'M' : 'F', calendar: 'solar',
      timeMode: 'exact', noTime, time: noTime ? null : String(hour).padStart(2, '0') + ':10' };
  });
}
const core = t => t.replace(/ \d+월(?:보다 움직이기|과 같은 속도).*$/, '');
function zodiac(y) {
  const all = Array.from({ length: 12 }, (_, i) => E.ttiYear(i, y));
  const common = all.map(({ tti }) => E.ttiMonths(tti, y));
  for (const { key } of all[0].cats) {
    distinct('띠 연간 분야', all.map(x => x.cats.find(c => c.key === key).text), y + key);
  }
  for (let j = 0; j < 12; j++) {
    distinct('같은 달 12띠', common.map(ms => core(ms[j].text)), y + '-' + (j + 1));
  }
  for (const a of all) {
    const byBirth = a.cohorts.map(c => E.ttiMonths(a.tti, y, c.birthYear));
    distinct('연생 총운', a.cohorts.map(c => c.text), y + a.animal);
    for (const row of [common[a.tti], ...byBirth]) {
      assert.equal(row.length, 12);
      distinct('한 띠 열두 달', row.map(m => core(m.text)), y + a.animal);
    }
    for (let j = 0; j < 12; j++) {
      const label = y + a.animal + (j + 1);
      distinct('연생 월간', byBirth.map(ms => core(ms[j].text)), label);
      const base = common[a.tti][j];
      check('점수만 바뀐 연생', byBirth.filter(ms => ms[j].score !== base.score && core(ms[j].text) === core(base.text)).length, byBirth.length, 0, label);
    }
  }
}
function daily(c, id, y, days) {
  const history = E.CATS.map(() => []);
  const hits = E.CATS.map(() => ({ scene: 0, action: 0, similar: 0, basis: 0 }));
  for (let j = -14; j < days; j++) {
    const d = E.addDays({ y, m: 1, d: 1 }, j);
    const report = E.day(c, d);
    const results = myodDailyReadings(c, report);
    assert.equal(results.length, 7);
    results.forEach((x, i) => {
      const prior = history[i];
      const sig = JSON.stringify([x.score, x.evidence.filter(z => z.slot !== 'support').map(z => [z.slot, z.id, Math.sign(z.value)])]);
      const drivers = x.evidence.map(e=>[e.source||'day',e.slot,e.id,Math.sign(e.value)].join('/'));
      const row = { sig, drivers, actionLines:sentences(x.action),sceneLines:sentences(x.scene), lines: sentences(x.reason), scene: normalize(x.scene), action: normalize(x.action), topic: x.topic, advice: x.advice, basis: normalize(x.reason) };
      if (j >= 0) {
        const diff = prior.filter(t => sig !== t.sig);
        const label = id + ' ' + E.isoDate(d) + ' ' + E.CATS[i];
        assert.ok(!/마서,|지만,.*지만,|니다[.,]|undefined|NaN/.test(x.reason), label+' '+x.reason);
        sample('일간 근거 조합',{repeat: diff.some(t=>t.drivers.join('|')===drivers.join('|'))},0.05,label);
        const earlier = diff.flatMap(t=>t.lines);
        sample('일간 근거',overlap(row.lines,earlier),0.05,label);
        inspectFragments('일간 근거',row.lines,earlier);
        for (const k of ['action','scene']) {
          sample('일간 '+k,overlap(row[k+'Lines'],diff.flatMap(t=>t[k+'Lines']??[])),0.05,label);
        }
        check('일간 점수대', Number(!x.allowed.includes(E.bandOf(report.cats[i].score)) || x.score !== report.cats[i].score), 1, 0, label);
        check('일간 필수 요소', Number(![x.headline, x.scene, x.action, x.reason, x.change].every(t => t?.trim()) ||
          x.clauses.length !== x.evidence.length || x.clauses.some(t => !x.reason.includes(t))), 1, 0, label);
        for (const key of ['scene', 'action', 'basis']) hits[i][key] += Number(diff.some(t => t[key] === row[key]));
        hits[i].similar += Number(diff.some(t => t.topic === x.topic || t.advice === x.advice));
      }
      prior.push(row);
      if (prior.length > 14) prior.shift();
    });
  }
  hits.forEach((row, i) => {
    for (const [k, n] of Object.entries(row)) {
      const metric = '일간 14일 ' + k;
      check(metric, n, days, groupLimits.get(metric) ?? 0.05, id + ' ' + E.CATS[i]);
    }
  });
}
function periods(c, id, y) {
  const weeks = Array.from({length: 52}, (_, j) => E.week(c, E.addDays({y,m:1,d:5},7*j), {published:true}));
  for (const [i, key] of E.CATS.entries()) {
    scan('주간 해석', weeks.map(w=>sentences(w.cats[i].text).map(t=>t.text)
      .filter(t=>!/\d+점|주초와 주말의 평균|요일별 점수 차이|평균이/.test(t)).join(' ')),id+key,0.35,4);
    const edges = weeks.map(w => {
      const a = w.cats[i].text.split(/(?<=[.!?])\s+/);
      return a[0] + ' ' + a.at(-1);
    });
    distinct('주간 도입·행동 조합', edges, id + key, 0.05);
  }
}
const matches = (s, re) => [...s.matchAll(re)].map(x => x[1]);
const portraits=[];
function premium(input, c, id, today) {
  const y = today.y + 1;
  const args = {productId:'bundle',people:[input],privacyConsent:true,targetYear:y,tojeongYear:y};
  const html = createFortuneReport(args, today).reports.book;
  const nature=html.split('id="nature"')[1].split('</section>')[0];
  const [portrait]=matches(nature,/<p>([^<]+)<\/p>/g);
  assert.ok(portrait && !/undefined|NaN/.test(portrait));
  portraits.push({dm:c.dm,portrait});
  const halves = matches(html, /class="book-half [^"]+"><h5>[^<]+<\/h5><p>([^<]+)<\/p>/g);
  assert.ok(halves.length >= 9 && halves.length <= 18);
  distinct('2부 시기 해설', halves, id);
  distinct('2부 연도·점수 제외', halves.map(t=>t.replace(/\d+/g,'')), id);
  const cards = matches(html, /<article class="book-month-card [^"]+" id="solar-month-\d+">([\s\S]+?)<\/article>/g);
  assert.equal(cards.length, 12);
  for (const kind of ['solar','lunar']) {
    for (let month = 1; month <= 12; month++) {
      const target = kind + '-month-' + month;
      assert.equal(html.split('id="' + target + '"').length, 2, target);
      assert.ok(html.includes('href="#' + target + '"'), target);
    }
  }
  const summary = cards.map(x => x.match(/class="book-lead">[^<]+<\/p><p>([^<]+)<\/p>/)?.[1]);
  distinct('3부 월별 총평', summary, id);
  distinct('3부 월·점수 제외',summary.map(t=>t.replace(/\d+/g,'')),id);
  const yearAreas = matches(html.split('id="year-areas"')[1].split('id="year-months"')[0], /<article class="book-area">[\s\S]*?<p>([^<]+)<\/p>/g);
  assert.equal(yearAreas.length,7);
  const annual = E.year(c,y,'next');
  // 연간 점수는 동일하다. 책에는 월별 비교와 일별 근거를 싣고 무료 원고를 이식하지 않는다.
  const blocks = html.split('id="year-areas"')[1].split('id="year-months"')[0].split('<article class="book-area">').slice(1);
  annual.cats.forEach((area,i) => {
    assert.ok(yearAreas[i].length > 60, id + ' ' + area.key);
    assert.ok(blocks[i].includes('<b>'+area.score+'점</b>'), id+' '+area.key);
    assert.match(yearAreas[i], /월.*점/);
    for (const line of area.text.split(/(?<=[.!?])\s+/)) {
      if (line) assert.ok(!yearAreas[i].includes(line), id+' '+area.key+' '+line);
    }
  });

  const months = E.yearMonths(c, y, {areaReadings:true});
  // 한 문단 안에서 자리만 다른 동일 풀이를 찾는다. '배우자·내 몸'처럼 띄어 쓴 이름도 포함한다.
  for (const month of months) for (const cat of month.cats) {
    const effects = matches(cat.text, /들어온 기운이 내 사주의 [^.]+? 자리와 ([^.]+)\./g);
    check('운세책 한 문단 내 동일 관계 풀이', effects.length - new Set(effects).size, 1, 0, [id, month.m, cat.key].join('/'));
  }
  for (const key of E.CATS) {
    const peak = bookPreview(months, key);
    const inPage = s => s.includes(peak.name + ' ' + peak.score + '점</h5><p>' + peak.text + '</p>');
    check('미리보기 미수록', Number(!inPage(cards[peak.m - 1]) || cards.filter(inPage).length !== 1),1,0,id+key);
  }
  const rows = matches(html.split('id="tojeong-together"')[1].split('id="tojeong-year"')[0], /<\/b><span>([^<]+)<\/span>/g);
  assert.equal(rows.length,12);
  distinct('4부 종합 조언', rows, id);
  const tips = [...halves,...rows].flatMap(block=>sentences(block).filter(s=>/세요|보세요|마세요|두세요/.test(s.text)));
  assert.ok(tips.length>=halves.length);
  check('2·4부 동일 실천 문장',tips.length-new Set(tips.map(t=>t.intent)).size,tips.length,0,id);
}
function paidPairs(inputs, today) {
  const sampleQuestions = [];
  const chapters = {practice:[], years:[]};
  for (const [i, person] of inputs.entries()) {
    const people = [person, inputs[(i+19)%inputs.length]];
    const {html} = createFortuneReport({productId:'compatibility',people,privacyConsent:true},today);
    for (const [k, rows] of Object.entries(chapters)) {
      const part = html.split('id="reading-' + k + '"')[1].split('class="reading-chapter"')[0];
      const text = matches(part, /<p[^>]*>([^<]+)<\/p>/g).filter(t=>t.length>=18).join(' ');
      if (k==='practice') sampleQuestions.push(matches(part,/<p[^>]*>((?:나|상대|두 사람) · [^<]+)<\/p>/g).join(' '));
      rows.push(text);
    }
  }
  assert.ok(sampleQuestions.every(Boolean));
  scan('궁합 질문',sampleQuestions,today.y,0.35);
  for (const [k,rows] of Object.entries(chapters)) distinct('유료 궁합 ' + k, rows, today.y);
  distinct('유료 궁합 실천 점수 제외', chapters.practice.map(t => t.replace(/\d+/g, '')), today.y);
}

// Secondary measures stay visible even where matching text is legitimate.
// Keep scores and periods out of the comparison key itself.
function measureDistribution(y, inputs) {
  const buckets = new Map();
  const add = (name, group, value) => {
    if (!buckets.has(name)) buckets.set(name, new Map());
    const groups = buckets.get(name);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(value);
  };
  for (const input of inputs.slice(0,60)) {
    const c = E.buildChart(input);
    const monthly = E.CATS.map(()=>[]);
    for (const year of [y,y+1]) {
      for (let m = 0; m <= 12; m++) {
        const r = m ? E.month(c,year,m,{published:true}) : E.year(c,year);
        assert.equal(r.cats.length,7);
        for (const area of r.cats) {
          const key = [year,m,area.key].join('-');
          if (m) monthly[E.CATS.indexOf(area.key)].push(area.text);
          add(m ? '개인 월간 분야' : '개인 연간 분야',key,area.text);
          add('월·연 숫자 제외', key, area.text.replace(/\d+/g, ''));
          check('월·연 근거 공백',Number(area.text.split(/(?<=[.!?])\s+/).length < 3),1,0,key);
          check('월·연 일간 시점 혼입',Number(/오늘|어제|내일/.test(area.text)),1,0,key);
        }
      }
      const months = E.yearMonths(c,year);
      for (const m of months) add('개인 연간 안의 월별',year + '-' + m.m,m.text);
    }
    monthly.forEach((rows,i)=>scan('월간 해석',rows,E.CATS[i],0.35,3));
  }
  for (const [code,raw] of Object.entries(READINGS)) {
    const today = {y,m:1,d:1};
    const t = tojeongPlain({code,targetYear:y,period:{start:today,end:today}},raw);
    for (const m of t.months) add('토정 같은 달 다른 괘',m.m,m.line);
  }
  for (const [name,groups] of buckets) {
    for (const [group,rows] of groups) distinct(name,rows,group);
  }
}

function run(y) {
  const today = {y,m:12,d:16};
  const days = E.daysIn(y,2) + 337;
  for (const yr of [y,y+1]) zodiac(yr);
  const home = E.buildChart({...EXAMPLE_INPUT});
  const history = [];
  const bySign = Array.from({length:12}, () => []);
  for (let j = -14; j < days + 337 + E.daysIn(y+1,2); j++) {
    const d = E.addDays({y,m:1,d:1},j);
    const copy = homePick(home,E.day(home,d)).copy;
    if (j >= 0) check('홈 14일 반복',Number(history.slice(-14).includes(copy)),1,0,E.isoDate(d));
    if(j>=0) sample('홈',overlap(sentences(copy),history.slice(-14).flatMap(sentences)),0.05,E.isoDate(d));
    history.push(copy);
    const texts = Array.from({length:12},(_,i)=>myodZodiacDetail(E.ttiDay(i,d),d,'today'));
    for (const [i,t] of texts.entries()) {
      assert.equal(Object.keys(t.areas).length,7);
      if (j >= 0) for (const [key,value] of Object.entries(t.areas)) {
        check('띠 일간 같은 분야 14일', Number(bySign[i].some(x=>x[key]===value)),1,0,E.isoDate(d)+key);
      }
      bySign[i].push(t.areas);
      if (bySign[i].length > 14) bySign[i].shift();
    }
    if (j < 0) continue;
    for (const key of Object.keys(texts[0].areas)) {
      distinct('띠 일간 다른 띠 같은 분야', texts.map(t=>t.areas[key]),E.isoDate(d)+key);
    }
    distinct('띠 일간 묶음',texts.map(t=>Object.values(t.areas).join(' ')),E.isoDate(d));
  }
  for (const [code,raw] of Object.entries(READINGS)) {
    const r = tojeongPlain({code,targetYear:y+1,period:{start:today,end:today}},raw);
    assert.equal(r.months.length,12);
    distinct('토정 한 괘 12개월',r.months.map(m=>m.line),code);
    distinct('토정 한 괘 조언',r.months.map(m=>m.line.split(/(?<=[.!?])\s+/).at(-1)),code);
  }
  portraits.length=0;
  const inputs = profiles();
  measureDistribution(y,inputs);
  paidPairs(inputs,today);
  for (const [i,input] of inputs.entries()) {
    const c = E.buildChart(input);
    const id = 'P'+(i+1);
    if (i < 60) {
      daily(c,id,y,days);
      periods(c,id,y);
    }
    const rank = E.sajuRank(c,rankTable);
    const advice = rankGuidance(c,rank);
    assert.deepEqual(advice.repairs.map(r=>r.key).sort(),rank.reasons.filter(r=>r.pts<0).map(r=>r.key).sort());
    if (advice.repairs.length) distinct('사주 랭킹 한 사람의 조언',advice.repairs.map(r=>r.action),id);
    const story = E.lifeStory(c,today,myodCharacterTitle);
    assert.equal(story.stages.length,9);
    distinct('캐릭터 단계별 본문',story.stages.map(s=>s.story),id);
    distinct('캐릭터 단계별 퀘스트',story.stages.map(s=>s.quest),id);
    premium(input,c,id,today);
  }
  assert.equal(portraits.length,inputs.length);
  check('1부 서로 다른 일간의 동일 본문',portraits.filter((p,i)=>portraits.some((q,j)=>j!==i&&p.dm!==q.dm&&p.portrait===q.portrait)).length,portraits.length);
}
assert.equal(Object.keys(READINGS).length,144);
assert.equal(Object.keys(pairStories).length,78);
distinct('띠 궁합 해설',Object.values(pairStories).map(([story])=>story),'78쌍');
distinct('띠 궁합 행동',Object.values(pairStories).map(([,tip])=>tip),'78쌍');
for (const key of ['alias','text']) distinct('60일주 '+key, Array.from({length:60},(_,i)=>myodIlju(i)[key]), '60일주');
const current = Number(new Date(Date.now()+9*3600000).getUTCFullYear());
run(2026);
for (const r of compareReadings(totals,samples,review)) {
  console.log(r.status,'db4655f',r.label,r.limit+'/'+r.n,'→',r.hits+'/'+r.actualN);
  if (r.status!=='OK') process.exitCode=1;
}
if (current!==2026) run(current);
for (const [k,row] of review) {
  console.log('REVIEW', k,'절 앞 9음절 재사용',row.hits+'/'+row.n,(100*row.hits/row.n).toFixed(2)+'%');
}
for (const [k, row] of samples) check(k,row.hits,row.n,row.cap,row.example);
for (const [k, v] of totals) {
  const cap = v.limit;
  console.log(v.failures ? 'FAIL' : 'PASS', k, v.hits+'/'+v.n, '그룹 한도 '+cap*100+'%', '초과 그룹',v.failures, '그룹 최대', (v.max*100).toFixed(2)+'%', v.example || '');
  if (v.failures) process.exitCode = 1;
}
