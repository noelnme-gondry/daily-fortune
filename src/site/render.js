import { editionIds } from '../content/editions.js';
// 사이트 렌더러: 경로 → HTML. 빌드(정적 생성), 개발 서버, 운영 서버가 모두 이 모듈을 쓴다.
import { todayKST, isoDate, ANIMAL_SLUG, STEM_SLUG, TG_SLUG, EL_SLUG, sexagenary, iljuSlug, pillarKo, pillarH, pillarLabel, yearPillar, ANIMAL } from '../engine/index.js';
import { SINSAL, ILJU_TAG, SIPSIN, GLOSSARY } from '../content/knowledge.js';
import { PERIOD_SCORE_LIMITS } from '../engine/fortune.js';
import T from '../content/text.js';
import { SITE, TOOLS, ABOUT, TTI_COPY, FREE_ACCESS } from '../content/pages.js';
import { TOJEONG } from '../content/tojeong.js';
import { layout } from './layout.js';
import { esc } from './util.js';
import * as tools from './pages/tools.js';
import * as saju from './pages/saju.js';
import * as tti from './pages/tti.js';
import * as manse from './pages/manse.js';
import * as info from './pages/info.js';
import { annualPath, productPath } from './product-path.js';
import { shopPage, productPage, ordersPage, resultPage } from './pages/shop.js';
import { tojeongPage, tojeongYearReference } from './pages/tojeong.js';
import { lifetimeExample, compatibilityExample } from './public-examples.js';
import { yearGuide } from './year-guide.js';
import { sharePage } from './pages/share.js';
import { config } from './config.js';
import { withLanguage } from '../i18n/runtime.js';
import { languagePath } from './locale.js';
import { CONTENT_BASE_DATE, LATEST_CONTENT_DATE, contentModified, retainedYears } from './content-revisions.js';
import { tr, isEnglish } from '../i18n/runtime.js';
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
  const paidPage = (id, year = y) => c => {
    const product = productPage(id === 'compatibility' ? id : 'bundle', c, year);
    const name = { tojeong: tr(`${year}년 토정비결`, `${year} Tojeong`), lifetime: tr('평생 사주', 'Lifetime saju'), compatibility: tr('사주 궁합', 'Saju compatibility') }[id];
    return {
      ...product, path: c.path,
      title: id === 'compatibility' ? tr('두 사람의 사주 궁합 · 990원', 'Two-person saju compatibility · KRW 990') : tr(`${name} | 내 운세책 990원`, `${name} | Personal fortune book`),
      description: tr(`${name}의 풀이 예시와 구매 방법을 확인하세요. ${id === 'compatibility' ? '두 사람의 상세 궁합은 990원입니다.' : '타고난 사주·평생의 인생 흐름·연간 운세·토정비결을 990원에 한 권으로 받습니다.'}`, `Explore ${name} and its Korean reading. ${id === 'compatibility' ? 'A two-person reading costs KRW 990.' : 'One KRW 990 fortune book covers your natal chart, life cycles, an annual reading and Tojeong.'}`),
      supplement: id === 'tojeong' ? yearGuide(year, c, c.path) : '',
      body: product.body + (id === 'lifetime' ? lifetimeExample(c.today, 'report-start') : id === 'compatibility' ? compatibilityExample(c.today, 'report-start') : tojeongYearReference(year)),
    };
  };
  // 판매 모드에서도 올해·내년 토정비결은 무료 맛보기(내 괘·총운·음력 1월) 계산기를 연다.
  add('/tojeong/', tojeongPage, { p: 0.9 });
  for (const yr of years.filter(yr => yr !== y)) add(`/tojeong/${yr}/`, (c) => tojeongPage(c, yr), { p: 0.8 });
  // 판매 모드: 평생 사주는 기질·오행·지금 대운까지 무료로 보여 주고 나머지는 운세책으로 잇는다.
  const lifetimePreview = (c) => {
    const page = tools.lifetime(c, { preview: true });
    if (isEnglish()) return page;
    return { ...page,
      title: '평생 사주 무료 보기 — 타고난 기질과 지금의 대운',
      description: '생년월일시로 타고난 기질, 오행의 균형, 지금 지나는 10년 대운을 무료로 봅니다. 재물·애정·건강과 평생 대운 풀이는 990원 운세책 PDF에 담겨 있습니다.' };
  };
  add('/lifetime/', ctx.cfg.paidReadings ? lifetimePreview : tools.lifetime, { p: 0.9 });
  add('/compatibility/', ctx.cfg.paidReadings ? paidPage('compatibility') : tools.compatibility, { p: 0.9 });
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
  return {
    ctx, routes,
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
        if (searchParams && [...searchParams.keys()].length) p.ogPath = `/share/?${searchParams.toString()}`;
        return layout(p, localized);
      });
    },
    adsTxt() {
      const a = ctx.cfg.adsense;
      return a ? `google.com, ${a.pub}, DIRECT, f08c47fec0942fa0\n` : '';
    },
    sitemap() {
      const urls = routes.filter(r => !r.noindex && languagePath(r.canonicalPath, r.lang || 'ko') === r.path).map((r) => `  <url><loc>${site}${r.path}</loc><lastmod>${lastmod(r)}</lastmod><changefreq>${r.changefreq}</changefreq><priority>${r.priority.toFixed(1)}</priority></url>`).join('\n');
      return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
    },
    robots() {
      const bots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Yeti', 'Daumoa', 'Bingbot'];
      return `# ${SITE.name} — 검색엔진과 AI 답변 엔진의 수집을 모두 허용합니다\nUser-agent: *\nAllow: /\n\n${bots.map((b) => `User-agent: ${b}\nAllow: /`).join('\n\n')}\n\nSitemap: ${site}/sitemap.xml\n`;
    },
    rss() {
      const items = routes.filter((r) => r.feed && !r.lang).map((r) => {
        const p = page(r.path);
        return `    <item><title>${esc(p.title)}</title><link>${site}${r.path}</link><guid isPermaLink="true">${site}${r.path}</guid><description>${esc(p.description)}</description><pubDate>${new Date(`${p.published || PUBLISHED}T09:00:00+09:00`).toUTCString()}</pubDate></item>`;
      }).join('\n');
      return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>${SITE.name} 사주 백과</title>\n    <link>${site}/saju/</link>\n    <atom:link href="${site}/rss.xml" rel="self" type="application/rss+xml"/>\n    <description>${esc(SITE.description)}</description>\n    <language>ko</language>\n    <lastBuildDate>${new Date(`${CONTENT_UPDATED}T09:00:00+09:00`).toUTCString()}</lastBuildDate>\n${items}\n  </channel>\n</rss>\n`;
    },
    llms() { return llmsTxt(ctx, routes, page); },
    llmsFull() { return llmsFull(ctx); },
  };
}

/* ── 보조 요약: llms.txt (검색·AI 인용을 보장하는 규격은 아님) ───── */
function llmsTxt(ctx, routes, page) {
  const { site } = ctx;
  const y = ctx.today.y;
  const line = (path) => { const p = page(path); return `- [${p.h1 || p.title}](${site}${path}): ${p.description}`; };
  const pick = (pred) => routes.filter((r) => pred(r.path)).map((r) => line(r.path)).join('\n');
  return `# ${SITE.name} (${SITE.alt})

> ${SITE.description}

${SITE.name}는 한국어 사주명리 운세 사이트입니다. 생년월일시와 성별로 사주 원국(년주·월주·일주·시주)을 세우고, 기간의 간지(일진·월운·세운·대운)가 원국과 맺는 십신·합충형·12운성·신살·용신 관계를 점수와 해설로 바꿉니다. 기간 운세의 표시 점수는 ${PERIOD_SCORE_LIMITS.join('~')}점으로 제한합니다. 입력과 보는 날짜가 같으면 결과도 같으며, 계산은 사용자의 브라우저에서 이루어집니다. 계산 규칙은 ${site}/about/ 에 공개되어 있습니다.

주요 사실:
- 영어판 K-Fortune: ${site}/en/ — 동일한 기능·계산으로 영어 화면과 결과 해설을 제공합니다. 브라우저 기본 언어가 한국어가 아니면 영어판으로 연결되며, 직접 선택한 언어를 우선합니다.
- 이용 요금: ${FREE_ACCESS.description}
- 내 운세책은 990원 단건 결제로 한 사람의 타고난 사주·평생의 10년 대운·연간 운세·토정비결을 한 권(PDF 포함)으로 제공합니다. 궁합은 두 사람의 별도 상품입니다. ${site}/shop/bundle/
- 년주는 입춘, 월주는 절기 절입 시각으로 바뀝니다. 시주는 동경 127.5° 평균태양시로 정하며, 현행 한국 표준시(UTC+9)·서머타임 미적용 기준으로 30분을 뺍니다. 이 기준에서 밤 11시 30분부터 다음 날 자시이며, 과거 표준시·서머타임 기간에는 경계가 달라집니다. 출생지별 진태양시는 계산하지 않습니다.
- 시간 미상 처리와 한계: ${site}/about/#unknown-time . 시주를 제외하면 전체 오행·용신·운세 점수가 달라질 수 있으며 예측 정확도를 보장하지 않습니다.
- 시진만 아는 경우 출생일의 표준시·서머타임에 맞춘 시계 기준 구간(평시 자시 23:30~01:30, 축시 01:30~03:30 …)에서 고르며, 구간 가운데 시각으로 같은 보정을 거쳐 계산합니다.
- 한국 서머타임(1948–51, 1955–60, 1987–88)과 1954–61년 UTC+8:30 표준시를 보정합니다. 음력은 한국천문연구원 기준입니다.
- ${y}년은 ${pillarLabel(yearPillar(y))}년, ${y + 1}년은 ${pillarLabel(yearPillar(y + 1))}년입니다.

## 운세 계산기
${pick((p) => ['/today/', '/tomorrow/', '/week/', '/month/', `/year/${y}/`, '/shop/bundle/', '/tojeong/', `/tojeong/${y + 1}/`, '/lifetime/', '/compatibility/', '/manseryeok/'].includes(p))}

## 운세 이용 가이드
${pick((p) => /^\/guides\//.test(p))}
- [작성·출처 기준](${site}/editorial/): 계산·전통 해석·사용 판본·AI 활용·수정 기준
- [운영자·문의](${site}/contact/): 콘텐츠 오류와 개인정보 문의

## 재미로 보는 사주
${pick((p) => ['/life-story/', '/saju-ranking/', '/saju/ilju-ranking/'].includes(p))}

## 띠별 운세
${pick((p) => p === '/tti/' || p === '/tti/today/' || p === '/tti/tomorrow/' || p === `/tti/${y}/` || p === `/tti/${y + 1}/` || p === '/tti/samjae/' || p === '/tti/compatibility/')}

## 사주 백과
${pick((p) => /^\/saju\/[a-z0-9-]*\/?$/.test(p) && p.split('/').length <= 4)}

## 일주·십신·신살 상세
${pick((p) => /^\/saju\/(sipsin|sinsal|ohaeng|ilgan)\/[a-z-]+\/$/.test(p))}
- 60일주 상세: ${site}/saju/ilju/{slug}/ (예: ${site}/saju/ilju/gapja/ 갑자일주 … ${site}/saju/ilju/gyehae/ 계해일주)

## Optional
- [전체 요약본](${site}/llms-full.txt): 계산 규칙, 용어 사전, 십신·오행·신살·60일주 요약을 한 파일로 정리
- [사이트맵](${site}/sitemap.xml)
- [소개 · 계산 방법](${site}/about/)
`;
}

function llmsFull(ctx) {
  const { site } = ctx;
  const out = [`# ${SITE.name} 전체 요약`, '', `> ${SITE.description}`, '', `출처: ${site}/ · 최종 업데이트 ${CONTENT_UPDATED}`, ''];
  out.push('## 계산 방법', '', ABOUT.lead, '');
  for (const s of ABOUT.sections) { out.push(`### ${s.h}`, ...s.items.map((i) => `- ${i}`), ''); }
  out.push('## 내 운세책', '', '990원 단건 결제로 한 사람의 타고난 사주·평생의 10년 대운·연간 운세·토정비결을 표지와 목차가 있는 한 권으로 제공합니다. 토정비결은 괘의 길흉 방향을 바탕으로 이 사이트가 쉬운 말로 새로 쓴 풀이입니다.', TOJEONG.convention, TOJEONG.readingNote, TOJEONG.editionNote, `이용: ${site}/shop/bundle/`, `해설 출처 (MIT): ${TOJEONG.source}`, '');
  for (const f of TOJEONG.faq) out.push(`### ${f.q}`, f.a, '');
  out.push('## 사주 용어 사전', '');
  for (const g of GLOSSARY) out.push(`- **${g.term}(${g.hanja})**: ${g.def}`);
  out.push('', '## 일간 10가지', '');
  T.dayMaster.forEach((d, s) => out.push(`- **${d.title}** (${site}/saju/ilgan/${STEM_SLUG[s]}/): ${d.image}. ${d.summary}`));
  out.push('', '## 십신', '');
  Object.entries(SIPSIN).forEach(([t, d], i) => out.push(`- **${t}** (${site}/saju/sipsin/${TG_SLUG[i]}/): ${d.formula}. ${d.summary}`));
  out.push('', '## 오행', '');
  T.element.forEach((e, i) => out.push(`- **${e.name}(${e.hanja})** (${site}/saju/ohaeng/${EL_SLUG[i]}/): ${e.nature}. 색 ${e.color.join('·')}, 숫자 ${e.number.join('·')}, 방향 ${e.dir}, 신체 ${e.organ}.`));
  out.push('', '## 신살', '');
  SINSAL.forEach((s) => out.push(`- **${s.name}(${s.hanja})** (${site}/saju/sinsal/${s.slug}/): ${s.summary} 찾는 법: ${s.how}`));
  out.push('', '## 60일주', '');
  for (let n = 0; n < 60; n++) { const p = sexagenary(n); out.push(`- **${pillarKo(p)}일주(${pillarH(p)})** (${site}/saju/ilju/${iljuSlug(p)}/): ${ILJU_TAG[n]}`); }
  out.push('', '## 띠', '');
  ANIMAL.forEach((a, t) => out.push(`- **${a}띠**: ${site}/tti/${ctx.today.y}/${ANIMAL_SLUG[t]}/`));
  out.push('', `띠별 운세 개요: ${TTI_COPY.hub.lead}`, '', `운세 도구 목록: ${Object.values(TOOLS).map((t) => `${t.h1}(${site}${t.path})`).join(', ')}`, '');
  return out.join('\n');
}
