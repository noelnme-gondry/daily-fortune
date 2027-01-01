import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { DOMParser } from '@xmldom/xmldom';
import { editionIds } from '../src/content/editions.js';
import { januarySite } from './helpers/january.js';
import { languagePath } from '../src/site/locale.js';
import { handleLanguage } from '../src/site/language-middleware.js';
import { searchFiles, serveSearchFile } from '../src/site/search-files.js';

const app = januarySite();
const origin = app.ctx.site;
const xml = text => new DOMParser().parseFromString(text, 'application/xml');
const publicRoutes = app.routes.filter(r => !r.noindex && r.path === languagePath(r.canonicalPath, r.lang || 'ko'));
const paths = new Set(publicRoutes.map(r => r.path));
const links = text => [...text.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map(m => new URL(m[1]));

test('한영 사이트맵과 HTML의 대표 주소, 언어, 검색 이미지, 문서 식별자가 일치한다', () => {
  const map = xml(app.sitemap());
  const urls = Array.from(map.getElementsByTagName('url'));
  assert.equal(urls.length, paths.size);
  const seen = new Set(), titles = new Set(), descriptions = new Set();
  for (const entry of urls) {
    const loc = entry.getElementsByTagName('loc')[0].textContent;
    const path = loc.slice(origin.length);
    assert.ok(paths.has(path) && !seen.has(path), path);
    seen.add(path);
    const html = app.render(path);
    assert.ok(html.includes(`rel="canonical" href="${loc}"`), path);
    const alternates = Array.from(entry.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'link'));
    assert.deepEqual(alternates.map(a => a.getAttribute('hreflang')), ['ko', 'en', 'x-default']);
    for (const alt of alternates) {
      const lang = alt.getAttribute('hreflang');
      const alternate = languagePath(path, lang === 'en' ? 'en' : 'ko');
      assert.equal(alt.getAttribute('rel'), 'alternate');
      assert.ok(paths.has(alternate), path);
      assert.equal(alt.getAttribute('href'), origin + alternate);
      assert.ok(html.includes(`hreflang="${lang}" href="${origin}${alternate}"`), path);
    }
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    const desc = html.match(/name="description" content="([^"]+)"/)[1];
    assert.ok(!titles.has(title) && !descriptions.has(desc), path);
    titles.add(title);
    descriptions.add(desc);
    const ld = JSON.parse(html.match(/application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
    const web = ld.find(n => n['@id'] === loc + '#webpage');
    const ids = ld.map(n => n['@id']).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length, path);
    if (web.mainEntity) assert.ok(ids.includes(web.mainEntity['@id']), path);
    const image = web.primaryImageOfPage.url;
    assert.ok(html.includes(`property="og:image" content="${image}"`), path);
    assert.ok(existsSync('public' + new URL(image).pathname), path);
    assert.equal(web.dateModified, entry.getElementsByTagName('lastmod')[0].textContent, path);
    const article = ld.find(n => n['@type'] === 'Article');
    if (article) {
      assert.equal(article.url, loc, path);
      assert.equal(article.image, image, path);
      if (app.page(path).ttiDate) assert.equal(article.temporalCoverage, app.page(path).ttiDate);
    }
  }
});

