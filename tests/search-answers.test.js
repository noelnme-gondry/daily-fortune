import assert from 'node:assert/strict';
import test from 'node:test';
import { januarySite } from './helpers/january.js';
import { solarTerms } from '../src/engine/index.js';
import { esc } from '../src/site/util.js';

const january = januarySite();
function faq(site, path) {
  const html = site.render(path);
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
  const entries = graph.find(node => node['@type'] === 'FAQPage').mainEntity;
  const visible = html.replace(/<script[\s\S]*?<\/script>/g, '');
  for (const entry of entries) {
    assert.ok(visible.includes(esc(entry.name)), path + ' ' + entry.name);
    assert.ok(visible.includes(esc(entry.acceptedAnswer.text)), path + ' ' + entry.acceptedAnswer.text);
  }
  return entries.map(entry => entry.acceptedAnswer.text).join(' ');
}

for (const prefix of ['', '/en']) {
  test(`${prefix || 'ko'} 기간별 검색 설명과 FAQ의 날짜·이용 조건은 실제 화면과 일치한다`, () => {
    for (const path of ['/today/', '/tomorrow/', '/week/', '/month/']) {
      const page = january.page(prefix + path);
      const period = page.body.match(/class="eyebrow myod-only reading-period">([^<]+)/)[1];
      assert.ok(page.description.startsWith(period));
      assert.equal(page.ld.find(n => n['@type'] === 'WebApplication').description, page.description);
      const answers = faq(january, prefix + path);
      if (!prefix && path === '/month/') assert.match(answers, /7일이 채 남지 않으면/);
    }
    const freeList = january.page(prefix + '/').body.match(/<ul class="explore-tools">(.+?)<\/ul>/s)[1];
    assert.match(freeList, /href="\/tti\/compatibility\/"/);
    assert.doesNotMatch(freeList, /href="\/compatibility\/"/);
    faq(january, prefix + '/');
    const hub = january.page(prefix + '/year/');
    assert.match(hub.description, /2027.*2028/);
    const list = hub.ld.find(n => n['@type'] === 'ItemList');
    assert.deepEqual(list.itemListElement.map(i => i.url), [...hub.body.matchAll(/<a class="card link-card" href="([^"]+)"/g)].map(m => january.ctx.site + m[1]));
    assert.doesNotMatch(january.page(prefix + '/year/2028/').body, /data-tool="year"/);
  });

  test(`${prefix || 'ko'} 토정비결 자료와 올해·내년 맛보기는 구매 가능한 연도를 구분한다`, () => {
    const archive = january.page(prefix + '/tojeong/2026/');
    assert.doesNotMatch(archive.body, /data-preview|\/shop\/bundle|990원|KRW 990|premium/i);
    assert.match(archive.body, /개인 풀이도 볼 수 있나요|Can I get a personal reading/);
    faq(january, prefix + '/tojeong/2026/');
    const answers = faq(january, prefix + '/tojeong/2028/');
    assert.match(answers, /2027.+2028/);
    assert.ok(january.page(prefix + '/tojeong/2028/').body.includes('tojeongYear=2028'));
    assert.match(january.page(prefix + '/about/').body, /음력 2~12월은 990원|lunar months 2–12.*KRW 990/);
    assert.doesNotMatch(januarySite({ paid: false }).page(prefix + '/about/').body, /990원|KRW 990/);
  });

  test(`${prefix || 'ko'} 만세력은 해당 연도 입춘 시각과 월별 정오 기준을 함께 안내한다`, () => {
    const spring = solarTerms(2027).find(term => term.name === '입춘');
    const year = january.page(prefix + '/manseryeok/2027/');
    assert.ok(year.description.includes(spring.time));
    const lead = january.page(prefix + '/manseryeok/2027/2/').body.match(/<p class="lead">([^<]+)/)[1];
    assert.ok(lead.includes(spring.time));
    assert.match(lead, /정오|noon/);
    for (const [y, end] of [[2027, 28], [2028, 29]]) {
      const path = `${prefix}/manseryeok/${y}/2/`;
      const html = january.render(path);
      const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
      const data = graph.find(node => node['@type'] === 'Dataset');
      assert.equal(data.temporalCoverage, `${y}-02-01/${y}-02-${end}`);
      assert.equal(data.url, january.ctx.site + path);
      assert.ok(html.includes(`<p class="lead">${esc(data.description)}</p>`));
    }
  });
}

test('신년운세 공개 범위는 판매 연도와 언어를 따라간다', () => {
  const july = januarySite({ at: '2027-07-01T00:00:00+09:00' });
  for (const [site, prefix, tier] of [[january, '', 'locked'], [january, '/en', 'full'], [july, '', 'full']]) {
    const path = prefix + '/year/2027/';
    const page = site.page(path);
    assert.ok(page.body.includes(`data-annual-tier="${tier}"`));
    assert.equal(page.description.includes('990'), tier === 'locked');
    assert.equal(faq(site, path).includes('한 문장씩'), tier === 'locked');
  }
});
