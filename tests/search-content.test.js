import { publishedDay } from '../src/domain/published-day.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createSite } from '../src/site/render.js';
import { EXAMPLE_INPUT, MANSE_BOUNDARIES } from '../src/site/public-examples.js';
import { UNKNOWN_TIME } from '../src/content/calculation-notes.js';
import { READING_GUIDES } from '../src/content/reading-guides.js';
import { SITE } from '../src/content/pages.js';
import { buildChart, day, addDays, isoDate, year, yearMonths, pillarKo, pillarLabel, ttiDay, ttiDayDetails, ttiMonths, ttiYear, ANIMAL_SLUG, solarTerms, fmtDate } from '../src/engine/index.js';
import { withLanguage } from '../src/i18n/runtime.js';
import { siteValue } from '../src/site/copy.js';
import { esc } from '../src/site/util.js';
import { calculateTojeong } from '../src/domain/tojeong.js';

const origin = 'https://makeyourownday-fortune.com';
const site = createSite({ site: origin, assets: { js: '/app.js', css: '/app.css' }, now: Date.UTC(2026, 9, 15, 3) });
const core = ['/today/', '/manseryeok/', '/year/2026/', '/tojeong/2027/', '/about/'];

test('핵심 5개는 초기 HTML·자기 canonical·색인 허용·사이트맵과 일관된 브랜드를 제공한다', () => {
  assert.equal(site.routes.filter((r) => !r.lang).length, 214 + READING_GUIDES.length, '내년 무료 신년운세를 포함한 한국어 경로와 가이드를 제공한다');
  assert.equal(site.routes.filter((r) => r.lang === 'en').length, 214 + READING_GUIDES.length, '각 경로에 대응하는 영어판을 제공한다');
  for (const path of core) {
    const html = site.render(path);
    assert.ok(html.includes(`<link rel="canonical" href="${origin}${path}">`));
    assert.ok(html.includes('content="index,follow'));
    assert.ok(site.sitemap().includes(`<loc>${origin}${path}</loc>`));
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
    assert.equal(graph.find((n) => n['@type'] === 'Organization').name, SITE.name);
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
    assert.doesNotMatch(html, /자녀운과 말년운의 정확도만|undefined|NaN/);
  }
});

test('공개 가상 사례의 원국·연간·월별 값은 분야별 점수 기준을 맞춘 엔진 기준값을 유지한다', () => {
  const c = buildChart({ ...EXAMPLE_INPUT }), r = year(c, 2027, 'next');
  assert.deepEqual(c.cols.map(pillarKo), ['경오', '신사', '임오', '정미']);
  assert.deepEqual(c.counts, [0, 4, 1, 2, 1]);
  assert.equal(r.overall.score, 58);
  assert.deepEqual(r.cats.map((c) => c.score), [59, 59, 72, 36, 60, 63, 47]);
  assert.deepEqual(yearMonths(c, 2027).map((m) => m.score), [45, 66, 63, 42, 46, 39, 56, 57, 65, 51, 79, 75]);
  const mhtml = site.render('/manseryeok/'), yhtml = createSite({ site: origin, assets: {}, now: Date.UTC(2027, 0, 2) }).render('/year/2027/');
  for (const p of c.cols) assert.ok(mhtml.includes(`<td>${pillarLabel(p)}</td>`));
  for (const m of yearMonths(c, 2027)) assert.ok(yhtml.includes(`<th scope="row">${m.m}월</th><td>${pillarLabel(m.pillar)}</td><td>${m.score}점</td>`));
  assert.ok(yhtml.includes(`<b data-example-overall>${r.overall.score}점</b>`));
  for (const html of [mhtml, yhtml]) {
    assert.match(html, /가상의 입력이며 실존 인물이나 이용자의 저장 정보가 아닙니다/);
    for (const heading of ['입력 예시', '실제 계산 결과', '읽는 방법', '해석의 한계']) assert.ok(html.includes(`<h3>${heading}</h3>`));
    assert.match(html, /href="#tool" data-ga-cta="public_example"/);
  }
});

