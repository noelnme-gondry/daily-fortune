import { editionIds } from '../content/editions.js';
import { answerIndex, answerPaths } from './answer-index.js';
// 사이트 렌더러: 경로 → HTML. 빌드(정적 생성), 개발 서버, 운영 서버가 모두 이 모듈을 쓴다.
import { todayKST, isoDate, ANIMAL_SLUG, STEM_SLUG, TG_SLUG, EL_SLUG, sexagenary, iljuSlug } from '../engine/index.js';
import { SINSAL } from '../content/knowledge.js';
import { SITE } from '../content/pages.js';
import { layout } from './layout.js';
import { esc } from './util.js';
import * as tools from './pages/tools.js';
import * as saju from './pages/saju.js';
import * as tti from './pages/tti.js';
import * as manse from './pages/manse.js';
import * as info from './pages/info.js';
import { annualPath, productPath } from './product-path.js';
import { shopPage, productPage, ordersPage, resultPage } from './pages/shop.js';
import { tojeongPage } from './pages/tojeong.js';
import { compatibilityExample } from './public-examples.js';
import { sharePage } from './pages/share.js';
import { config } from './config.js';
import { tr, withLanguage } from '../i18n/runtime.js';
import { languagePath } from './locale.js';
import { CONTENT_BASE_DATE, LATEST_CONTENT_DATE, contentModified, retainedYears } from './content-revisions.js';
import { READING_GUIDES } from '../content/reading-guides.js';
import { guidesHub, readingGuide } from './pages/guides.js';

// 콘텐츠(백과·도구 문구)를 마지막으로 고친 날. 해설을 손보면 함께 올린다.
export const CONTENT_UPDATED = LATEST_CONTENT_DATE;
export const PUBLISHED = '2026-10-14';

