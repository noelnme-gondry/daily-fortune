import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { januarySite } from './helpers/january.js';
import { ANIMAL_SLUG, buildChart, year, ttiCompat } from '../src/engine/index.js';
import { parseShare } from '../src/site/pages/share.js';
import { editionIds } from '../src/content/editions.js';

const january = januarySite();
const off = januarySite({ paid: false });
const july = januarySite({ at: '2027-07-01T00:00:00+09:00' });

test('열두 띠의 다음 해 비교와 실제 판매 연도를 양쪽 언어에서 구분한다', () => {
  for (const [app, sale] of [[january, 2027], [july, 2028], [off, null]]) {
    for (const prefix of ['', '/en']) for (const sign of ANIMAL_SLUG) {
      const body = app.render(`${prefix}/tti/2028/${sign}/`);
      const action = body.match(/class="cta zodiac-annual-links">(.+?)<\/p>/)[1];
      assert.ok(action.includes(`href="${prefix}/year/2028/"`));
      assert.match(action, /2028년 띠별 비교 무료|12 signs for 2028 for free/);
      assert.ok(!body.includes('data-cohort-personal'));
      assert.doesNotMatch(action, /shop|990/);
      assert.ok(body.indexOf(action) < body.indexOf('id="tti-cohort"'));
      const paid = body.match(/class="cta zodiac-book-link">(.+?)<\/p>/)?.[1];
      if (!sale) assert.equal(paid, undefined);
      else {
        assert.ok(body.indexOf(paid) > body.indexOf('data-month-relations'));
        const book = paid.split(`href="${prefix}/shop/bundle/">`)[1];
        assert.ok(book.startsWith(String(sale)), action);
        assert.match(book, /990/);
      }
    }
  }
});

test('검색과 홈의 연도별 대표 경로, 무료 범위, PDF 가격은 같은 연도를 가리킨다', () => {
  const site = january.ctx.site;
  const sitemap = january.sitemap();
  for (const prefix of ['', '/en']) for (const path of ['/year/', '/year/2027/', '/year/2028/', '/shop/bundle/', '/tti/2028/horse/']) {
    const url = site + prefix + path;
    const html = january.render(prefix + path);
    assert.ok(html.includes(`rel="canonical" href="${url}"`), path);
    assert.ok(html.includes(`property="og:url" content="${url}"`), path);
    assert.ok(html.includes('name="robots" content="index,follow'), path);
    assert.ok(sitemap.includes(`<loc>${url}</loc>`), path);
    const image = new URL(html.match(/property="og:image" content="(.*?)"/)[1]);
    assert.equal(image.origin, site);
    assert.ok(existsSync(new URL('../public' + image.pathname, import.meta.url)), image.href);
    assert.match(html, /<title>[^<]+<\/title>/);
    assert.match(html, /name="description" content="[^"]+"/);
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, path);
  }
  const annual = january.page('/year/2027/');
  for (const text of [annual.title, annual.description]) {
    assert.match(text, /2027년/);
    assert.match(text, /무료/);
    assert.match(text, /PDF.*990원/);
  }
  assert.match(january.page('/year/2028/').title, /12띠/);
  assert.match(january.page('/shop/bundle/').title, /2027.*990원/);
  assert.match(january.page('/en/shop/bundle/').title, /2027/);
  assert.doesNotMatch(january.render('/en/'), /next year’s (?:annual reading|fortune)/);
  assert.match(july.page('/en/shop/bundle/').title, /2028/);
  assert.doesNotMatch(july.page('/year/2027/').description, /990원/);
  assert.doesNotMatch(off.page('/year/2027/').description, /990원/);
});

test('홈과 연도 목록은 올해 무료 풀이를 먼저 열고 토정비결 판매 설정을 따른다', () => {
  for (const app of [january, july, off, januarySite({ questions: false })]) for (const prefix of ['', '/en']) {
    const home = app.render(prefix + '/').split('class="m-lead"')[1].split('class="m-signs"')[0];
    assert.ok(home.includes(`href="${prefix}/year/2027/"`));
    assert.ok(home.includes(`href="${prefix}/today/"`));
    assert.doesNotMatch(home, /500원/);
    const list = app.render(prefix + '/year/').split('class="cards">')[1].split('</p>')[0];
    assert.deepEqual([...list.matchAll(/href="([^"]*\/year\/\d+\/)"/g)].map(m => m[1]),
      [2027,2028,2026].map(y => `${prefix}/year/${y}/`));
    if (app === off) assert.doesNotMatch(list, /990/);
    else {
      assert.match(list, /음력 1월 풀이까지 무료|lunar month 1 are free/);
      assert.match(list, /2~12월은 990원|2–12.*KRW 990/);
    }
  }
});

