import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../src/engine/chart.js';
import { day } from '../src/engine/index.js';
import { yearBook } from '../src/engine/book.js';
import { editYear, bestDays, dayTones } from '../src/domain/book-edit.js';
import { bundleBook, dressBook } from '../src/server/bundle-book.js';
import { createFortuneReport } from '../src/server/fortune-report.js';
import { orderPdfName } from '../src/server/group-pdf.js';
import { tojeongPlain } from '../src/domain/tojeong-plain.js';
import { READINGS } from '../src/content/tojeong-readings.js';
import { withLanguage } from '../src/i18n/runtime.js';
import { createSite } from '../src/site/render.js';

const today = { y: 2026, m: 12, d: 2 };
const person = { name: '책 검증', y: 1991, m: 7, d: 21, calendar: 'solar', gender: 'F', timeMode: 'exact', time: '09:15' };

test('운세책 달력 · 3부의 연도와 일수, 경계 동점이 포함된 강조 날짜를 그대로 안내한다', () => {
  const birth = { name:'가상봄', calendar:'solar', y:1993, m:6, d:7, gender:'F', timeMode:'branch', timeBranch:'n0' };
  for (const [year, tojeongYear, total, good, low] of [[2028,2028,366,59,59],[2027,2027,365,55,58],[2028,2027,366,59,59]]) {
    const report = createFortuneReport({productId:'bundle', targetYear:year, tojeongYear, people:[birth], privacyConsent:true}, {y:year-1,m:12,d:26});
    const html = report.reports.book;
    const toc = html.split('id="toc"')[1].split('</nav>')[0];
    assert.ok(toc.includes(year+'년 '+total+'일'), toc.match(/href="#year-calendar".*?<\/a>/)?.[0]);
    assert.ok(html.includes(year+'년 점수'));
    assert.equal(html.split(year+'년 좋은 날').length - 1, 7);
    assert.doesNotMatch(html, /올해 (점수|좋은 날|하루하루)/);
    const calendar = html.split('id="year-calendar"')[1].split('</section>')[0];
    assert.ok(calendar.includes(year+'년') && calendar.includes('약 15%') && calendar.includes('경계 점수'));
    const days = dayTones(yearBook(buildChart(birth),year).days);
    assert.equal(days.length,total);
    assert.equal(days.filter(x=>x.tone==='good').length, good);
    assert.equal(days.filter(x=>x.tone==='low').length, low);
    const labels = [...calendar.matchAll(/aria-label="([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(labels, days.filter(x=>x.tone).map(x => x.m+'월 '+x.d+'일 · '+(x.tone==='good'?'힘이 실리는 날':'쉬어 갈 날')));
  }
});

for (const [area, name] of [['career', '직장운'], ['love', '연애운'], ['study', '학업·문서운']]) test(`결제 전 ${name} 한 쪽은 운세책 3부에 실리는 카드 원문 하나만 사용한다`, () => {
  const input = { productId: 'bundle', people: [person], targetYear: 2027, tojeongYear: 2027, privacyConsent: true };
  const { excerpt } = createFortuneReport({ ...input, previewArea: area }, today);
  const paid = createFortuneReport(input, today);
  const card = excerpt.match(/<body>([\s\S]+)<\/body>/)[1];
  assert.equal((card.match(/<article/g) || []).length, 1);
  assert.ok(card.includes(name + '이 가장 높은 달'));
  const third = paid.reports.book.split('id="part-3"')[1].split('id="part-4"')[0];
  const passage = card.match(/<h5>[^<]+<\/h5><p>([^<]+)<\/p>/)[1];
  assert.equal(third.split(passage).length - 1, 1);
  assert.equal((third.match(/<article class="book-month-card /g) || []).length, 12);
  assert.equal(paid.excerpt, undefined);
});

test('운세책 시각과 연도 · 시주 사용 범위, 표지와 파일 이름을 같은 기준으로 표시한다', () => {
  const birth = { name:'가상봄', calendar:'solar', y:1993, m:6, d:7, gender:'F' };
  for (const time of [{noTime:true},{timeMode:'exact',time:'14:30'},{timeMode:'branch',timeBranch:'7'}]) {
    for (const tojeongYear of [2026,2027]) {
      const report = createFortuneReport({productId:'bundle',targetYear:2027,tojeongYear,people:[{...birth,...time}],privacyConsent:true},today);
      const book = report.reports.book;
      const cover = book.split('</header>')[0];
      const section = book.split('id="tojeong-together"')[1].split('id="tojeong-year"')[0];
      const years = tojeongYear===2027?'2027년':'연간 2027년 · 토정비결 2026년';
      assert.ok(cover.includes(`<title>가상봄의 운세 · ${years}</title>`));
      assert.ok(cover.includes(`토정비결</dt><dd>${tojeongYear}년 · ${tojeongYear===2027?'662':'223'}괘`));
      if (time.noTime) {
        assert.match(section,/여섯 글자/);
        assert.match(section,/시주.*제외/);
        assert.doesNotMatch(section,/여덟 글자|태어난 시까지/);
        if (tojeongYear===2027) assert.match(section,/사주와 토정비결이 같은 방향.*두 풀이 모두 밝은 한 해/);
      } else {
        assert.match(section,/여덟 글자/);
        assert.doesNotMatch(section,/시주.*제외/);
      }
      assert.equal(section.includes('달끼리 겹쳐 보지 않습니다'),tojeongYear!==2027);
      const order = {...report.normalized, title:report.title,reports:report.reports};
      assert.equal(orderPdfName(order),`가상봄의 운세책 · ${years}.pdf`);
      assert.equal(orderPdfName({...order,tojeongYear:undefined}), '가상봄의 운세책 · 연간 2027년.pdf');
      assert.equal(orderPdfName({...order,title:'연애운 강화판',reports:{book:'<main data-book-version="edition-1"></main>'}}),'연애운 강화판.pdf');
      assert.equal(orderPdfName({...order,title:'예전 묶음',reports:{annual:'구판'}}),'예전 묶음.pdf');
    }
  }
});

test('운세책은 표지·목차와 네 파트를 담고 목차의 모든 링크가 책 안의 위치로 이어진다', () => {
  const { reports, title } = createFortuneReport({ productId: 'bundle', people: [person], targetYear: 2027, tojeongYear: 2027, privacyConsent: true }, today);
  const html = reports.book;
  assert.equal(title, '책 검증의 운세책 · 2027년');
  for (const id of ['cover', 'toc', 'part-1', 'part-2', 'part-3', 'part-4', 'structure', 'life-graph', 'year-months', 'tojeong-together', 'tojeong-months']) assert.ok(html.includes(`id="${id}"`), id);
  const links = [...html.matchAll(/<a href="#([^"]+)"/g)].map(m => m[1]);
  assert.ok(links.length > 20);
  for (const anchor of links) assert.ok(html.includes(`id="${anchor}"`), anchor);
  assert.ok(links.includes('year-plan'));
  const plan = html.split('<ol class="book-year-plan">')[1].split('</ol>')[0];
  assert.deepEqual([...plan.matchAll(/href="#solar-month-(\d+)"/g)].map(m => +m[1]), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.equal((plan.match(/총운 \d+(?:\.\d+)?점/g) || []).length, 12);
  // 대운 9개가 모두 목차와 본문에 있고 지금 시기가 표시된다.
  assert.equal((html.match(/class="book-cycle[^"]*" id="cycle-/g) || []).length, 9);
  assert.match(html, /지금 이 시기/);
  // 사주와 토정비결 함께 읽기: 양력 열두 달을 모두 비교한다.
  const together = html.slice(html.indexOf('id="tojeong-together"'), html.indexOf('id="tojeong-year"'));
  assert.equal((together.match(/<tr class="is-/g) || []).length, 12);
  assert.doesNotMatch(html, /3종|이 모델이|로 읽습니다|undefined|NaN/);
});

test('3부는 같은 문장을 되풀이하지 않고 달마다 그 달의 실제 좋은 날을 싣는다', () => {
  for (const birth of [person, { ...person, y: 1965, m: 2, d: 20 }, { ...person, y: 2001, m: 11, d: 3, gender: 'F' }]) {
    const chart = buildChart(birth), yb = yearBook(chart, 2027), edited = editYear(yb);
    assert.equal(yb.days.length, 365);
    for (const at of [0, 58, 364]) {
      const { m, d, score, cats } = yb.days[at], report = day(chart, { y: 2027, m, d });
      assert.equal(score, report.overall.score);
      for (const cat of report.cats) assert.equal(cats[cat.key], cat.score);
    }
    const lines = [...edited.areas, ...edited.months.flatMap(m => [m.top, m.low, ...m.extras])]
      .flatMap(cat => cat.text.split(/(?<=[.!?])\s+/)).map(line => line.replace(/^\d+월은 /, '')).filter(line => !/비슷한 흐름/.test(line));
    assert.equal(new Set(lines).size, lines.length);
    for (const key of ['career', 'love']) {
      const best = bestDays(yb.days, key), floor = Math.min(...best.map(x => x.cats[key]));
      assert.equal(best.length, 3);
      assert.ok(yb.days.filter(x => x.cats[key] > floor).length < 3);
    }
  }
});

test('예전에 저장한 책도 본문은 그대로 두고 지금의 디자인을 입힌다', () => {
  const old = '<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gowun+Batang"><style>old{}</style></head><body><main data-book-version="1"><p>구매 당시 문장 $& 990</p></main></body></html>';
  const next = dressBook(old);
  assert.ok(next.includes('<p>구매 당시 문장 $& 990</p>'));
  assert.doesNotMatch(next, /old\{\}|Gowun\+Batang/);
  assert.match(next, /--art-cover:url\(data:image\/jpeg/);
});

test('구판 강화판의 공통·제품별 서식을 함께 갱신하고 다시 열어도 원문·인쇄 면수를 보존한다', () => {
  for (const [version, selector] of [['career-1', '.d-page'], ['edition-1', '.ed-cover']]) {
    const body = `<main class="fortune-book" data-book-version="${version}"><p>구매 당시 문장 $& 990</p></main>`;
    const html = `<html><head><style>old-common{}</style>\n<style>old-product{}</style></head><body>${body}</body></html>`;
    const next = dressBook(html);
    assert.equal(next.split('<style>').length, 2);
    assert.doesNotMatch(next, /old-common|old-product/);
    assert.ok(next.includes(body));
    assert.ok(next.includes(selector));
    assert.match(next, /counter\(pages,/);
    assert.equal(dressBook(next), next);
  }
});

test('토정비결 쉬운 풀이는 144괘 모두 새 문장으로 쓰고 옛 문체를 옮기지 않는다', () => {
  const tones = new Set();
  for (const code of Object.keys(READINGS)) {
    const r = { code, targetYear: 2027, upper: +code[0], middle: +code[1], lower: +code[2], values: {}, period: { start: { y: 2027, m: 2, d: 7 }, end: { y: 2028, m: 1, d: 25 } } };
    const t = tojeongPlain(r, READINGS[code]);
    assert.ok(['밝은 괘', '어두운 괘', '좋고 나쁨이 섞인 괘'].includes(t.label));
    assert.equal(t.months.length, 12);
    for (const m of t.months) {
      tones.add(m.tone);
      assert.ok(m.line.length >= 10, `${code}-${m.m}`);
      assert.doesNotMatch(m.line, /리라|로다|도다|하라\.|할꼬|생남|소첩|기도/, `${code}-${m.m}: ${m.line}`);
      assert.ok(!READINGS[code].months[m.m].includes(m.line.slice(0, 16)), `${code}-${m.m} 원문 복사`);
    }
  }
  assert.deepEqual([...tones].sort(), ['good', 'low', 'mid']);
});

test('원국 구조: 득령·득지·득세와 격국을 내고, 뿌리 없이 고립된 일간은 종격으로 세력을 따른다', () => {
  const c = withLanguage('ko', () => buildChart({ y: 1991, m: 7, d: 21, calendar: 'solar', time: '09:15', gender: 'F' }));
  assert.deepEqual([c.structure.basis.deukryeong, c.structure.basis.deukji, c.structure.basis.deukse], [false, false, false]);
  assert.equal(c.structure.gyeok.name, '상관격');
  assert.equal(c.structure.method, '억부-생조');
  const follow = withLanguage('ko', () => buildChart({ y: 2012, m: 9, d: 13, calendar: 'solar', time: '00:28', gender: 'F' }));
  assert.equal(follow.structure.method, '종격');
  assert.equal(follow.structure.basis.roots.length, 0);
  // 종격은 일간을 돕는 오행 대신 가장 큰 세력 쪽을 용신으로 삼는다.
  assert.notEqual(follow.roles.yong, follow.dm >> 1);
  const book = withLanguage('ko', () => bundleBook({ chart: follow, person: { name: '종격' }, today, targetYear: 2027, tojeong: null }));
  assert.match(book.html, /종격/);
});

// 받침에 맞지 않는 조사를 찾는다: 한자 괄호 뒤 조사와 자주 쓰는 명사 뒤 조사
function josaErrors(text) {
  const errors = [];
  const hasFinal = ch => (ch.charCodeAt(0) - 0xac00) % 28 !== 0;
  for (const [, ch, particle] of text.matchAll(/([가-힣])\([^)가-힣]+\)(이|가|을|를|은|는|과|와)(?=[\s.,·])/g)) {
    const needsFinal = ['이', '을', '은', '과'].includes(particle);
    if (hasFinal(ch) !== needsFinal) errors.push(`${ch}(…)${particle}`);
  }
  const wrong = /(?:^|[\s,·(])(혀|피부|귀|아내|화|수|토|겁재|정재|편재|비|가지)(이|을|은|과)(?=[\s.,])|(?:^|[\s,·(])(입술|힘줄|남편|금|목|눈|정관|편관)(가|를|는|와)(?=[\s.,])/g;
  for (const match of text.matchAll(wrong)) errors.push(match[0].trim());
  return errors;
}

test('운세책과 무료 운세 문장에 받침과 맞지 않는 조사가 없다', async () => {
  const { day, year } = await import('../src/engine/fortune.js');
  const { lifetime } = await import('../src/engine/lifetime.js');
  const people = [
    { name: '홍길동', y: 1990, m: 10, d: 10, calendar: 'solar', gender: 'M', noTime: true },
    { name: '혀', y: 1991, m: 7, d: 21, calendar: 'solar', gender: 'F', timeMode: 'exact', time: '09:15' },
    { name: '수', y: 1960, m: 1, d: 2, calendar: 'solar', gender: 'M', noTime: true },
    { name: '하늘', y: 1985, m: 11, d: 2, calendar: 'solar', gender: 'F', timeMode: 'exact', time: '07:30' },
    { name: '바다', y: 1998, m: 3, d: 8, calendar: 'solar', gender: 'M', timeMode: 'exact', time: '22:10' },
    { name: '나무', y: 1975, m: 4, d: 30, calendar: 'solar', gender: 'F', noTime: true },
  ];
  const strip = html => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ');
  for (const person of people) {
    const book = createFortuneReport({ productId: 'bundle', people: [person], targetYear: 2027, tojeongYear: 2027, privacyConsent: true }, today);
    assert.deepEqual(josaErrors(strip(book.reports.book)), [], person.name);
    withLanguage('ko', () => {
      const c = buildChart(person);
      const texts = [JSON.stringify(lifetime(c, today)), JSON.stringify(year(c, 2027, 'next'))];
      for (let d = 1; d <= 60; d++) texts.push(JSON.stringify(day(c, { y: 2027, m: 1 + Math.floor((d - 1) / 30), d: 1 + ((d - 1) % 28) })));
      assert.deepEqual(josaErrors(texts.join(' ')), [], person.name);
    });
  }
  // 검사기 자체 확인: 실제로 있었던 실수 세 가지를 모두 잡는다.
  assert.deepEqual(josaErrors('혀이 약해지기 화(火)이 뜻하는 남편를 뜻하는'), ['화(…)이', '혀이', '남편를']);
});

test('신년운세 화면은 판매 중인 해에만 운세책 카드를 두고, 상품 화면은 첫 화면에 주문 버튼을 둔다', () => {
  const at = (y, m, d) => createSite({ site: 'https://example.test', assets: {}, now: Date.UTC(y, m - 1, d, 3) });
  const dec = at(2026, 12, 26), jan = at(2027, 1, 2), aug = at(2027, 8, 1);
  assert.match(dec.render('/year/2027/'), /class="year-book"/);
  assert.match(jan.render('/year/2027/'), /class="year-book"/);
  assert.doesNotMatch(dec.render('/year/2026/'), /class="year-book"/);
  assert.doesNotMatch(aug.render('/year/2027/'), /class="year-book"/);
  assert.doesNotMatch(dec.render('/en/year/2027/'), /class="year-book"/);
  const shop = dec.render('/shop/bundle/');
  assert.ok(shop.indexOf('data-head-purchase') < shop.indexOf('id="book-contents"'));
  assert.ok(shop.indexOf('data-purchase-person="a"') < shop.indexOf('data-year-options'));
});
