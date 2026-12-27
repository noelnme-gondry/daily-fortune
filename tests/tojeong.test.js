import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { calculateTojeong, tojeongBirth, tojeongGwae, tojeongNumbers, TojeongInputError } from '../src/domain/tojeong.js';
import { createSite } from '../src/site/render.js';
import { esc } from '../src/site/util.js';
import { tojeongView } from '../src/client/tojeong-view.js';

const birth = { calendar: 'lunar', y: 1976, m: 8, d: 26 };
const source = readFileSync(new URL('../src/content/tojeong-144.json', import.meta.url));
const readings = JSON.parse(source);

const shareOrigin = 'http://127.0.0.1:4176';
const siteForYear = year => createSite({site:shareOrigin,assets:{js:'/app.js',css:'/app.css'},now:Date.UTC(year-1,11,31,15)});

test('토정비결 공유 연도 · 실제 등록 경로, 자료 전환, 연도 변경 안내와 중복 방지', () => {
  const previous = process.env.FORTUNE_PAID_READINGS;
  try {
    for (const paid of [true,false]) {
      process.env.FORTUNE_PAID_READINGS = paid ? '1':'0';
      for (const current of [2026,2027,2028]) {
        const site = siteForYear(current);
        for (const lang of ['ko','en']) for (const year of [2025,2026,2027,2028,2029]) {
          const prefix = lang==='en'?'/en':'';
          const registered = year>=2026 && year<=current+1;
          const archive = registered && paid && year<current;
          const path = prefix+'/tojeong/'+(registered && year!==current?year+'/':'');
          const html = site.renderShare(new URLSearchParams({k:'tojeong',y:year,g:'662'}),lang);
          const cta = html.split('class="share-cta"')[1].split('</section>')[0];
          assert.ok(html.includes(`rel="canonical" href="${shareOrigin}${path}"`),path);
          assert.ok(cta.includes(`href="${path}" data-ga-cta="share_landing"`),path);
          assert.doesNotMatch(cta,/class="card link-card" href="[^"]*\/tojeong\//);
          assert.match(html.match(/class="sc-foot">([^<]+)/)[1],new RegExp(year+'.*(태어난 시각|birth time)'));
          assert.equal(cta.includes('id="share-year-notice"'),!registered||archive);
          if (!registered || archive) {
            assert.match(cta,new RegExp(year+'.*'+current));
            assert.ok(cta.includes(`href="${prefix}/tojeong/"`));
          }
          const landing=site.render(path);
          if (archive) {
            assert.match(cta,/계산 자료|reference/);
            assert.doesNotMatch(landing,/id="tojeong-tool"/);
          } else {
            const active = registered ? year : current;
            assert.ok(landing.includes(`id="tojeong-tool" data-year="${active}"`));
            const nav = landing.match(/<nav class="tojeong-years"[^>]*>(.*?)<\/nav>/s)[1];
            assert.equal(nav.match(/aria-current="page"/g)?.length, 1, path);
            assert.ok(nav.includes(`href="${path}" aria-current="page"`), path);
            if (active < current) {
              const title = landing.match(/<title>(.*?)<\/title>/)[1];
              assert.ok(title.includes(String(active)));
              assert.doesNotMatch(title, /올해|내년|this year|next year/i);
              assert.ok(landing.match(/<h2 class="form-title">(.*?)<\/h2>/)[1].includes(String(active)));
            }
          }
        }
      }
    }
  } finally {
    if (previous===undefined) delete process.env.FORTUNE_PAID_READINGS;
    else process.env.FORTUNE_PAID_READINGS = previous;
  }
});

test('토정비결 공유 제목 · 한영 144괘의 기명과 익명 본문 및 링크 설명이 원문과 같다', () => {
  const site=siteForYear(2026);
  const en=JSON.parse(readFileSync(new URL('../src/content/tojeong-144.en.json',import.meta.url)));
  assert.deepEqual(Object.keys(en),Object.keys(readings));
  for (const lang of ['ko','en']) for (const [g,data] of Object.entries(lang==='en'?en:readings)) {
    const headline=esc(data.chongun.split(/(?<=[.!?])\s+/)[0].trim());
    for (const n of ['','Gina']) {
      const html=site.renderShare(new URLSearchParams({k:'tojeong',g,y:'2027',n}),lang);
      assert.equal(html.match(/<h1 class="sc-title">([^<]+)<\/h1>/)[1],headline,lang+g);
      const desc=html.match(/<meta name="description" content="([^"]+)"/)[1];
      assert.ok(desc.startsWith(headline),lang+g);
      assert.ok(html.includes(`property="og:description" content="${desc}"`));
      if (lang==='en') {
        assert.doesNotMatch(desc,/[가-힣]/);
        assert.ok(html.includes(`class="sc-kicker">${n?'Gina’s':'My'} 2027 Tojeong`));
      }
    }
  }
});

