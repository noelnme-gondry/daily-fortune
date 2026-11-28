import test from 'node:test';
import assert from 'node:assert/strict';
import { createSite } from '../src/site/render.js';
import { sexagenary, iljuSlug, tenGod, BR_MAIN, TG } from '../src/engine/index.js';

const site = createSite({ site: 'https://fortune.example', assets: {}, now: Date.parse('2026-11-07T12:00:00+09:00') });

test('띠별 허브는 오늘 결과와 다른 안내이며 KR/EN URL과 탐색을 보존한다', () => {
  for (const prefix of ['', '/en']) {
    const hub = site.render(`${prefix}/tti/`);
    const today = site.render(`${prefix}/tti/today/`);
    assert.match(hub, /data-zodiac-guide/);
    assert.doesNotMatch(today, /data-zodiac-guide/);
    assert.match(hub, /data-partner-ad-slot/);
    assert.ok(hub.includes(`href="${prefix}/tti/today/"`));
    assert.ok(hub.includes(`href="${prefix}/tti/2027/"`));
    assert.ok(hub.includes(`href="${prefix}/tti/samjae/"`));
    assert.ok(hub.includes(`href="${prefix}/manseryeok/"`));
    assert.ok(hub.includes(`<link rel="canonical" href="https://fortune.example${prefix}/tti/">`));
    assert.ok(site.sitemap().includes(`<loc>https://fortune.example${prefix}/tti/</loc>`));
    if (prefix) assert.doesNotMatch(hub.match(/<main[\s\S]*?<\/main>/)[0], /[가-힣]/);
  }
});

test('60일주 비교는 기존 엔진의 같은 일간·다른 일지와 같은 일지·다른 일간을 보여준다', () => {
  for (let n = 0; n < 60; n++) for (const prefix of ['', '/en']) {
    const p = sexagenary(n), sameStem = sexagenary((n + 10) % 60), sameBranch = sexagenary((n + 12) % 60);
    const html = site.render(`${prefix}/saju/ilju/${iljuSlug(p)}/`);
    assert.match(html, /data-ilju-comparison/);
    for (const peer of [p, sameStem, sameBranch]) {
      assert.ok(html.includes(`data-comparison-pillar="${iljuSlug(peer)}"`));
      assert.ok(html.includes(`href="${prefix}/saju/ilju/${iljuSlug(peer)}/"`));
    }
    assert.ok(html.includes(`data-principal-relationship="${TG.indexOf(tenGod(p.s, BR_MAIN[p.b]))}"`));
    assert.doesNotMatch(html, /잘 맞는 분야:|같은 분야가 잘 맞습니다|분야에서 재능이 드러납니다/);
    if (prefix) assert.doesNotMatch(html.match(/<main[\s\S]*?<\/main>/)[0].replace(/data-[\w-]+="[^"]*"/g, ''), /[가-힣]/);
  }
});

test('같은 평균은 같은 순위이며 순위는 앞선 일주 수에 1을 더한 값이다', () => {
  for (const prefix of ['', '/en']) {
    const html = site.page(prefix + '/saju/ilju-ranking/').body;
    const rows = [...html.matchAll(/<tr><td class="num">(\d+)<\/td><th scope="row">.*?<\/th><td class="num">([\d.]+)/g)].map(m => m.slice(1).map(Number));
    assert.equal(rows.length, 60);
    for (const [rank, score] of rows) assert.equal(rank, 1 + rows.filter(row => row[1] > score).length);
  }
});

test('만세력은 월주가 바뀌는 절입에만 두 월주를 표시하고 띠 궁합 144조합 모두 해석을 제공한다', () => {
  for (const prefix of ['', '/en']) {
    const calendar = site.page(prefix + '/manseryeok/2026/2/').body;
    assert.equal([...calendar.matchAll(/\p{Script=Han}{2} → \p{Script=Han}{2}/gu)].length, 1);
    assert.match(calendar, /己丑 → 庚寅/);
    const pairs = site.page(prefix + '/tti/compatibility/').body.split(/<section class="prose" id="tti-[^"]+">/).slice(1);
    assert.equal(pairs.length, 12);
    for (const pair of pairs) {
      const table = pair.split('</details>')[0];
      assert.equal([...table.matchAll(/<tr><th scope="row">[^<]+<\/th><td>[^<]+<\/td><td class="num">\d+<\/td><td>[^<]{25,}<\/td><\/tr>/g)].length, 12);
    }
  }
});

test('삼재가 끝난 다음 해에도 다음 세 해를 모두 안내한다', () => {
  const later = createSite({site: 'https://fortune.example', assets: {}, now: Date.UTC(2028, 6, 1)});
  assert.match(later.page('/tti/2028/sheep/').body, /2037·2038·2039/);
});

test('백호·괴강의 조견표는 원국 엔진과 같은 일주 기준을 쓰고 생시 미상도 구분한다', () => {
  for (const slug of ['baekho', 'gwegang']) {
    const ko = site.page('/saju/sinsal/' + slug + '/').body;
    assert.match(ko, /시주는 판정에 쓰지 않습니다/);
    assert.doesNotMatch(ko, /일주 또는 기둥/);
    assert.match(site.page('/en/saju/sinsal/' + slug + '/').body, /hour pillar is not used/);
  }
});
