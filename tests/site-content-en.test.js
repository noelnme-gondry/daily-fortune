import test from 'node:test';
import assert from 'node:assert/strict';
import { createSite } from '../src/site/render.js';
import { withLanguage } from '../src/i18n/runtime.js';
import * as knowledge from '../src/content/knowledge.js';
import { TOOLS, ABOUT, PRIVACY, HOME, SITE, MANSE_COPY, yearTool } from '../src/content/pages.js';
import { TIPS } from '../src/content/tips.js';
import { UNKNOWN_TIME } from '../src/content/calculation-notes.js';
import { parseShare } from '../src/site/pages/share.js';
import { addDays, buildChart, day, week, month, year, COMPAT_HEADLINES } from '../src/engine/index.js';

const snapshot = (lang, fn) => withLanguage(lang, () => JSON.parse(JSON.stringify(fn())));
const englishStrings = (value, path = '') => {
  if (typeof value === 'string') assert.doesNotMatch(value, /[가-힣]/, path);
  else if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) englishStrings(child, `${path}/${key}`);
};

test('English encyclopedia, help and page copy cover every displayed value', () => {
  englishStrings(snapshot('en', () => ({ knowledge, TOOLS, ABOUT, PRIVACY, HOME, SITE, TIPS, UNKNOWN_TIME, calendar: MANSE_COPY.year(2026), annual: yearTool(2026, 'This year') })));
  assert.equal(snapshot('ko', () => knowledge.SIPSIN['비견'].keywords[0]), '자립');
  assert.equal(snapshot('en', () => knowledge.SIPSIN['비견'].keywords[0]), 'Independence');
  assert.deepEqual(snapshot('en', () => knowledge.SINSAL.map(({ slug, kind }) => ({ slug, kind }))), snapshot('ko', () => knowledge.SINSAL.map(({ slug, kind }) => ({ slug, kind }))));
});

test('Every English non-Tojeong page renders English text and metadata without truncating pillar names', () => {
  const site = createSite({ site: 'https://fortune.example', assets: {}, now: Date.UTC(2026, 9, 16) });
  const routes = site.routes.filter((r) => r.lang === 'en' && !r.path.startsWith('/en/tojeong/'));
  assert.equal(routes.length, site.routes.filter(r => !r.lang && !r.path.startsWith('/tojeong/')).length);
  for (const route of routes) {
    const page = site.page(route.path);
    englishStrings({ title: page.title, description: page.description, crumbs: page.crumbs, ld: page.ld }, route.path);
    const visible = `${page.body || ''}${page.supplement || ''}`.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').replace(/<[^>]*>/g, ' ');
    assert.doesNotMatch(visible, /[가-힣]|undefined|NaN|\[object Object\]/, route.path);
  }
  assert.match(site.page('/en/today/').body, /gye-hae/);
  assert.match(site.page('/en/saju/ohaeng/wood/').body, /Water generates Wood; Wood generates Fire/);
  assert.match(site.page('/en/manseryeok/').body, /Birth-country and birth-location corrections are not included/);
});

test('주간 공유 · 공개 해설 6명 × 6주를 두 언어에서 수신하고 임의 문구는 거절한다', () => {
  const base = { y: 2026, m: 12, d: 26 };
  const accepted = { ko: 0, en: 0 };
  for (const lang of ['ko', 'en']) for (let i = 0; i < 6; i++) {
    const chart = buildChart({ gender: i % 2 ? 'M' : 'F', calendar: 'solar', y: 1993 + i, m: 6, d: 7, time: null });
    for (let j = 0; j < 6; j++) {
      const { score, headline } = withLanguage(lang, () => week(chart, addDays(base, j * 7), { published: true }).overall);
      const query = new URLSearchParams({ k: 'week', s: String(score), h: headline });
      const card = withLanguage(lang, () => parseShare(query));
      if (!card) continue;
      accepted[lang]++;
      assert.equal(card.title, headline);
      assert.equal(card.tool, '/week/');
      assert.equal(parseInt(card.big, 10), score);
      assert.match(card.kicker, /기간 미상|period unknown/);
      const other = withLanguage(lang === 'ko' ? 'en' : 'ko', () => parseShare(query));
      assert.ok(other.title && other.title !== headline);
      assert.equal(parseInt(other.big, 10), score);
    }
  }
  assert.deepEqual(accepted, { ko: 36, en: 36 });
  assert.equal(parseShare(new URLSearchParams({ k: 'week', s: '86', h: '허용하지 않은 자유 문구' })), null);
});