function routeTable(ctx) {
  const y = ctx.today.y;
  const years = ctx.years;
  const R = [];
  const add = (path, fn, o = {}) => R.push({ path, fn, priority: o.p ?? 0.6, changefreq: o.cf ?? 'monthly', daily: !!o.daily, feed: !!o.feed, canonicalPath: o.canonicalPath || path, noindex: !!o.noindex, introduced: o.introduced });
  add('/', tools.home, { p: 1, cf: 'daily', daily: true });
  add('/shop/', shopPage, { p: 0.8 });
  if (ctx.cfg.questions) for (const id of editionIds) {
    add(productPath(id), c => productPage(id, c), { p: 0.8, daily: true });
  }
  add('/shop/bundle/', c => productPage('bundle', c), { p: 0.9 });
  for (const id of ['tojeong', 'lifetime', 'compatibility']) {
    const saleId = id === 'compatibility' ? id : 'bundle';
    add(`/shop/${id}/`, c => productPage(saleId, c), { p: 0.8, canonicalPath: productPath(saleId, ctx.cfg.paidReadings) });
  }
  add(annualPath(y + 1), c => productPage('bundle', c, y + 1), { p: 0.9, canonicalPath: '/shop/bundle/' });
  add('/shop/orders/', ordersPage, { p: 0, noindex: true });
  add('/shop/result/', resultPage, { p: 0, noindex: true });
  add('/today/', tools.today, { p: 0.9, cf: 'daily', daily: true });
  add('/tomorrow/', tools.tomorrow, { p: 0.8, cf: 'daily', daily: true });
  add('/week/', tools.week, { p: 0.8, cf: 'weekly', daily: true });
  add('/month/', tools.month, { p: 0.8, cf: 'monthly', daily: true });
  add('/year/', tools.yearHub, { p: 0.7 });
  for (const yr of years.filter(year => year <= y)) add(`/year/${yr}/`, (c) => tools.yearPage(yr, c), { p: 0.9, introduced: `${yr}-01-01` });
  add(`/year/${y + 1}/`, (c) => tools.nextYearPage(y + 1, c), { p: 0.8, introduced: `${y}-01-01` });
  const paidCompatibility = c => {
    const product = productPage('compatibility', c, y);
    return {
      ...product, path: c.path,
      body: product.body + compatibilityExample(c.today, 'report-start'),
    };
  };
  // 판매 모드에서도 올해·내년 토정비결은 무료 맛보기(내 괘·총운·음력 1월) 계산기를 연다.
  add('/tojeong/', tojeongPage, { p: 0.9 });
  for (const yr of years.filter(yr => yr !== y)) add(`/tojeong/${yr}/`, (c) => tojeongPage(c, yr), { p: 0.8 });
  add('/lifetime/', tools.lifetime, { p: 0.9 });
  add('/compatibility/', ctx.cfg.paidReadings ? paidCompatibility : tools.compatibility, { p: 0.9 });
  add('/life-story/', tools.story, { p: 0.9 });
  add('/saju-ranking/', tools.rank, { p: 0.9 });
  add('/manseryeok/', tools.manseryeok, { p: 0.8 });
  for (const yr of years) {
    add(`/manseryeok/${yr}/`, (c) => manse.manseYear(yr, c), { p: 0.6 });
    for (let m = 1; m <= 12; m++) add(`/manseryeok/${yr}/${m}/`, (c) => manse.manseMonth(yr, m, c), { p: 0.5 });
  }
  add('/tti/', tti.hub, { p: 0.8, cf: 'daily', daily: true });
  for (const period of ['today', 'tomorrow']) {
    add(`/tti/${period}/`, c => tti.dailyList(c, period), { p: 0.8, cf: 'daily', daily: true });
  }
  for (let t = 0; t < 12; t++) {
    add(`/tti/today/${ANIMAL_SLUG[t]}/`, (c) => tti.animalDay(t, c), { p: 0.7, cf: 'daily', daily: true });
    add(`/tti/tomorrow/${ANIMAL_SLUG[t]}/`, (c) => tti.animalDay(t, c, true), { p: 0.5, cf: 'daily', daily: true });
  }
  for (const yr of years) {
    add(`/tti/${yr}/`, (c) => tti.yearIndex(yr, c), { p: 0.8 });
    for (let t = 0; t < 12; t++) add(`/tti/${yr}/${ANIMAL_SLUG[t]}/`, (c) => tti.animalYear(t, yr, c), { p: 0.7 });
  }
  add('/tti/samjae/', tti.samjae, { p: 0.7 });
  add('/tti/compatibility/', tti.compat, { p: 0.7 });
  add('/saju/', saju.hub, { p: 0.7 });
  add('/saju/ilju/', saju.iljuIndex, { p: 0.7 });
  add('/saju/ilju-ranking/', saju.iljuRanking, { p: 0.7, feed: true });
  for (let n = 0; n < 60; n++) add(`/saju/ilju/${iljuSlug(sexagenary(n))}/`, (c) => saju.iljuPage(n, c), { p: 0.6, feed: true });
  add('/saju/ilgan/', saju.ilganIndex, { p: 0.6 });
  for (let s = 0; s < 10; s++) add(`/saju/ilgan/${STEM_SLUG[s]}/`, (c) => saju.ilganPage(s, c), { p: 0.6, feed: true });
  add('/saju/sipsin/', saju.sipsinIndex, { p: 0.6 });
  for (let i = 0; i < 10; i++) add(`/saju/sipsin/${TG_SLUG[i]}/`, (c) => saju.sipsinPage(i, c), { p: 0.6, feed: true });
  add('/saju/ohaeng/', saju.ohaengIndex, { p: 0.6 });
  for (let e = 0; e < 5; e++) add(`/saju/ohaeng/${EL_SLUG[e]}/`, (c) => saju.ohaengPage(e, c), { p: 0.6, feed: true });
  add('/saju/sinsal/', saju.sinsalIndex, { p: 0.6 });
  SINSAL.forEach((s, i) => add(`/saju/sinsal/${s.slug}/`, (c) => saju.sinsalPage(i, c), { p: 0.6, feed: true }));
  add('/saju/12unseong/', saju.unseong, { p: 0.5, feed: true });
  add('/saju/glossary/', saju.glossary, { p: 0.6, feed: true });
  add('/saju/guide/', saju.guide, { p: 0.6, feed: true });
  add('/about/', info.about, { p: 0.4 });
  add('/guides/', guidesHub, { p: 0.7 });
  for (const guide of READING_GUIDES) add(`/guides/${guide.slug}/`, c => readingGuide(guide.slug, c), { p: 0.7, feed: true });
  add('/editorial/', info.editorial, { p: 0.4 });
  add('/contact/', info.contact, { p: 0.4 });
  add('/privacy/', info.privacy, { p: 0.2, cf: 'yearly' });
  return R;
}