for (const lang of ['ko', 'en']) {
  test(`${lang} 검색 자료와 RSS는 공개된 같은 언어의 대표 URL만 가리킨다`, () => {
    const full = app.llmsFull(lang), short = app.llms(lang);
    const prefix = lang === 'en' ? '/en' : '';
    const refs = new Set(links(full).map(u => u.pathname));
    for (const path of paths) if (path.startsWith('/en/') === (lang === 'en')) assert.ok(refs.has(path), path);
    for (const body of [short, full]) {
      assert.doesNotMatch(body, /undefined|\[object Object\]|\{slug\}|\/shop\/(?:result|orders)\/|\/share\/|\/api\/commerce\//);
      assert.ok(body.includes('2027-01-15') && body.includes('990'));
      assert.ok(body.includes(lang === 'en' ? 'lunar months 2–12' : '음력 2~12월'));
      for (const u of links(body)) {
        if (u.origin !== origin || searchFiles.has(u.pathname)) continue;
        assert.ok(paths.has(u.pathname) && !u.search, u.href);
        assert.equal(u.pathname.startsWith('/en/'), lang === 'en', u.href);
        if (u.hash) assert.ok(app.page(u.pathname).body.includes(`id="${u.hash.slice(1)}"`), u.href);
      }
    }
    const rss = xml(app.rss(lang));
    assert.equal(rss.getElementsByTagName('language')[0].textContent, lang);
    assert.ok(app.render(prefix + '/').includes(`href="${origin}${prefix}/rss.xml"`));
    const entries = Array.from(rss.getElementsByTagName('item')).map(item => item.getElementsByTagName('link')[0].textContent);
    assert.deepEqual(new Set(entries), new Set(publicRoutes.filter(r => r.feed && (r.lang || 'ko') === lang).map(r => origin + r.path)));
  });
}

test('요약은 실제 판매 모드와 한국 날짜에 따른 판 전환을 반영한다', () => {
  const open = januarySite({ paid: false });
  const next = januarySite({ at: '2027-07-01T00:00:00+09:00', questions: false });
  for (const lang of ['ko', 'en']) {
    const unlocked = open.llms(lang);
    assert.match(unlocked, /1~12월|12 lunar months/);
    assert.match(unlocked, /\/shop\/compatibility\//);
    assert.doesNotMatch(unlocked, /음력 2~12월은 990원|Read lunar months 2–12/);
    const july = next.llms(lang);
    assert.match(july, /2028년 운세, 토정비결|2028 annual reading/);
    for (const id of editionIds) {
      const path = languagePath(`/shop/${id}/`, lang);
      assert.ok(!july.includes(path), path);
      assert.ok(app.llms(lang).includes(path), path);
    }
  }
});

test('검색 요청은 한국어 URL을 유지하고, 공유·주문은 검색 결과에 노출하지 않는다', () => {
  const request = (url, userAgent, method = 'GET') => {
    const headers = {};
    const res = { setHeader: (name, value) => { headers[name] = value; }, end() {} };
    handleLanguage({ url, method, headers: { 'user-agent': userAgent, 'accept-language': 'en-US' } }, res, app);
    return { ...headers, status: res.statusCode };
  };
  for (const agent of ['Yeti', 'Daumoa', 'Googlebot', 'OAI-SearchBot', 'ChatGPT-User', 'Perplexity-User', 'Claude-User']) {
    const response = request('/today/', agent);
    assert.equal(response.Location, undefined, agent);
    assert.equal(response['Content-Language'], 'ko', agent);
  }
  assert.equal(request('/today/', 'Mozilla/5.0').Location, '/en/today/');
  const index = request('/en/today/index.html?utm_source=test', 'Yeti', 'HEAD');
  assert.equal(index.status, 301);
  assert.equal(index.Location, '/en/today/?utm_source=test');
  for (const lang of ['en', 'ko']) {
    for (const path of ['/shop/orders/', '/shop/result/', '/share/']) {
      const response = request(languagePath(path, lang), 'Yeti');
      assert.match(response['X-Robots-Tag'], /noindex/);
      assert.match(response['Cache-Control'], /no-store/);
    }
    for (const html of [app.renderShare(new URLSearchParams('k=today&s=67'), lang), app.notFound(lang)]) {
      assert.match(html, /name="robots" content="noindex/);
      assert.doesNotMatch(html, /application\/ld\+json|rel="alternate" hreflang=/);
    }
  }
  const groups = app.robots().split('\n\n').filter(g => g.includes('User-agent:'));
  assert.ok(groups.length > 1 && groups.every(g => g.includes('Disallow: /api/commerce/') && g.includes('Allow: /')));
});

test('동시 수집은 날짜별로 결과를 공유하며 자정이 지난 응답을 재사용하지 않는다', async () => {
  let calls = 0;
  const site = {
    ctx: { todayISO: '2001-01-01' },
    readingPaths: () => [],
    llms: lang => { calls++; return lang; },
  };
  async function request(path) {
    const result = {};
    await serveSearchFile(site, path, {
      setHeader(key, value) { result[key] = value; },
      end(value) { result.body = value; },
    });
    return result;
  }
  const [ko, same, en] = await Promise.all(['/llms.txt', '/llms.txt', '/en/llms.txt'].map(request));
  assert.equal(calls, 2);
  assert.deepEqual(ko, same);
  assert.equal(ko.body, 'ko');
  assert.equal(en.body, 'en');
  assert.equal(en['Content-Language'], 'en');
  assert.equal(ko['Cache-Control'], 'public, max-age=0');
});