test('만세력 경계 사례는 두 입력의 엔진값과 달라진 모든 기둥을 KR/EN 초기 HTML에 표시한다', () => {
  const golden = [
    [['기사', '정축', '경자', '신사'], ['경오', '무인', '경자', '임오']],
    [['기묘', '병자', '정사', '신해'], ['기묘', '병자', '무오', '임자']],
  ];
  for (const lang of ['ko', 'en']) withLanguage(lang, () => {
    const html = site.render(`${lang === 'en' ? '/en' : ''}/manseryeok/`);
    MANSE_BOUNDARIES.forEach(({ id, input, times }, n) => {
      const charts = times.map((time) => buildChart({ ...input, time }));
      assert.deepEqual(charts.map((c) => c.cols.map(pillarKo)), golden[n]);
      const section = html.match(new RegExp(`<section[^>]*data-boundary="${id}"[\\s\\S]*?</section>`))[0];
      charts[0].cols.forEach((p, i) => {
        const q = charts[1].cols[i], changed = p.s !== q.s || p.b !== q.b;
        assert.ok(section.includes(`<td>${pillarLabel(p)}</td><td>${pillarLabel(q)}</td>`));
        assert.equal((section.match(/data-changed="true"/g) || []).length, n === 0 ? 3 : 2);
        assert.ok(section.includes(`data-changed="${changed}"`));
      });
      for (const time of times) assert.ok(section.includes(time));
      assert.ok(section.includes(`aria-describedby="example-${id}-hint"`));
    });
    assert.ok(html.includes(`href="${lang === 'en' ? '/en' : ''}/about/#birth-rules"`));
    assert.match(html, lang === 'en' ? /do not move the birth date forward/ : /날짜를 다음 날로 바꾸지 않습니다/);
  });
});

test('월별 비교의 점수·십신·강점·해설은 올해와 보존 연도의 기존 월별 결과에서 나온다', () => {
  for (const currentYear of [2026, 2027]) {
    const s = createSite({ site: origin, assets: {}, now: Date.UTC(currentYear, 9, 15, 3) });
    for (const y of s.ctx.years.filter(y => y <= currentYear)) for (const lang of ['ko', 'en']) withLanguage(lang, () => {
      const prefix = lang === 'en' ? '/en' : '', points = lang === 'en' ? ' points' : '점';
      const html = s.render(`${prefix}/year/${y}/`);
      const months = yearMonths(buildChart({ ...EXAMPLE_INPUT }), y).filter((m) => [5, 11].includes(m.m));
      assert.equal((html.match(/data-example-month=/g) || []).length, 2);
      for (const m of months) {
        const section = html.match(new RegExp(`<section[^>]*data-example-month="${m.m}"[\\s\\S]*?</section>`))[0];
        assert.ok(section.includes(m.pillarText));
        assert.ok(section.includes(`data-month-score>${m.score}${points}</b>`));
        assert.ok(section.includes(`data-month-best>${m.best.name} ${m.best.score}${points}</b>`));
        assert.ok(section.includes(`<p data-month-explanation>${esc(m.text)}</p>`));
        for (const tg of [m.tgS, m.tgB]) assert.ok(section.includes(`>${siteValue(tg)}</a>`));
        for (const [, href] of section.matchAll(/href="([^"]+)"/g)) {
          assert.ok(href.startsWith(`${prefix}/saju/sipsin/`));
          assert.ok(s.routes.some((r) => r.path === href), href);
        }
        if (lang === 'en') assert.doesNotMatch(section, /[가-힣]/);
      }
      assert.match(html, lang === 'en' ? /not everyone’s best or worst months/ : /모든 사람의 최고·최저 월을 뜻하지 않습니다/);
    });
  }
});

test('시간 미상은 시주를 제외하며 전체 점수가 달라짐을 설명한다', () => {
  const c = buildChart({ ...EXAMPLE_INPUT, time: null });
  assert.equal(c.pillars.hour, null);
  assert.equal(c.cols.length, 3);
  assert.deepEqual(c.counts, [0, 3, 0, 2, 1]);
  assert.equal(year(c, 2027).overall.score, 62);
  for (const path of ['/manseryeok/', '/year/2026/', '/about/']) {
    assert.ok(site.render(path).includes(UNKNOWN_TIME.summary));
    assert.ok(site.render(path).includes(UNKNOWN_TIME.boundary));
  }
  // 절입 당일의 정오 대체값이 실제 오전 출생을 확정해 주지 않는다는 회귀 사례.
  const input = { ...EXAMPLE_INPUT, m: 2, d: 4 };
  const before = buildChart({ ...input, time: '10:30' });
  const unknown = buildChart({ ...input, time: null });
  assert.notDeepEqual(before.pillars.year, unknown.pillars.year);
});