export function createSite({ site, assets, now = Date.now() }) {
  const today = todayKST(now);
  const ctx = { site, assets, today, years: retainedYears(today.y), todayISO: isoDate(today), buildDate: CONTENT_BASE_DATE, published: PUBLISHED, cfg: config() };
  const originalRoutes = routeTable(ctx);
  ctx.paths = new Set([...originalRoutes.map((r) => r.path), '/share/']);
  const routes = [...originalRoutes, ...originalRoutes.map((r) => ({ ...r, path: languagePath(r.path, 'en'), lang: 'en' }))];
  const byPath = new Map(routes.map((r) => [r.path, r]));
  const lastmod = (r) => {
    if (r.daily) return ctx.todayISO;
    const edited = contentModified(r.path);
    return r.introduced > edited ? r.introduced : edited;
  };
  const pageCache = new Map();
  const page = (path) => {
    if (!pageCache.has(path)) {
      const r = byPath.get(path);
      const p = withLanguage(r.lang || 'ko', () => {
        const result = r.fn({ ...ctx, path: r.path, lang: r.lang || 'ko', buildDate: lastmod(r) });
        const base = r.path.replace(/^\/en(?=\/)/, '');
        const archive = /^\/(year|manseryeok|tti|tojeong)\/(\d{4})\//.exec(base);
        if (archive && Number(archive[2]) < today.y) {
          const current = archive[1] === 'tojeong' ? '/tojeong/' : base.replace(`/${archive[2]}/`, `/${today.y}/`);
          result.body = `<aside class="archive-note note"><p>${tr(`${archive[2]}년 자료입니다. 해당 연도의 날짜와 해설을 그대로 보존합니다.`, `This is the ${archive[2]} archive. Dates and readings retain their original year.`)} <a href="${current}">${tr(`${today.y}년 보기`, `View ${today.y}`)}</a></p></aside>` + result.body;
        }
        return result;
      });
      p.canonicalPath = languagePath(r.canonicalPath, r.lang || 'ko');
      p.noindex = r.noindex;
      p.modified = lastmod(r);
      pageCache.set(path, p);
    }
    return pageCache.get(path);
  };
  // 같은 내용을 두 주소로 두지 않는다: 올해 연도의 토정비결 주소는 /tojeong/으로 보낸다.
  const redirects = new Map([[`/tojeong/${ctx.today.y}/`, '/tojeong/'], [`/en/tojeong/${ctx.today.y}/`, '/en/tojeong/']]);
  for (const year of ctx.years.filter(y => y <= today.y)) {
    for (const prefix of ['', '/en']) redirects.set(prefix + annualPath(year), `${prefix}/year/${year}/`);
  }
  const canonical = routes.filter(r => !r.noindex && languagePath(r.canonicalPath, r.lang || 'ko') === r.path);
  // createSite는 한국 날짜가 바뀔 때 교체된다. 두 언어의 공개 자료만 그날 동안 재사용한다.
  const readingPaths = (fn, lang) => {
    const localized = canonical.filter(r => (r.lang || 'ko') === lang);
    if (fn === 'rss') return localized.filter(r => r.feed).map(r => r.path);
    return answerPaths(ctx, localized, fn === 'llmsFull');
  };
  const documents = new Map();
  const answers = (lang, full) => {
    const key = `${lang}:${full}`;
    if (!documents.has(key)) {
      const paths = readingPaths(full ? 'llmsFull' : 'llms', lang);
      documents.set(key, withLanguage(lang, () => answerIndex(ctx, paths, page, lang, full)));
    }
    return documents.get(key);
  };
  return {
    ctx, routes, readingPaths,
    has: (path) => byPath.has(path),
    redirect: (path) => redirects.get(path) || null,
    page,
    render(path) {
      if (!byPath.has(path)) return null;
      const lang = byPath.get(path).lang || 'ko';
      return withLanguage(lang, () => layout(page(path), { ...ctx, lang }));
    },
    notFound: (lang = 'ko') => withLanguage(lang, () => layout(info.notFound(), { ...ctx, lang })),
    // 공유 카드: 쿼리마다 달라 캐시하지 않는다
    renderShare(searchParams, lang = 'ko') {
      return withLanguage(lang, () => {
        const localized = { ...ctx, lang };
        const p = sharePage(searchParams, localized);
        if (!p.ogPath && searchParams && [...searchParams.keys()].length) p.ogPath = `/share/?${searchParams.toString()}`;
        return layout(p, localized);
      });
    },
    adsTxt() {
      const a = ctx.cfg.adsense;
      return a ? `google.com, ${a.pub}, DIRECT, f08c47fec0942fa0\n` : '';
    },
    sitemap() {
      const urls = canonical.map(r => {
        const alternates = ['ko', 'en', 'x-default'].map(lang => {
          const alternate = languagePath(r.canonicalPath, lang === 'en' ? 'en' : 'ko');
          return `<xhtml:link rel="alternate" hreflang="${lang}" href="${esc(site + alternate)}"/>`;
        }).join('');
        return `  <url><loc>${esc(site + r.path)}</loc><lastmod>${lastmod(r)}</lastmod><changefreq>${r.changefreq}</changefreq><priority>${r.priority.toFixed(1)}</priority>${alternates}</url>`;
      }).join('\n');
      return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
    },
    robots() {
      const bots = ['*', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Yeti', 'Daumoa', 'Bingbot'];
      // noindex가 있는 공유·주문 페이지는 로봇이 해당 지시문을 읽을 수 있게 둔다.
      const rules = bots.map(b => `User-agent: ${b}\nAllow: /\nDisallow: /api/commerce/`).join('\n\n');
      return `# ${SITE.name}\n${rules}\n\nSitemap: ${site}/sitemap.xml\n`;
    },
    rss(lang = 'ko') {
      return withLanguage(lang, () => {
        const entries = readingPaths('rss', lang).map(path => {
          const item = page(path);
          return { path, item, published: item.published || PUBLISHED };
        }).sort((a, b) => b.published.localeCompare(a.published));
        const displayDate = date => new Date(`${date}T09:00:00+09:00`).toUTCString();
        const updated = entries.reduce((latest, e) => e.item.modified > latest ? e.item.modified : latest, PUBLISHED);
        const items = entries.map(({ item, path, published }) => {
          const url = esc(site + path);
          return `    <item><title>${esc(item.title)}</title><link>${url}</link><guid isPermaLink="true">${url}</guid><description>${esc(item.description)}</description><pubDate>${displayDate(published)}</pubDate></item>`;
        }).join('\n');
        const url = path => esc(site + languagePath(path, lang));
        return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(SITE.name)} · ${tr('사주 백과와 이용 가이드', 'Saju encyclopedia and guides')}</title>
    <link>${url('/saju/')}</link>
    <atom:link href="${url('/rss.xml')}" rel="self" type="application/rss+xml"/>
    <description>${esc(page(languagePath('/saju/', lang)).description)}</description>
    <language>${lang}</language>
    <lastBuildDate>${displayDate(updated)}</lastBuildDate>
${items}
  </channel>
</rss>
`;
      });
    },
    llms: (lang = 'ko') => answers(lang, false),
    llmsFull: (lang = 'ko') => answers(lang, true),
  };
}
