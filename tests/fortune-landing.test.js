import test from 'node:test';
import assert from 'node:assert/strict';
import { createSite } from '../src/site/render.js';
import { HOME, HOME_ACCESS, TOOLS } from '../src/content/pages.js';
import { BRAND } from '../src/content/brand.js';
import { READING_GUIDES } from '../src/content/reading-guides.js';
import { contentModified } from '../src/site/content-revisions.js';
import { withLanguage } from '../src/i18n/runtime.js';
import { esc } from '../src/site/util.js';

const origin = 'https://fortune.example';
const site = createSite({ site: origin, assets: {}, now: Date.parse('2026-10-26T12:00:00+09:00') });
const main = html => html.match(/<main[\s\S]*?<\/main>/)[0];

for (const lang of ['ko', 'en']) {
  const prefix = lang === 'en' ? '/en' : '';
  test(`${lang}: 홈은 전용 무료운세 메타와 기존 서비스 목록을 가이드보다 앞에 제공한다`, () => withLanguage(lang, () => {
    const html = site.render(`${prefix}/`), body = main(html);
    assert.ok(html.includes(`<title>${esc(HOME.title)}</title>`));
    assert.ok(html.includes(`<meta name="description" content="${esc(HOME.description.replace('{year}', 2026))}">`));
    assert.ok(body.includes(`<h1>${esc(HOME.h1)}</h1>`));
    assert.ok(body.includes(`<p class="lead">${esc(HOME.lead)} <a href="${prefix}/manseryeok/">`));
    assert.ok(body.includes(HOME_ACCESS.a));
    const services = body.indexOf('class="box-sec home-services"');
    assert.ok(body.indexOf('id="tool"') < services);
    for (const marker of ['class="reading-guides"', 'class="box-sec reading-guide-links"']) assert.ok(services < body.indexOf(marker));
    assert.ok(body.indexOf('class="home-features"') < services);
    const cards = body.slice(services, body.indexOf('class="reading-guides"'));
    const paths = [...cards.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(paths).size, paths.length);
    for (const path of paths) assert.ok(site.has(path), path);
    for (const path of ['/today/', '/tomorrow/', '/week/', '/month/', '/year/2026/', '/shop/bundle/', '/compatibility/', '/life-story/', '/saju-ranking/', '/manseryeok/']) assert.ok(paths.includes(`${prefix}${path}`));
    if (!prefix) assert.equal(HOME.title, `무료운세 | 오늘의 운세·사주·궁합 - ${BRAND.name}`);
    assert.equal(site.page(`${prefix}/today/`).title, TOOLS.today.title, '오늘 제목은 유지');
  }));

  test(`${lang}: 홈 검색·공유 설명은 본문 소개와 분리하고 한국어는 80자 이내로 제공한다`, () => withLanguage(lang, () => {
    const html = site.render(`${prefix}/`);
    const description = html.match(/<meta name="description" content="([^"]+)">/)[1];
    if (lang === 'ko') assert.ok([...description].length <= 80, `네이버 설명 권장 길이 초과: ${[...description].length}자`);
    assert.notEqual(HOME.description, HOME.lead);
    for (const attribute of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
      const tags = [...html.matchAll(new RegExp(`<meta ${attribute} content="([^"]+)">`, 'g'))];
      assert.equal(tags.length, 1, attribute);
      assert.equal(tags[0][1], esc(HOME.description.replace('{year}', 2026)), attribute);
    }
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
    assert.equal(graph.find(node => node['@type'] === 'WebPage').description, description);
    if (lang === 'en') assert.doesNotMatch(description, /[가-힣]/);
  }));

  test(`${lang}: 개인·띠별 선택과 가이드의 문맥 링크가 서버 HTML에 있고 기존 경로를 유지한다`, () => {
    const html = main(site.render(`${prefix}/today/`));
    for (const period of ['today', 'tomorrow']) {
      const personal = main(site.render(`${prefix}/${period}/`));
      assert.ok(personal.includes(`data-tool="${period}"`));
      assert.doesNotMatch(personal, /class="tti-row"|data-zodiac-period=|zodiac-preview|reading-entry/);
      assert.equal(personal.includes(`href="${prefix}/tti/${period}/`), period === 'tomorrow');
      const list = main(site.render(`${prefix}/tti/${period}/`));
      assert.equal((list.match(/class="tti-row"/g) || []).length, 12);
      assert.ok(list.includes(`href="${prefix}/tti/${period}/horse/"`));
    }
    assert.equal((html.match(/id="public-example"/g) || []).length, 1);
    const scores = main(site.render(`${prefix}/guides/fortune-scores/`)).match(/<section class="prose" id="comparison"[\s\S]*?<\/section>/)[0];
    assert.ok(scores.includes(`href="${prefix}/today/"`));
    const zodiac = main(site.render(`${prefix}/guides/zodiac-samjae/`)).match(/<section class="prose" id="section-1"[\s\S]*?<\/section>/)[0];
    for (const path of ['/today/', '/tti/']) assert.ok(zodiac.includes(`href="${prefix}${path}"`));
    const hub = main(site.render(`${prefix}/guides/`)).match(/<nav class="guide-tool-nav"[\s\S]*?<\/nav>/)[0];
    for (const path of ['/', '/today/']) assert.ok(hub.includes(`href="${prefix}${path}"`));
    if (prefix) for (const body of [html, scores, zodiac, hub]) assert.doesNotMatch(body, /[가-힣]/);
  });

  test(`${lang}: 오늘 계산 안내와 관련 카드, 문의 본문을 중복 없이 표시한다`, () => {
    const today = main(site.render(`${prefix}/today/`));
    const about = main(site.render(`${prefix}/about/`));
    const contact = main(site.render(`${prefix}/contact/`));
    assert.match(today, /id="a-y" inputmode="numeric"/);
    assert.match(today, prefix ? /8–99/ : /8~99점/);
    assert.match(about, prefix ? /8–99/ : /8~99점/);
    const faqTitle = prefix ? 'Frequently asked questions' : '자주 묻는 질문';
    assert.equal((today.match(new RegExp(`<h2[^>]*>${faqTitle}</h2>`, 'g')) || []).length, 1);
    const related = today.match(/id="tool-related"[^>]*>([\s\S]*?)<\/section>/)[1];
    assert.equal((related.match(/<h2/g) || []).length, 1);
    const cards = [...related.matchAll(/<b>([^<]+)<\/b><span>([^<]+)<\/span>/g)];
    assert.equal(cards.length, 3);
    assert.ok(cards.every(([, title, description]) => title !== description && description.length > title.length));
    assert.doesNotMatch(contact, new RegExp(`href="${prefix}/contact/"`));
    assert.match(contact, prefix ? /K-Fortune/ : /make your own day/);
  });

  test(`${lang}: 대표 URL의 검색 메타·canonical·hreflang·H1과 편집한 가이드 수정일을 확인한다`, () => {
    for (const path of ['/', '/today/', '/tomorrow/', '/tti/today/', '/tti/tomorrow/']) {
      const html = site.render(`${prefix}${path}`);
      assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
      assert.match(html, /<title>[^<]+<\/title>/);
      assert.match(html, /<meta name="description" content="[^"]+">/);
      assert.ok(html.includes(`rel="canonical" href="${origin}${prefix}${path}"`));
      for (const [locale, url] of [['ko', path], ['en', `/en${path}`]]) assert.ok(html.includes(`hreflang="${locale}" href="${origin}${url}"`));
      assert.doesNotMatch(html, /noindex/);
    }
    for (const [path, modified] of [
      ['/guides/', '2026-12-13'],
      ['/guides/fortune-scores/', '2026-10-26'],
      ['/guides/zodiac-samjae/', '2026-11-26'],
    ]) {
      assert.equal(contentModified(`${prefix}${path}`), modified);
      assert.ok(site.sitemap().includes(`<loc>${origin}${prefix}${path}</loc><lastmod>${modified}</lastmod>`));
    }
    assert.equal(contentModified(`${prefix}/guides/career/`), '2026-10-25');
    for (const g of READING_GUIDES.filter(g => g.linkSection !== undefined)) assert.ok(g.linkSection >= 0 && g.linkSection < g.copy.sections.length);
  });
}