test('토정비결: 공개 예시 212와 당년 대월 예시 811을 재현한다', () => {
  const r = calculateTojeong(birth, 2005);
  assert.equal(r.code, '212');
  assert.deepEqual(r.ganji, { year: '乙酉', month: '乙酉', day: '丙辰' });
  assert.deepEqual(r.values, { age: 30, monthDays: 29, birthDay: 26, taese: 20, wolgeon: 14, iljin: 18 });
  const bigMonth = calculateTojeong({ calendar: 'lunar', y: 1975, m: 7, d: 25 }, 2024);
  assert.equal(bigMonth.code, '811');
  assert.equal(bigMonth.values.monthDays, 30);
});

test('토정비결: 조견표 기준값과 나머지 0은 각각 8·6·3이다', () => {
  assert.deepEqual(tojeongNumbers('甲子'), { taese: 20, wolgeon: 18, iljin: 18 });
  assert.deepEqual(tojeongNumbers('丙午'), { taese: 16, wolgeon: 16, iljin: 14 });
  assert.deepEqual(tojeongNumbers('癸巳'), { taese: 14, wolgeon: 9, iljin: 12 });
  assert.equal(tojeongGwae({ age: 4, monthDays: 30, birthDay: 12, taese: 20, wolgeon: 18, iljin: 18 }).code, '863');
  for (const ganji of [null, '', '甲丑', '가나', '甲子年']) assert.throws(() => tojeongNumbers(ganji), TojeongInputError);
  for (const patch of [{ age: 0 }, { monthDays: 31 }, { birthDay: 31 }, { birthDay: 0 }, { taese: 0 }, { wolgeon: 0 }, { iljin: 0 }, { age: 1.5 }]) {
    assert.throws(() => tojeongGwae({ age: 4, monthDays: 30, birthDay: 12, taese: 20, wolgeon: 18, iljin: 18, ...patch }), TojeongInputError);
  }
});

test('토정비결: 양력·음력 동일 생일은 같은 괘이며 시각·성별은 무관하다', () => {
  const solar = { calendar: 'solar', y: 1976, m: 9, d: 19 };
  assert.deepEqual(calculateTojeong(birth, 2005), calculateTojeong(solar, 2005));
  assert.deepEqual(calculateTojeong({ ...solar, gender: 'M', time: '23:40' }, 2005), calculateTojeong({ ...solar, gender: 'F', time: null }, 2005));
  const edge = calculateTojeong({ calendar: 'solar', y: 2024, m: 1, d: 1 }, 2026);
  assert.equal(edge.birth.lunar.y, 2023);
  assert.equal(edge.values.age, 4);
  assert.deepEqual(edge.period, { start: { y: 2026, m: 2, d: 17 }, end: { y: 2027, m: 2, d: 6 } });
});

test('토정비결: 윤달과 소월의 30일 조정이 결과에 명시된다', () => {
  const leap = calculateTojeong({ calendar: 'lunar', y: 1993, m: 3, d: 1, leap: true }, 2026);
  const regular = calculateTojeong({ calendar: 'lunar', y: 1993, m: 3, d: 1 }, 2026);
  assert.equal(leap.code, regular.code);
  assert.equal(leap.normalizedLeap, true);
  assert.equal(regular.normalizedLeap, false);
  const adjusted = calculateTojeong({ calendar: 'lunar', y: 2004, m: 8, d: 30 }, 2005);
  assert.equal(adjusted.adjustedDay, true);
  assert.equal(adjusted.values.birthDay, 29);
  assert.equal(adjusted.birth.lunar.d, 30);
  assert.ok(tojeongView(adjusted, readings[adjusted.code]).includes('생일 30일을 29일로 계산'));
  assert.ok(tojeongView(leap, readings[leap.code]).includes('윤달 생일을 같은 월의 평달로'));
});