test('기간 공유 · 일간 점수 누락과 0점 구분, 주간 시작일과 월간 첫날 검증', () => {
  const chart = buildChart({ gender: 'F', calendar: 'solar', y: 1993, m: 6, d: 7, time: null });
  const date = { y: 2026, m: 12, d: 26 };
  for (const lang of ['ko', 'en']) withLanguage(lang, () => {
    const q = new URLSearchParams({ k: 'today', h: day(chart, date).overall.headline });
    assert.equal(parseShare(q), null);
    for (const s of ['', '  ', '101', '-1']) { q.set('s', s); assert.equal(parseShare(q), null); }
    q.set('s', '0');
    assert.equal(parseInt(parseShare(q).big, 10), 0);
    for (const [k, result, d] of [['week', week(chart, date), '2026-12-28'], ['month', month(chart, date.y, date.m), '2026-12-01']]) {
      const params = new URLSearchParams({ k, s: '83', h: result.overall.headline });
      assert.match(parseShare(params).kicker, /기간 미상|period unknown/);
      for (const bad of ['2026-12-26', '2026-02-31', 'invalid']) {
        params.set('d', bad);
        assert.equal(parseShare(params), null);
      }
      params.set('d', d);
      const title = parseShare(params).kicker;
      assert.match(title, k === 'week' ? /2026-12-28.*2027-01-03/ : /2026년 12월|2026-12/);
      if (lang === 'en') assert.match(title, /^My /);
    }
  });
});

test('Approved shared headlines survive switching language in both directions', () => {
  const date = { y: 2026, m: 10, d: 16 };
  const input = { y: 1990, m: 5, d: 17, time: '14:30', gender: 'M' };
  const reports = {
    today: (c) => day(c, date), tomorrow: (c) => day(c, { ...date, d: 17 }),
    week: (c) => week(c, date), month: (c) => month(c, 2026, 10), year: (c) => year(c, 2026),
  };
  for (const [kind, report] of Object.entries(reports)) {
    const ko = snapshot('ko', () => report(buildChart(input)).overall);
    const en = snapshot('en', () => report(buildChart(input)).overall);
    for (const [source, target, lang] of [[ko, en, 'en'], [en, ko, 'ko']]) {
      const query = new URLSearchParams({ k: kind, s: String(source.score), h: source.headline, y: '2026' });
      const card = withLanguage(lang, () => parseShare(query));
      assert.ok(card, `${kind}: ${lang}`);
      // 한국어 일간·주간은 분야·점수대별 쉬운 제목을 쓴다. 다른 언어로 열면 같은 분야·점수대의 승인된 제목을 보여 준다.
      if (['today', 'tomorrow', 'week'].includes(kind)) assert.ok(card.title.length > 3, `${kind}: ${lang}`);
      else assert.equal(card.title, target.headline);
    }
  }
  for (let i = 0; i < 5; i++) {
    const ko = withLanguage('ko', () => COMPAT_HEADLINES[i]);
    const en = withLanguage('en', () => COMPAT_HEADLINES[i]);
    assert.equal(withLanguage('en', () => parseShare(new URLSearchParams({ k: 'compat', s: '70', h: ko }))).title, en);
    assert.equal(withLanguage('ko', () => parseShare(new URLSearchParams({ k: 'compat', s: '70', h: en }))).title, ko);
  }
  assert.equal(withLanguage('en', () => parseShare(new URLSearchParams({ k: 'today', s: '70', h: 'unapproved text' }))), null);
});