test('한국어 홈과 삼재 검색 문구는 KST 연도가 바뀔 때 실제 도착 페이지와 표를 따른다', () => {
  for (const [instant, nextYear, expectedTitle] of [
    ['2026-12-31T23:59:00+09:00', 2027, '2026·2027년 삼재띠 | 토끼띠·양띠·돼지띠는 언제 끝날까?'],
    ['2027-01-01T00:01:00+09:00', 2028, '2027년 삼재띠 토끼띠·양띠·돼지띠 | 2028년 호랑이띠·말띠·개띠'],
  ]) {
    const current = createSite({ site: origin, assets: {}, now: Date.parse(instant) });
    const home = current.render('/');
    assert.ok(home.includes(`${nextYear - 1}년 신년운세 총운은 무료`));
    assert.ok(home.includes('2027년 신년운세·토정비결을 PDF 한 권으로 받는 내 운세책은 990원'));
    assert.ok(!home.includes('2028년 신년운세·토정비결을 PDF'));
    assert.ok(home.includes(`href="/year/${nextYear}/">${nextYear}년 무료 신년운세 · 12띠 비교`));
    assert.match(current.render(`/year/${nextYear}/`), /new-year-zodiac-comparison/);
    assert.ok(current.render('/tti/samjae/').includes(`<title>${expectedTitle}</title>`));
    assert.equal(current.page('/en/tti/samjae/').title, 'Samjae — The Three-Year Zodiac Caution Cycle');
  }
});

test('편재 검색 제목은 일간별 표를 안내하고 다른 십신과 영어 제목은 유지한다', () => {
  const page = site.render('/saju/sipsin/pyeonjae/');
  assert.ok(page.includes('<title>사주 편재 뜻과 찾는 법 | 내 일간으로 보는 편재표</title>'));
  assert.ok(page.includes('<h2>일간별 편재 찾기</h2>'));
  assert.equal(site.page('/saju/sipsin/jeongjae/').title, '정재 뜻 — 많을 때·없을 때·운에서 올 때');
  assert.match(site.page('/en/saju/sipsin/pyeonjae/').title, /Meaning, Prominence, Absence & Timing/);
});
