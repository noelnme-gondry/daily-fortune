import assert from 'node:assert/strict';
import test from 'node:test';
import { buildChart, yearMonths } from '../src/engine/index.js';
import { comparisonMonths, expandedBookAreas, bookPreview } from '../src/domain/book-preview.js';
import { fortuneProduct } from '../src/domain/fortune-products.js';
import { solarMonthLocks } from '../src/client/month-lock.js';
import { bundleBook } from '../src/server/bundle-book.js';
import { editionIds } from '../src/content/editions.js';
import { editionSheets, questionSamples } from '../src/site/questions.js';
import { config } from '../src/site/config.js';

const today = { y: 2027, m: 1, d: 15 };
const person = { y: 1992, m: 6, d: 20, gender: 'F', calendar: 'solar', time: null };
const chart = buildChart(person);
const months = yearMonths(chart, today.y, { areaReadings:true });

test('직접 선택한 달과 최초 최고점을 비교하고 모든 점수가 같아도 두 달이 겹치지 않는다', () => {
  for (const key of editionIds) {
    const rows = months.map(({m,cats}) => ({m,score:cats.find(row=>row.key === key).score}));
    const peak = bookPreview(months,key);
    for (const {m} of rows) {
      const [a,b] = comparisonMonths(rows,m);
      assert.equal(a.m,m);
      assert.notEqual(a.m,b.m);
      if (peak.m !== m) assert.equal(b.m,peak.m);
    }
    assert.equal(comparisonMonths(rows)[0].m,peak.m);
  }
  const tied = months.map(({m})=>({m,score:60}));
  assert.deepEqual(comparisonMonths(tied,1).map(row=>row.m), [1,12]);
  assert.deepEqual(comparisonMonths(tied,12).map(row=>row.m), [12,1]);
});

const cards = html => html.split(/id="solar-month-\d+">/).slice(1).map(section => section.split('</article>')[0]);
const headings = html => [...html.matchAll(/<h5>[^<]+ · ([^<]+) (\d+)점<\/h5>/g)].map(match => [match[1],+match[2]]);
function generate(expanded, date = today) {
  const key = 'FORTUNE_BOOK_MONTHLY_AREAS';
  const previous = process.env[key];
  try {
    process.env[key] = expanded.join(',');
    const book = bundleBook({chart,person,today:date,targetYear:today.y});
    assert.deepEqual(new Set(config().monthlyAreas), new Set(expanded));
    return cards(book.html);
  } finally {
    if (previous === undefined) delete process.env[key]; else process.env[key] = previous;
  }
}

test('바로 이동은 실제 책에서 가장 가까운 같은 분야 해설만 가리키고 전문이 무료인 경우만 표시한다', t => {
  t.mock.method(Date,'now',()=>Date.UTC(2027,0,15));
  const cards = generate([]).map(headings);
  const lock = solarMonthLocks(months,2027);
  for (const {m,cats} of months) for (const {key,name} of cats) {
    const note = lock(m,key);
    const printed = cards.map((head,i) => head.some(([field])=>field===name) ? i+1 : null).filter(Boolean);
    const target = note.match(/data-jump-month="(\d+)"/);
    if (printed.includes(m)) {
      assert.equal(target,null);
      continue;
    }
    const nearest = Number(target[1]);
    assert.ok(printed.includes(nearest));
    assert.equal(Math.abs(m-nearest),Math.min(...printed.map(n=>Math.abs(m-n))));
    assert.equal(note.includes('무료 풀이'),bookPreview(months,key).m===nearest);
  }
});

test('신규 발급 범위를 분야별로 켜면 월별 해설·점수와 안내가 일치하며 이전 달에는 새 과제를 싣지 않는다', t => {
  t.mock.method(Date,'now',()=>Date.UTC(2027,0,15));
  assert.deepEqual(expandedBookAreas('money, money,unknown,<invalid>'),['money']);
  const all = generate(editionIds);
  const lock = solarMonthLocks(months,2027,editionIds);
  assert.equal(all.length,12);
  let added = 0;
  for (const {m,cats} of months) {
    const card = all[m-1];
    const titles = headings(card);
    assert.equal(titles.length,7);
    for (const {key,name,score} of cats) {
      assert.equal(titles.find(([label])=>label===name)?.[1],score);
      assert.ok(lock(m,key).includes(`${m}월 ${name} 해설이 실려요.`));
    }
    for (const row of card.matchAll(/<h5>이달의 풀이 · .+?<\/h5>(.*?)<\/section>/gs)) {
      assert.match(row[1],/^<p>[^<]+<\/p>/);
      added++;
    }
  }
  assert.ok(added>0);
  const selective = generate(['money'],{...today,m:6});
  const standard = generate([],{...today,m:6});
  assert.deepEqual(selective.slice(0,5),standard.slice(0,5));
  for (const card of selective.slice(5)) assert.ok(headings(card).some(([name])=>name==='금전운'));
});

test('일곱 강화판 모두 나이별 견본을 고를 수 있고 이동운만 저장하지 않는 가상 연습을 제공한다', () => {
  for (const id of editionIds) {
    const detail = questionSamples(fortuneProduct(id),today);
    assert.match(detail,/data-sample-stage/);
    assert.match(detail,/data-later-samples/);
    assert.equal(detail.includes('data-exercise='),id==='move');
    const sheets = editionSheets(id,today,false,true);
    assert.equal(sheets.length,3);
    for (const [,html] of sheets) assert.ok(detail.includes(html));
    if (id === 'career') assert.doesNotMatch(sheets.flat().join(' '),/이력서|면접|지원서|이직과 평가/);
  }
});