test('상품 선택은 한 권과 두 종류의 두 사람 주문을 실제 주문 경로에 연결한다', () => {
  const shop = january.page('/shop/').body;
  const choices = shop.split('class="catalog-paths"')[1].split('class="print-index"')[0];
  assert.match(shop, /<details class="print-prices">/);
  for (const path of ['/shop/bundle/', '/compatibility/', ...editionIds.map(id => `/shop/${id}/`)]) {
    assert.ok(choices.includes(`href="${path}"`), path);
    assert.ok(january.has(path));
  }
  assert.match(choices, /두 사람 합계 990원/);
  assert.match(choices, /구매한 브라우저의 보관함.*?href="\/shop\/bundle\/#family".*?두 권 합계 1,980원/s);
  assert.ok(!off.page('/shop/').body.includes('catalog-paths'));
  assert.match(off.page('/shop/').body, /두 권 합계 1,980원/);
  for (const app of [january, off]) assert.match(app.page('/en/shop/').body, /KRW 990.*KRW 1,980/);
});

test('띠 공유는 점수와 이름을 받지 않고 두 띠로만 다시 계산하며 사주 궁합 결제로 보내지 않는다', () => {
  for (const a of ANIMAL_SLUG) for (const b of ANIMAL_SLUG) {
    const match = parseShare(new URLSearchParams({ k: 'zodiac', a, b, s: '1', n: 'other' }));
    assert.equal(match.name, '');
    assert.equal(match.big, ttiCompat(ANIMAL_SLUG.indexOf(a), ANIMAL_SLUG.indexOf(b)).score + '점');
    assert.equal(match.tool, '/tti/compatibility/');
  }
  for (const search of ['k=zodiac&a=rat', 'k=zodiac&a=rat&b=bad', 'k=zodiac&a=rat&b=horse&a=dog','k=constructor']) {
    assert.equal(parseShare(new URLSearchParams(search)), null);
  }
  const q = new URLSearchParams({ k: 'zodiac', a: 'horse', b: 'rat', n: 'unexpected', birth: '1999-04-05', pdf: 'sensitive' });
  for (const lang of ['ko', 'en']) {
    const html = january.renderShare(q, lang);
    assert.doesNotMatch(html, /unexpected|1999-04-05|sensitive/);
    assert.match(html, /noindex,follow/);
    assert.ok(html.includes(`href="${lang === 'en' ? '/en' : ''}/tti/compatibility/" data-ga-cta="share_landing"`));
    assert.ok(html.includes(lang === 'en' ? 'Try our signs' : '우리 띠로 다시 보기'));
  }
});

test('연간 공유는 직접 계산이 가능한 해에만 생일로 좋은 달 찾기를 제안한다', () => {
  const r = year(buildChart({ y: 1995, m: 9, d: 2, gender: 'F' }), 2027).overall;
  const result = (y, lang) => january.renderShare(new URLSearchParams({ k: 'year', s: String(r.score), h: r.headline, y }), lang).split('class="share-cta"')[1];
  assert.match(result('2027', 'ko'), /href="\/year\/2027\/" data-ga-cta="share_landing">내 생일로 가장 좋은 달 찾기/);
  assert.match(result('2027', 'en'), /href="\/en\/year\/2027\/" data-ga-cta="share_landing">Find my best month by birth date/);
  assert.match(result('2028', 'ko'), /열두 띠 무료로 비교하기/);
  assert.match(result('2031', 'ko'), /href="\/year\/" data-ga-cta="share_landing"/);
});

test('한국 시각의 자정과 해를 넘겨도 입력 화면에 실제 풀이 기간이 표시된다', () => {
  const app = januarySite({ at: '2026-12-31T14:59:00Z' });
  const period = path => app.render(path).match(/class="eyebrow myod-only reading-period">([^<]+)</)?.[1];
  assert.equal(period('/today/'), '2026년 12월 31일 (목)');
  assert.equal(period('/tomorrow/'), '2027년 1월 1일 (금)');
  assert.equal(period('/en/tomorrow/'), '2027-01-01 (Fri)');
  assert.equal(period('/week/'), '2026/12/28 – 2027/1/3');
  assert.equal(period('/month/'), '2026년 12월');
  assert.match(period('/year/2026/'), /말띠 해/);
  assert.match(period('/en/year/2026/'), /Year of the Horse/i);
  assert.match(january.render('/en/year/'), /href="\/en\/year\/2027\/"><img [^>]*\/zodiac\/sheep\.webp/);
});

test('구매 보관함과 주문 결과에서는 페이지 공유 동작을 제공하지 않는다', () => {
  for (const prefix of ['', '/en']) {
    for (const path of ['/shop/orders/', '/shop/result/']) {
      assert.doesNotMatch(january.render(prefix + path), /data-share-page/);
    }
    assert.match(january.render(prefix + '/shop/'), /data-share-page/);
  }
});