test('오늘·내일의 공개 예시는 해당 날짜의 실제 개인 운세와 같고 한국 날짜 경계를 따른다', () => {
  const beforeMidnight = Date.UTC(2026, 11, 31, 14, 59);
  for (const now of [beforeMidnight, beforeMidnight + 60_000]) {
    const s = createSite({ site: origin, assets: {}, now });
    for (const lang of ['ko', 'en']) {
      withLanguage(lang, () => {
        const c = buildChart({ ...EXAMPLE_INPUT });
        for (const mode of ['today', 'tomorrow']) {
          const date = mode === 'today' ? s.ctx.today : addDays(s.ctx.today, 1);
          const result = day(c, date, mode);
          const stories = lang === 'ko' && publishedDay(c, result, mode);
          const path = `${lang === 'en' ? '/en' : ''}/${mode}/`;
          const html = s.render(path);
          assert.ok(html.includes(`data-example-date="${isoDate(date)}"`), path);
          assert.ok(html.includes(`<b data-example-overall>${result.overall.score}${lang === 'en' ? ' points' : '점'}</b>`), path);
          const previousDate = addDays(date, -1), previous = day(c, previousDate);
          assert.ok(html.includes(`<time datetime="${isoDate(previousDate)}">${isoDate(previousDate)}</time>`), path);
          for (const cat of result.cats) {
            const before = previous.cats.find(item => item.key === cat.key).score;
            const points = lang === 'en' ? ' points' : '점', delta = cat.score - before;
            assert.ok(html.includes(`<tr data-day-area="${cat.key}"><th scope="row">${esc(cat.name)}</th><td>${before}${points}</td><td>${cat.score}${points}</td><td>${delta > 0 ? '+' : ''}${delta}${points}</td></tr>`), path);
            const story = stories && stories[result.cats.indexOf(cat)];
            const expected = story ? [story.headline, story.reason, story.scene, story.action, story.why, story.change] : [cat.reading.basis, cat.reading.change, cat.reading.action];
            for (const text of expected.filter(Boolean)) assert.ok(html.includes(esc(text)), path);
          }
          assert.equal((html.match(/data-day-reading=/g) || []).length, 7);
          assert.ok(html.includes('aria-describedby="example-day-hint"'));
          assert.match(html, lang === 'en' ? /not a growth rate or a probability/ : /증가율이나 성공 확률이 아닙니다/);
          assert.ok(html.includes(result.overall.text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')), path);
          assert.ok(html.includes('href="#public-example"'), path);
          assert.ok(html.includes('href="#tool" data-ga-cta="public_example"'), path);
          assert.ok(html.includes(lang === 'en' ? 'Scores are neither success probabilities' : '점수는 성공 확률이나 예측 정확도가 아닙니다'), path);
          assert.ok(html.indexOf('id="public-example"') < html.indexOf('class="partner-ad"'), path);
        }
      });
    }
  }
});

test('공개 예시와 설명 뒤에 수동 AdSense와 공통 배너를 배치한다', () => {
  const keys = ['ADSENSE_CLIENT', 'ADSENSE_SLOT_INLINE', 'ADSENSE_SLOT_BOTTOM'];
  const previous = keys.map((key) => process.env[key]);
  try {
    process.env.ADSENSE_CLIENT = 'ca-pub-test';
    process.env.ADSENSE_SLOT_INLINE = 'inline-test';
    process.env.ADSENSE_SLOT_BOTTOM = 'bottom-test';
    const s = createSite({ site: origin, assets: {}, now: Date.UTC(2026, 9, 15, 3) });
    for (const path of ['/manseryeok/', '/year/2026/']) {
      const html = s.render(path);
      const tool = html.indexOf('id="tool"'), inline = html.indexOf('class="ad ad-inline"');
      const info = html.indexOf('class="info-panels"'), bottom = html.indexOf('class="ad ad-bottom"');
      const common = html.indexOf('class="partner-ad"'), example = html.indexOf('id="public-example"');
      assert.ok(tool < info && info < example && example < inline && inline < bottom && bottom < common);
    }
  } finally {
    keys.forEach((key, i) => { if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i]; });
  }
});

test('연간 네 기능의 제목·설명은 다르고 비교표는 같은 연도의 실제 라우트를 연결한다', () => {
  for (const y of [2026, 2027]) {
    const paths = [...(y <= site.ctx.today.y ? [`/year/${y}/`] : []), y === 2026 ? '/tojeong/' : `/tojeong/${y}/`, `/tti/${y}/`, `/manseryeok/${y}/`];
    assert.equal(new Set(paths.map((p) => site.page(p).title)).size, paths.length);
    assert.equal(new Set(paths.map((p) => site.page(p).description)).size, paths.length);
    for (const path of paths) {
      const html = site.render(path);
      assert.match(html, /신년운세·토정비결·띠별 운세·만세력의 차이/);
      for (const other of paths.filter((p) => p !== path)) assert.ok(html.includes(`href="${other}"`));
      for (const anchor of ['tojeong', 'limits']) {
        assert.ok(html.includes(`href="/about/#${anchor}"`));
        assert.ok(site.render('/about/').includes(`id="${anchor}"`));
      }
    }
  }
});

test('GA 설정은 공유 페이지와 referrer의 이름·개인 결과를 제거하고 표준 캠페인만 유지한다', () => {
  const previous = process.env.GA_MEASUREMENT_ID;
  process.env.GA_MEASUREMENT_ID = 'G-SEARCHTEST';
  try {
    const s = createSite({ site: origin, assets: {}, now: Date.UTC(2026, 9, 15, 3) });
    const html = s.renderShare(new URLSearchParams({ k: 'rank', n: '가상비밀', s: '67.1', r: '95445', w: '1', t: 'B' }));
    const script = html.match(/<script>(window.dataLayer=.*?)<\/script>/s)[1];
    const context = { window: {}, location: { href: `${origin}/share/?n=가상비밀&s=67.1&utm_birth=19900517&utm_source=test#14:30` }, document: { title: '가상비밀님의 결과', referrer: `${origin}/share/?n=가상비밀&s=67.1` }, URL, URLSearchParams };
    context.window = context;
    vm.runInNewContext(script, context);
    const config = context.dataLayer.find((a) => a[0] === 'config')[2];
    assert.equal(config.page_location, `${origin}/share/?utm_source=test`);
    assert.equal(config.page_referrer, `${origin}/share/`);
    assert.doesNotMatch(JSON.stringify(config), /가상비밀|67\.1|19900517|14:30/);
  } finally {
    if (previous === undefined) delete process.env.GA_MEASUREMENT_ID;
    else process.env.GA_MEASUREMENT_ID = previous;
  }
});

test('네이버 노출 상위 13개 페이지는 초기 HTML에서 검색 목적에 맞는 공개 답을 제공한다', () => {
  const targets = [
    ['/saju/sipsin/pyeonjae/', /편재와 정재의 차이[\s\S]*?무\(戊\) · 진\(辰\)[\s\S]*?기\(己\) · 미\(未\)/],
    ['/', /href="\/manseryeok\/">무료 사주팔자 보기/],
    ['/tti/samjae/', /삼재는 언제 바뀌나요[\s\S]*?입춘 직전[\s\S]*?입춘부터/],
    ['/saju/ohaeng/wood/', /목이 없는 사주인지[\s\S]*?<th scope="row">14:30<\/th><td>庚午 · 辛巳 · 壬午 · 丁未<\/td><td>0<\/td><td>未 → 乙<\/td>[\s\S]*?<th scope="row">15:30<\/th><td>庚午 · 辛巳 · 壬午 · 戊申<\/td><td>0<\/td><td>없음<\/td>/],
    ['/tti/2027/monkey/', /<details open><summary>출생 연도별 점수와 월별 흐름 비교[\s\S]*?월별 최고점[\s\S]*?월별 최저점[\s\S]*?1992/],
    ['/tti/tomorrow/snake/', /뱀띠 오늘·내일 운세 비교/],
    ['/tojeong/', /음력 1월 풀이까지 무료입니다/],
    ['/year/2027/', /2026년과 2027년 띠별 운세 점수 비교/],
    ['/tti/tomorrow/horse/', /말띠 오늘·내일 운세 비교/],
    ['/tti/2027/', /요약 · 월별 관계[\s\S]*?충·형·원진/],
    ['/saju/sipsin/pyeongwan/', /편관과 정관의 차이[\s\S]*?경\(庚\) · 신\(申\)[\s\S]*?신\(辛\) · 유\(酉\)/],
    ['/year/2026/', /href="\/year\/2027\/">2027년 무료 신년운세 · 12띠 비교/],
    ['/tti/tomorrow/tiger/', /호랑이띠 오늘·내일 운세 비교/],
  ];
  for (const [path, answer] of targets) {
    const html = site.render(path);
    assert.match(html, answer, path);
    assert.ok(html.includes(`<link rel="canonical" href="${origin}${path}">`), path);
    assert.ok(site.sitemap().includes(`<loc>${origin}${path}</loc>`), path);
  }
  assert.match(site.render('/tti/today/rat/'), /쥐띠 오늘·내일 운세 비교/);
  assert.match(site.render('/saju/sinsal/hongran/'), /쥐띠 사주에서 홍란과 천희를 찾는 예/);
});

function annualFaq(html) {
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
  const faq = graph.find(node => node['@type'] === 'FAQPage').mainEntity;
  for (const { name, acceptedAnswer } of faq) {
    assert.ok(html.includes(`<h3>${esc(name)}</h3>`));
    assert.ok(html.includes(`>${esc(acceptedAnswer.text)}</p>`));
  }
  return faq;
}

test('띠별 월지 관계 목록은 월별 점수 순위와 구분하고 한영 표·요약·FAQ에 같은 달을 표시한다', () => {
  for (const prefix of ['', '/en']) for (const y of [2026, 2027]) {
    const index = site.render(`${prefix}/tti/${y}/`);
    const rule = prefix ? /month branch.*monthly score rankings/i : /월지.*월별 종합 점수 순위/;
    assert.match(index.match(/<p class="hint" data-month-relations>(.*?)<\/p>/s)?.[1] ?? '', rule);
    const rows = index.match(/<table class="grid-table zodiac-year-table">.*?<tbody>(.*?)<\/tbody>/s)[1].match(/<tr>.*?<\/tr>/gs);
    for (const [sign, slug] of ANIMAL_SLUG.entries()) {
      const html = site.render(`${prefix}/tti/${y}/${slug}/`);
      const summary = html.match(/<table class="facts">.*?<\/table>/s)[0];
      const faq = annualFaq(html).find(q => /월지|month branch/i.test(q.name));
      assert.ok(faq, slug);
      assert.match(faq.acceptedAnswer.text, rule);
      assert.doesNotMatch(summary + faq.name + faq.acceptedAnswer.text, /일이 잘 풀립니다\.|which months score favorably|>좋은 달<|>조심할 달<|>Favorable months</i);
      const result = ttiYear(sign, y);
      for (const months of [result.goodMonths, result.cautionMonths]) {
        const label = months.map(m => prefix ? `Month ${m}` : `${m}월`).join(' · ');
        for (const text of [rows[sign], summary, faq.acceptedAnswer.text]) assert.ok(text.includes(label), slug + ' ' + label);
      }
    }
  }
});

test('띠별 삼재 FAQ와 JSON-LD는 한영 첫해·중간·마지막과 비해당을 한 번씩 설명한다', () => {
  const next = createSite({ site: origin, assets: {}, now: Date.UTC(2027, 10, 1) });
  for (const prefix of ['', '/en']) for (const y of [2026, 2027, 2028]) {
    let matches = 0;
    for (const [sign, slug] of ANIMAL_SLUG.entries()) {
      const html = next.render(`${prefix}/tti/${y}/${slug}/`);
      const faq = annualFaq(html).find(q => /삼재|Samjae/.test(q.name));
      const answer = faq.acceptedAnswer.text;
      const stage = ttiYear(sign, y).samjae;
      assert.doesNotMatch(answer, /\. [a-z]|: (?:Entering|Middle|Leaving)|입니다\. 삼재/);
      if (!stage) {
        assert.match(answer, prefix ? /^No\. .*next Samjae/ : /^아니요\. .*다음 삼재/);
        assert.equal(answer.match(/\d{4}/g).length, 3);
        continue;
      }
      matches++;
      assert.equal(stage.idx, (y - 2025) % 3);
      assert.ok(answer.includes(prefix ? ['first year', 'second year', 'final year'][stage.idx] : stage.name));
      assert.equal(answer.match(/Samjae|들삼재|눌삼재|날삼재/g).length, 1);
    }
    assert.equal(matches, 3);
  }
});

test('띠 상세 비교는 연말의 오늘·내일과 연생별 월별 최고점·최저점을 엔진과 맞춘다', () => {
  const atYearEnd = createSite({ site: origin, assets: {}, now: Date.UTC(2026, 11, 31, 3) });
  const today = { y: 2026, m: 12, d: 31 }, tomorrow = addDays(today, 1);
  const paths = [[5, '/tti/tomorrow/snake/'], [6, '/tti/tomorrow/horse/'], [2, '/tti/tomorrow/tiger/'], [0, '/tti/today/rat/']];
  for (const [sign, path] of paths) {
    const html = atYearEnd.render(path);
    const comparison = html.match(/<table class="facts"><caption>[^<]+오늘·내일 운세 비교<\/caption>(.*?)<\/table>/s)[1];
    for (const date of [today, tomorrow]) {
      assert.ok(comparison.includes(`<th scope="row">${fmtDate(date)}</th><td>종합 ${ttiDay(sign, date).score}점`));
    }
  }
  const birthYear = 1992;
  const months = ttiMonths(8, 2027, birthYear);
  const html = site.render('/tti/2027/monkey/');
  const row = html.match(new RegExp(`<tr><th scope="row">${birthYear}</th>.*?</tr>`))[0];
  for (const fn of [Math.max, Math.min]) {
    const score = fn(...months.map(month => month.score));
    const label = months.filter(month => month.score === score).map(month => `${month.m}월`).join(' · ');
    assert.ok(row.includes(`<td>${label} (${score})</td>`));
  }
  const january = createSite({ site: origin, assets: {}, now: Date.UTC(2027, 0, 5, 3) });
  const term = solarTerms(2027).find(t => t.name === '입춘');
  assert.ok(january.render('/tti/samjae/').includes(`${fmtDate(term.date)} ${term.time} (한국 표준시)`));
});

test('토정비결 맛보기는 폼과 구조화 데이터에 같은 무료 범위를 표시한다', () => {
  const html = site.render('/tojeong/');
  assert.match(html, /id="tojeong-tool"[^>]*data-preview="1"/);
  assert.doesNotMatch(html, /모든 해설을 무료|모든 해설을 볼 수 있습니다|음력 1~12월의 기회와 주의할 점/);
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
  assert.match(graph.find(node => node['@type'] === 'WebApplication').description, /음력 1월 풀이를 무료/);
  const [{ acceptedAnswer }] = graph.find(node => node['@type'] === 'FAQPage').mainEntity;
  assert.match(acceptedAnswer.text, /음력 2~12월은 990원 운세책/);
});

test('홈의 무료 신년운세 링크에서 계산과 띠·토정비결 연간 자료로 이어진다', () => {
  for (const [prefix, label] of [['', '2027년 무료 신년운세'], ['/en', 'Free 2027 New Year Fortune']]) {
    assert.ok(site.render(prefix + '/').includes('<a href="' + prefix + '/year/2027/">' + label));
    const next = site.render(prefix + '/year/2027/');
    for (const target of ['/year/2026/', '/tti/2027/monkey/', '/tojeong/2027/']) {
      assert.ok(next.includes('href="' + prefix + target + '"'), target);
    }
  }
  const term = solarTerms(2026).find(t => t.name === '입춘');
  assert.ok(site.render('/year/2026/').includes(fmtDate(term.date) + ' ' + term.time + ' 입춘'));
  assert.match(site.render('/tti/2027/'), /양력 각 달 15일의 절기 기준 월지/);
  assert.match(site.render('/tti/2027/monkey/'), /같은 폭의 보정/);
});

test('띠별 점수의 변화 이유와 사주 계산 사례는 엔진값을 초기 HTML에 공개한다', () => {
  const date = site.ctx.today, tomorrow = addDays(date, 1);
  const today = ttiDayDetails(6, date), next = ttiDayDetails(6, tomorrow);
  const deltas = next.map((factor, index) => Number((factor.value - today[index].value).toFixed(2)));
  const largest = Math.max(...deltas.map(Math.abs));
  const note = site.render('/tti/tomorrow/horse/').match(/data-zodiac-day-change>(.*?)<\/p>/)[1];
  assert.ok(largest && deltas.filter(delta => Math.abs(delta) === largest).every(delta => note.includes((delta > 0 ? '+' : '') + delta + '점')));
  const example = calculateTojeong(EXAMPLE_INPUT, 2026);
  assert.ok(site.render('/tojeong/').includes(example.code + '괘가 나옵니다.'));
  assert.match(site.render('/saju/sipsin/pyeonjae/'), /겉에 안 보이는 편재[\s\S]*?병\(丙\)이 보이고/);
  assert.match(site.render('/saju/sipsin/pyeongwan/'), /겉에 안 보이는 편관[\s\S]*?무\(戊\)이 보이고/);
  assert.match(site.render('/saju/sinsal/hongran/'), /癸卯 · 천희[\s\S]*?己酉 · 홍란/);
});