test('토정비결: 없는 날짜·윤달·지원 범위 밖의 연도를 정상 결과로 만들지 않는다', () => {
  for (const p of [null, {}, { ...birth, calendar: 'unknown' }, { ...birth, y: 1929 }, { ...birth, m: 13 }, { ...birth, d: 0 }, { ...birth, y: 2021, m: 4, d: 1, leap: true }, { ...birth, y: 2005, m: 8, d: 30 }, { calendar: 'solar', y: 2026, m: 2, d: 30 }]) {
    assert.throws(() => tojeongBirth(p), TojeongInputError);
  }
  for (const year of [1929, 2050, 2026.5, NaN, '2026', 1975]) assert.throws(() => calculateTojeong(birth, year), TojeongInputError);
  assert.match(calculateTojeong(birth, 2049).code, /^[1-8][1-6][1-3]$/);
});

test('토정비결: MIT 원본 144괘와 1,728개 월별 해설이 손실 없이 포함된다', () => {
  assert.equal(createHash('sha256').update(source).digest('hex'), 'd92d0e984e6a30450a7a7e14191e9fdd425440f2e8c80b91f211d84cf923ccdd');
  assert.equal(Object.keys(readings).length, 144);
  for (let a = 1; a <= 8; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 3; c++) {
    const code = `${a}${b}${c}`, r = readings[code];
    assert.equal(r.code, code);
    assert.ok(r.chongun.length > 40, code);
    assert.equal(Object.keys(r.months).length, 12);
    for (let m = 1; m <= 12; m++) assert.ok(r.months[m].length > 20, `${code} / ${m}월`);
  }
  assert.ok(source.toString().includes('구설'));
  const result = calculateTojeong(birth, 2026), html = tojeongView(result, readings[result.code], '<img src=x onerror=alert(1)>');
  assert.ok(!html.includes('<img src=x'));
  assert.equal((html.match(/data-tojeong-month=/g) || []).length, 12);
  assert.equal((html.match(/role="region"/g) || []).length, 12);
  assert.throws(() => tojeongView(result, { chongun: '누락' }), /누락/);
});

test('토정비결: 공개 진입은 무료 맛보기 계산기와 990원 운세책 안내이며 과거 작괘 자료는 보존된다', () => {
  const site = createSite({ site: 'https://unse.example', assets: {}, now: Date.UTC(2026, 9, 14) });
  assert.match(site.render('/'), /href="\/shop\/bundle\/"/);
  assert.doesNotMatch(site.render('/'), />무료 토정비결<\/a>/);
  assert.equal(site.has('/tojeong/2026/'), false);
  assert.equal(site.redirect('/tojeong/2026/'), '/tojeong/');
  for (const [path, y, ganji] of [['/tojeong/', 2026, '병오(丙午)년'], ['/tojeong/2027/', 2027, '정미(丁未)년']]) {
    const html = site.render(path);
    assert.match(html, new RegExp(`id="tojeong-tool" data-year="${y}" data-preview="1"`));
    assert.ok(html.split('data-tojeong-offer')[1].split('</section>')[0].includes(`href="/shop/bundle/?tojeongYear=${y}"`));
    assert.ok(html.includes(ganji));
    assert.ok(site.sitemap().includes(`https://unse.example${path}`));
  }
  assert.ok(!site.llms().includes('/tojeong/2026/'));
  assert.match(site.llmsFull(), /990원 단건 결제/);
  const next = createSite({ site: 'https://unse.example', assets: {}, now: Date.UTC(2026, 11, 31, 15) });
  assert.ok(next.has('/tojeong/2028/'));
  assert.equal(next.redirect('/tojeong/2027/'), '/tojeong/');
  const archive = next.render('/tojeong/2026/');
  assert.match(archive, /2026년 토정비결 작괘 기준표/);
  assert.doesNotMatch(archive, /id="tojeong-form"/);
});

test('토정비결 공유 카드: 괘 번호와 연도만 담고, 잘못된 값은 거부한다', async () => {
  const { parseShare } = await import('../src/site/pages/share.js');
  const card = parseShare(new URLSearchParams({ k: 'tojeong', n: '서윤', y: '2026', g: '232' }));
  assert.equal(card.big, '232괘');
  assert.equal(card.kicker, '서윤님의 2026년 토정비결');
  assert.equal(card.title, readings['232'].chongun.split(/(?<=[.!?])\s+/)[0]);
  assert.equal(card.tool, '/tojeong/');
  for (const bad of [{ g: '932' }, { g: '171' }, { g: '23' }, { y: '1800' }, { g: '__proto__' }]) {
    assert.equal(parseShare(new URLSearchParams({ k: 'tojeong', y: '2026', g: '232', ...bad })), null, JSON.stringify(bad));
  }
});
