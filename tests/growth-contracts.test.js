import test from 'node:test';
import assert from 'node:assert/strict';
import { createSite } from '../src/site/render.js';
import { contentModified } from '../src/site/content-revisions.js';
import { toolNavigation, nextTools } from '../src/site/tool-navigation.js';
import { withLanguage } from '../src/i18n/runtime.js';
import { AD_POSITION_EXPERIMENT, assignAdVariant } from '../src/domain/ad-experiment.js';
import { ttiDay, ttiYear } from '../src/engine/tti.js';
import { ANIMAL_SLUG } from '../src/engine/core.js';

const site = now => createSite({ site: 'https://makeyourownday-fortune.com', assets: { css: '/a.css', js: '/a.js' }, now: new Date(now).getTime() });
test('내일 운세와 내년 무료 신년운세가 공개 HTML에 비교 점수와 12띠 상세를 제공한다', () => {
  const app = site('2026-12-31T23:59:00+09:00');
  const today = { y: 2026, m: 12, d: 31 };
  const tomorrow = { y: 2027, m: 1, d: 1 };
  for (const prefix of ['', '/en']) {
    const day = app.render(`${prefix}/tomorrow/`);
    const year = app.render(`${prefix}/year/2027/`);
    const homeIntro = app.render(`${prefix}/`).match(/<div class="home-intro">.*?<\/div>/s)?.[0];
    assert.ok(homeIntro?.includes(`href="${prefix}/manseryeok/"`));
    assert.ok(day.includes('href="#tomorrow-zodiac-comparison"'));
    assert.ok(year.includes(`rel="canonical" href="https://makeyourownday-fortune.com${prefix}/year/2027/"`));
    assert.ok(year.includes('hreflang="en" href="https://makeyourownday-fortune.com/en/year/2027/"'));
    assert.ok(app.sitemap().includes(`<loc>https://makeyourownday-fortune.com${prefix}/year/2027/</loc>`));
    assert.ok(app.render(`${prefix}/year/`).includes(`href="${prefix}/year/2027/"`));
    for (const [sign, slug] of ANIMAL_SLUG.entries()) {
      for (const [html, path, from, to] of [
        [day, `/tti/tomorrow/${slug}/`, ttiDay(sign, today).score, ttiDay(sign, tomorrow).score],
        [year, `/tti/2027/${slug}/`, ttiYear(sign, 2026).score, ttiYear(sign, 2027).score],
      ]) {
        const diff = to - from;
        const [row] = (html.split(`<tr><th scope="row"><a href="${prefix}${path}">`)[1] || '').split('</tr>');
        assert.ok(row.endsWith(`</th><td>${from}</td><td>${to}</td><td>${diff > 0 ? '+' : ''}${diff}</td>`), path);
        assert.ok(app.has(`${prefix}${path}`), path);
      }
    }
  }
});
test('새해에도 기존 54개 연도 경로·자기 canonical·양언어 연결·사이트맵을 보존한다', () => {
  const before = site('2026-12-31T23:59:00+09:00'), after = site('2027-01-01T00:01:00+09:00');
  for (const prefix of ['', '/en']) {
    const path = `${prefix}/year/2027/`;
    assert.equal(before.page(path).modified, '2026-12-07');
    assert.equal(after.page(path).modified, '2027-01-01');
    assert.ok(after.sitemap().includes(`<loc>https://makeyourownday-fortune.com${path}</loc><lastmod>2027-01-01</lastmod>`));
  }
  const paths = before.routes.filter(r => /\/(?:year|manseryeok|tti)\/2026\//.test(r.path)).map(r => r.path);
  assert.equal(paths.length, 54);
  for (const path of paths) {
    assert.ok(after.has(path), path);
    const html = after.render(path);
    assert.match(html, /class="archive-note note"/);
    assert.ok(html.includes(`rel="canonical" href="https://makeyourownday-fortune.com${path}"`), path);
    assert.ok(html.includes(`hreflang="en" href="https://makeyourownday-fortune.com/en${path.replace(/^\/en/, '')}"`));
    assert.ok(after.sitemap().includes(`<loc>https://makeyourownday-fortune.com${path}</loc>`));
  }
  assert.equal(after.redirect('/tojeong/2027/'), '/tojeong/');
  assert.ok(after.has('/tojeong/2026/'));
  assert.match(after.render('/year/'), /href="\/year\/2026\/"/);
  assert.match(after.render('/tti/2027/'), /href="\/tti\/2026\/"/);
});
test('본문 수정일·JSON-LD·article·sitemap이 일치하며 편집한 백과와 미수정 콘텐츠의 이력을 구분한다', () => {
  const app = site('2026-10-20T12:00:00+09:00');
  for (const path of ['/saju/sipsin/', '/tti/2027/rat/', '/tojeong/2027/', '/en/tti/2027/rat/']) {
    const date = contentModified(path), html = app.render(path);
    assert.equal(app.page(path).modified, date);
    for (const match of html.matchAll(/"dateModified":"([^"]+)"/g)) assert.equal(match[1], date);
    assert.ok(app.sitemap().includes(`<loc>https://makeyourownday-fortune.com${path}</loc><lastmod>${date}</lastmod>`));
  }
  assert.equal(contentModified('/saju/sipsin/'), '2026-10-24');
  assert.equal(contentModified('/en/tti/2027/rat/'), '2026-12-07');
  assert.equal(app.page('/today/').modified, '2026-10-20');
});
test('편집한 한국어 일주에만 새 해석 사례가 표시되고 운세책 수정일은 사이트맵에 반영된다', () => {
  const app = site('2026-12-02T12:00:00+09:00');
  for (const slug of ['gisa', 'eulsa', 'imsin']) {
    const path = `/saju/ilju/${slug}/`;
    assert.match(app.render(path), /data-ilju-example/);
    assert.doesNotMatch(app.render(`/en${path}`), /data-ilju-example/);
    assert.equal(app.page(path).modified, '2026-12-02');
    assert.equal(app.page(`/en${path}`).modified, '2026-11-29');
  }
  for (const slug of ['gimi', 'gapin', 'gyesa']) {
    const path = `/saju/ilju/${slug}/`;
    assert.doesNotMatch(app.render(path), /data-ilju-example/);
    assert.equal(app.page(path).modified, '2026-11-29');
  }
  assert.match(app.sitemap(), /<loc>https:\/\/makeyourownday-fortune\.com\/shop\/bundle\/<\/loc><lastmod>2026-12-02<\/lastmod>/);
});

test('색인 복구 대상 일주의 실제 계산 분포와 변경일을 공개 HTML에 표시한다', () => {
  const app = site('2026-12-09T12:00:00+09:00');
  for (const [slug, median] of [['gapjin', '54.2'], ['gyeongin', '58.3'], ['jeongyu', '60.3']]) {
    const path = `/saju/ilju/${slug}/`;
    const html = app.render(path);
    const section = html.match(/<section class="prose" data-ilju-distribution>.*?<\/section>/s)?.[0];
    assert.ok(section, path);
    assert.ok(section.includes(`중앙값은 ${median}점`), path);
    const bands = [...section.matchAll(/<td>([\d,]+)개<\/td>/g)].map(([, count]) => Number(count.replaceAll(',', '')));
    assert.equal(bands.length, 5);
    assert.equal(bands.reduce((sum, count) => sum + count, 0), 8640);
    assert.equal((section.match(/720개/g) || []).length, 2);
    assert.ok(app.sitemap().includes(`<loc>https://makeyourownday-fortune.com${path}</loc><lastmod>2026-12-09</lastmod>`));
    assert.doesNotMatch(app.render(`/en${path}`), /data-ilju-distribution/);
    assert.equal(app.page(`/en${path}`).modified, '2026-11-29');
  }
  assert.doesNotMatch(app.render('/saju/ilju/gisa/'), /data-ilju-distribution/);
});

test('연말 홈·오늘·내일 일진 링크는 표시한 날짜의 월별 만세력으로 연결된다', () => {
  const app = site('2026-12-31T23:59:00+09:00');
  for (const prefix of ['', '/en']) {
    for (const [path, date] of [['/', '2026/12'], ['/today/', '2026/12'], ['/tomorrow/', '2027/1']]) {
      const calendar = `${prefix}/manseryeok/${date}/`;
      assert.ok(app.render(`${prefix}${path}`).includes(`href="${calendar}"`), path);
      assert.ok(app.has(calendar), calendar);
    }
  }
});

test('도구별 다음 행동은 기존 도구 정의에서 파생되고 KR/EN에 같은 주소를 사용한다', () => {
  const today = { y: 2026, m: 10, d: 20 };
  for (const lang of ['ko', 'en']) withLanguage(lang, () => {
    const all = toolNavigation(today);
    assert.equal(new Set(all.map(t => t.path)).size, all.length);
    assert.deepEqual(nextTools('today', today).map(t => t.path), ['/life-story/', '/saju-ranking/', '/tomorrow/']);
    assert.equal(nextTools('year', today)[0].path, '/month/');
    assert.ok(all.every(t => t.nav && !t.nav.includes('undefined')));
  });
});
test('광고 v2는 v1 배정을 재사용하지 않고 새 요약 위치를 구분한다', () => {
  const values = new Map([['myod:ad-position:v1', 'B']]);
  const result = assignAdVariant([{ scope: 'browser', open: () => ({ getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }) }], () => 0);
  assert.equal(result.variant, 'A');
  assert.equal(AD_POSITION_EXPERIMENT.id, 'ad_position_v2');
  assert.equal(AD_POSITION_EXPERIMENT.placements.A, 'after_summary');
  assert.equal(values.get('myod:ad-position:v1'), 'B');
});
