// 공통 HTML 뼈대: 메타 태그, Open Graph, JSON-LD(@graph), 헤더 내비게이션, 이동 경로, 푸터
import { LAST_SIGN_KEY, initDesign } from '../domain/design-experiment.js';
import { initEarlyClicks } from '../domain/early-clicks.js';
import { fortuneMenu } from './fortune-menu.js';
import { myodMenu, rankTabs } from './myod.js';
import { navigationGroups, groupedLinks, headerGroups } from './purpose-navigation.js';
import { SITE } from '../content/pages.js';
import { BRAND } from '../content/brand.js';
import { esc, attr, abs } from './util.js';
import { uiIcon } from './icons.js';
import { ttiNav } from './tti-nav.js';
import { partnerAdSlot } from './partner-ad.js';
import { tr, withLanguage } from '../i18n/runtime.js';
import { languagePath, localizedLinks, localizedHref } from './locale.js';
import { allowsAds } from './ad-policy.js';
import { PUBLISHER } from '../content/publisher.js';
import { premiumEntry } from './premium-entry.js';
import { homeScreenMenu, homeScreenUi } from './home-screen.js';
import { bookPopup } from './book-popup.js';
import { almanacStrip } from './almanac.js';

const koreanBrand = withLanguage('ko', () => ({ name: BRAND.name, alt: BRAND.alt, description: SITE.description }));
const englishBrand = withLanguage('en', () => ({ name: BRAND.name, alt: BRAND.alt }));
const siteNames = { name: koreanBrand.name, alternateName: [koreanBrand.alt, englishBrand.name, englishBrand.alt] };

const labels = {
  '오늘의 운세': 'Today', '내일 운세': 'Tomorrow', '내일의 운세': 'Tomorrow',
  '주간': 'Weekly', '월간': 'Monthly', '이번 주 운세': 'Weekly fortune', '이달의 운세': 'Monthly fortune',
  '평생 운세': 'Lifetime reading', '무료 토정비결': 'Tojeong reading', '내 인생 캐릭터': 'Life character',
  '사주 랭킹': 'Saju ranking', '궁합': 'Compatibility', '띠별 운세': 'Zodiac', '만세력': 'Birth chart',
  '사주 백과': 'Saju guide', '운세': 'Fortunes', '사주 궁합': 'Saju compatibility', '재미로 보는 사주': 'Explore your saju',
  '사주로 본 내 인생은?': 'Your life character', '내 사주 랭킹': 'Your saju ranking', '60일주 랭킹': '60 day-pillar rankings',
  '띠·만세력': 'Zodiac & calendar', '띠별 오늘의 운세': "Today's zodiac fortune", '삼재 띠 계산': 'Samjae years',
  '띠 궁합표': 'Zodiac compatibility', '만세력 계산기': 'Birth chart calculator', '60일주': '60 day pillars',
  '일간 10가지': '10 day masters', '십신': 'Ten Gods', '오행': 'Five Elements', '신살': 'Symbolic stars',
  '12운성': '12 life stages', '사주 용어 사전': 'Saju glossary', '사주 보는 법': 'How to read saju',
  '사이트': 'About', '소개 · 계산 방법': 'About & calculations', '개인정보처리방침': 'Privacy',
  '운세 이용 가이드': 'Reading guides', '작성·출처 기준': 'Editorial policy', '운영자·문의': 'Contact',
};
const label = (text) => tr(text, labels[text] || text.replace(/^(\d{4})년 (운세|띠별 운세|만세력)$/, (_, year, kind) => kind === '운세' ? year : `${year} ${kind === '띠별 운세' ? 'zodiac' : 'calendar'}`));

export function navItems(ctx) {
  return navigationGroups(ctx.today, ctx.cfg.paidReadings, ctx.cfg.questions).flatMap(g => g.links.map(l => [l.path, l.name]));
}

function footerGroups(ctx) {
  const y = ctx.today.y;
  return [
    ['운세', [['/today/', '오늘의 운세'], ['/tomorrow/', '내일의 운세'], ['/week/', '이번 주 운세'], ['/month/', '이달의 운세'], [`/year/${y}/`, `${y}년 운세`], ['/lifetime/', '평생 운세'], ['/shop/bundle/', tr('내 운세책 · 990원', 'Personal fortune book · KRW 990')], ['/compatibility/', '사주 궁합']]],
    ['재미로 보는 사주', [['/life-story/', '사주로 본 내 인생은?'], ['/saju-ranking/', '내 사주 랭킹'], ['/saju/ilju-ranking/', '60일주 랭킹']]],
    ['띠·만세력', [['/tti/', '띠별 운세'], ['/tti/today/', '띠별 오늘의 운세'], [`/tti/${y}/`, `${y}년 띠별 운세`], ['/tti/samjae/', '삼재 띠 계산'], ['/tti/compatibility/', '띠 궁합표'], ['/manseryeok/', '만세력 계산기'], [`/manseryeok/${y}/`, `${y}년 만세력`]]],
    ['사주 백과', [['/saju/ilju/', '60일주'], ['/saju/ilgan/', '일간 10가지'], ['/saju/sipsin/', '십신'], ['/saju/ohaeng/', '오행'], ['/saju/sinsal/', '신살'], ['/saju/12unseong/', '12운성'], ['/saju/glossary/', '사주 용어 사전'], ['/saju/guide/', '사주 보는 법']]],
    ['사이트', [['/guides/', '운세 이용 가이드'], ['/about/', '소개 · 계산 방법'], ['/editorial/', '작성·출처 기준'], ['/contact/', '운영자·문의'], ['/privacy/', '개인정보처리방침']]],
  ];
}

function crumbsHtml(crumbs) {
  if (!crumbs || !crumbs.length) return '';
  const all = [[tr('홈', 'Home'), '/'], ...crumbs];
  return `<nav class="crumbs" aria-label="${tr('이동 경로', 'Breadcrumbs')}"><ol>${all.map(([n, p], i) => (i === all.length - 1 ? `<li aria-current="page">${esc(n)}</li>` : `<li><a href="${attr(p)}">${esc(n)}</a></li>`)).join('')}</ol></nav>`;
}

function socialImage(page, ctx) {
  const image = page.ogImage || '/og-default.png';
  return `${ctx.site}${ctx.lang === 'en' ? image.replace(/\.png$/, '-en.png') : image}?v=sun`;
}

export function graph(page, ctx) {
  const url = abs(ctx, page.canonicalPath || page.path);
  const root = `${ctx.site}/`;
  const orgId = `${root}#org`;
  const websiteId = `${root}#website`;
  const org = { '@type': 'Organization', '@id': orgId, ...siteNames, url: root, parentOrganization: { '@type': 'Organization', name: PUBLISHER.name }, contactPoint: { '@type': 'ContactPoint', email: PUBLISHER.email, contactType: 'customer support', url: `${root}contact/` }, logo: { '@type': 'ImageObject', url: `${root}icon-512.png?v=seal`, width: 512, height: 512 } };
  const nodes = [org];
  // /en/은 별도 웹사이트가 아니라 같은 사이트의 영어 홈페이지다.
  if (page.path === '/' && ctx.lang !== 'en') {
    nodes.push({ '@type': 'WebSite', '@id': websiteId, url: root, ...siteNames, description: koreanBrand.description, inLanguage: ['ko-KR', 'en'], isAccessibleForFree: true, publisher: { '@id': orgId } });
  }
  const webpage = {
    '@type': page.pageType || 'WebPage', '@id': `${url}#webpage`, url, name: page.title, description: page.description, inLanguage: tr('ko-KR', 'en'),
    isPartOf: { '@type': 'WebSite', '@id': websiteId, name: siteNames.name, url: root },
    dateModified: page.modified || ctx.buildDate, isAccessibleForFree: page.isAccessibleForFree ?? true,
    publisher: { '@id': orgId },
    primaryImageOfPage: { '@type': 'ImageObject', url: socialImage(page, ctx), width: 1200, height: 630 },
  };
  if (page.crumbs && page.crumbs.length) {
    const all = [[tr('홈', 'Home'), '/'], ...page.crumbs];
    webpage.breadcrumb = { '@id': `${url}#breadcrumb` };
    nodes.push({ '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`, itemListElement: all.map(([n, p], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: i === all.length - 1 ? url : abs(ctx, p) })) });
  }
  nodes.push(webpage);
  const localize = (value, key) => {
    // 상품의 결제 URL은 영어 안내에서도 한국어 구매 화면을 가리킨다.
    if (value?.['@type'] === 'Offer') return value;
    if (Array.isArray(value)) return value.map((item) => localize(item));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localize(item, key)]));
    if (ctx.lang === 'en' && key === 'inLanguage') return 'en';
    if (value === orgId || value === websiteId) return value;
    if (typeof value === 'string' && value.startsWith(`${ctx.site}/`)) return `${ctx.site}${localizedHref(value.slice(ctx.site.length), ctx)}`;
    return value;
  };
  if (page.mainEntity) webpage.mainEntity = localize(page.mainEntity);
  for (const n of page.ld || []) {
    if (!n) continue;
    const node = ctx.lang === 'en' ? localize(n) : { ...n };
    const type = node['@type'];
    if (['Article', 'Dataset', 'WebApplication', 'DefinedTermSet', 'HowTo', 'ItemList'].includes(type)) {
      node['@id'] ||= `${url}#${type.toLowerCase()}`;
      node.mainEntityOfPage = { '@id': webpage['@id'] };
      webpage.mainEntity ||= { '@id': node['@id'] };
      if (type === 'Article') {
        node.url = url;
        node.image = socialImage(page, ctx);
      }
    }
    if (type === 'FAQPage') {
      node['@id'] = `${url}#faq`;
      node.isPartOf = { '@id': webpage['@id'] };
      node.inLanguage = webpage.inLanguage;
    }
    nodes.push(node);
  }
  return { '@context': 'https://schema.org', '@graph': nodes };
}

// 화면 밝기는 기본이 밝게이고, 메뉴에서 어둡게를 고르면 이 기기에 기억한다. CSS보다 먼저 적용해 깜빡임을 막는다.
export const THEME_KEY = 'ohaeng:theme';
const THEME_BOOT = `try{if(localStorage.getItem('${THEME_KEY}')==='dark'){document.documentElement.dataset.theme='dark';document.addEventListener('DOMContentLoaded',function(){var m=document.querySelector('meta[name="theme-color"]');if(m)m.content='#171614'})}}catch(e){}`;
const themeSwitch = tr => `<div class="theme-switch" role="group" aria-labelledby="theme-switch-label"><span id="theme-switch-label">${tr('화면', 'Display')}</span><div><button type="button" data-set-theme="light" aria-pressed="true">${tr('밝게', 'Light')}</button><button type="button" data-set-theme="dark" aria-pressed="false">${tr('어둡게', 'Dark')}</button></div></div>`;

function gaSnippet(id, page) {
  // 현재 URL과 이전 페이지의 공유 결과 쿼리를 제거한다. 캠페인 키는 표준 이름만 허용한다.
  return `<script async src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());(function(){var u=new URL(location.href),k=new URLSearchParams(),ref='';u.searchParams.forEach(function(v,n){if(/^(utm_(source|medium|campaign|id|term|content)|gclid|fbclid)$/.test(n))k.set(n,v)});try{var r=new URL(document.referrer);ref=r.origin+r.pathname}catch(e){}var q=k.toString();gtag('config','${id}',{page_location:u.origin+u.pathname+(q?'?'+q:''),page_referrer:ref,page_title:${JSON.stringify(page.gaTitle || '')}||document.title});})();</script>
`;
}
export function adSlot(ctx, name) {
  const a = ctx.cfg.adsense;
  if (!a || !a.slots[name] || !allowsAds({ path: ctx.path || '/' })) return '';
  return `<aside class="ad ad-${name}" aria-label="${tr('광고', 'Advertisement')}"><span class="ad-label">${tr('광고', 'Advertisement')}</span><ins class="adsbygoogle" style="display:block" data-ad-client="${attr(a.client)}" data-ad-slot="${attr(a.slots[name])}" data-ad-format="auto" data-full-width-responsive="true"></ins></aside>`;
}
function shareBar(page, url) {
  const t = encodeURIComponent(page.ogTitle || page.title);
  const u = encodeURIComponent(url);
  return `<section class="share-bar" aria-label="${tr("이 페이지 공유", "Share this page")}" data-share-page data-url="${attr(url)}" data-title="${attr(page.ogTitle || page.title)}" data-text="${attr(page.description)}">
  <span class="share-k">${tr("이 페이지 공유", "Share this page")}</span>
  <button class="sbtn kakao" type="button" data-share="kakao" hidden>${uiIcon('kakao')}${tr("카카오톡", "KakaoTalk")}</button>
  <button class="sbtn" type="button" data-share="native" hidden>${uiIcon('native')}${tr("공유하기", "Share")}</button>
  <button class="sbtn" type="button" data-share="copy">${uiIcon('copy')}${tr("링크 복사", "Copy link")}</button>
  <a class="sbtn" data-share="x" aria-label="${tr("X에 공유", "Share on X")}" href="https://twitter.com/intent/tweet?text=${t}&amp;url=${u}" target="_blank" rel="noopener">${uiIcon('x')}<span>X</span></a>
  <a class="sbtn" data-share="facebook" href="https://www.facebook.com/sharer/sharer.php?u=${u}" target="_blank" rel="noopener">${uiIcon('facebook')}${tr("페이스북", "Facebook")}</a>
  <a class="sbtn" data-share="band" href="https://band.us/plugin/share?body=${t}%0A${u}&amp;route=${encodeURIComponent(url.split('/').slice(0, 3).join('/'))}" target="_blank" rel="noopener">${uiIcon('band')}${tr("밴드", "BAND")}</a>
  <span class="toast" role="status" aria-live="polite"></span>
</section>`;
}

export function layout(page, ctx) {
  const url = abs(ctx, page.canonicalPath || page.path);
  const ogUrl = page.ogPath ? abs(ctx, page.ogPath) : url;
  // 한국어 검색 결과는 사이트 이름을 제목 위에 따로 보여 주므로 제목 끝에 브랜드를 반복하지 않는다.
  const title = page.path === '/' || ctx.lang !== 'en' ? page.title : `${page.title} | ${BRAND.name}`;
  const img = socialImage(page, ctx);
  const imageAlt = attr(`${BRAND.name} · ${page.ogTitle || page.title}`);
  const cfg = ctx.cfg;
  const ads = cfg.adsense && allowsAds(page);
  const groups = navigationGroups(ctx.today, ctx.cfg.paidReadings, ctx.cfg.questions);
  const foot = [...groups.map(g => [g.name, g.links.map(l => [l.path, l.name])]), footerGroups(ctx).at(-1)].map(([h, links]) => `<div><h2>${esc(label(h))}</h2><ul>${links.map(([p, n]) => `<li><a href="${p}">${esc(label(n))}</a></li>`).join('')}</ul></div>`).join('');
  // 공유 결과에는 사용자 입력이 들어갈 수 있다. 공개 계산기의 검색 데이터로 발행하지 않는다.
  const ld = page.path === '/share/' || page.path === '/404/' ? '' : JSON.stringify(graph(page, ctx)).replace(/</g, '\\u003c');
  return localizedLinks(`<!doctype html>
<html lang="${ctx.lang || 'ko'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<script>${THEME_BOOT}</script>
<script>(${initDesign.toString()})('${LAST_SIGN_KEY}','${page.dailySign || ''}')</script>
<script>(${initEarlyClicks.toString()})()</script>
<title>${esc(title)}</title>
<meta name="description" content="${attr(page.description)}">
<link rel="canonical" href="${attr(url)}">
${page.noindex ? '' : `<link rel="alternate" type="application/rss+xml" title="${tr('사주 백과와 이용 가이드', 'Saju encyclopedia and guides')}" href="${abs(ctx, '/rss.xml')}">
<link rel="alternate" hreflang="ko" href="${attr(`${ctx.site}${languagePath(page.canonicalPath || page.path, 'ko')}`)}">
<link rel="alternate" hreflang="en" href="${attr(`${ctx.site}${languagePath(page.canonicalPath || page.path, 'en')}`)}">
<link rel="alternate" hreflang="x-default" href="${attr(`${ctx.site}${languagePath(page.canonicalPath || page.path, 'ko')}`)}">`}
<meta name="robots" content="${page.noindex ? 'noindex,follow' : 'index,follow,max-snippet:-1,max-image-preview:large'}">
<meta property="og:type" content="${page.ogType || 'website'}">
<meta property="og:site_name" content="${BRAND.name}">
<meta property="og:locale" content="${tr('ko_KR', 'en_US')}">
<meta property="og:title" content="${attr(page.ogTitle || page.title)}">
<meta property="og:description" content="${attr(page.description)}">
<meta property="og:url" content="${attr(ogUrl)}">
<meta property="og:image" content="${img}">
<meta property="og:image:alt" content="${imageAlt}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${attr(page.ogTitle || page.title)}">
<meta name="twitter:description" content="${attr(page.description)}">
<meta name="twitter:image" content="${img}">
<meta name="twitter:image:alt" content="${imageAlt}">
${page.ogType === 'article' ? `<meta property="article:modified_time" content="${page.modified || ctx.buildDate}">\n` : ''}${cfg.naverVerify ? `<meta name="naver-site-verification" content="${attr(cfg.naverVerify)}">\n` : ''}${cfg.googleVerify ? `<meta name="google-site-verification" content="${attr(cfg.googleVerify)}">\n` : ''}<meta name="theme-color" content="#f4f1ea">
<link rel="icon" href="/favicon.ico?v=myod1" sizes="16x16 32x32 48x48">
<link rel="icon" href="/favicon-48.png?v=myod1" type="image/png" sizes="48x48">
<link rel="icon" href="/favicon-32.png?v=myod1" type="image/png" sizes="32x32">
<link rel="icon" href="/favicon.svg?v=myod1" type="image/svg+xml" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=seal">
<link rel="manifest" href="${ctx.lang === 'en' ? '/en' : ''}/site.webmanifest?v=seal">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=Gowun+Dodum&display=swap">
<link rel="stylesheet" href="${ctx.assets.css}">
${page.tool && ctx.assets.tool ? `<link rel="modulepreload" href="${ctx.assets.tool}">\n` : ''}${ld ? `<script type="application/ld+json">${ld}</script>` : ''}
${cfg.gaId ? gaSnippet(cfg.gaId, page) : ''}${ads ? `<meta name="google-adsense-account" content="${attr(cfg.adsense.client)}">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${attr(cfg.adsense.client)}" crossorigin="anonymous"></script>\n` : ''}</head>
<body${page.tool ? ' class="has-tool"' : ''} data-page="${attr(languagePath(page.path, ctx.lang))}"${cfg.paidReadings ? ' data-paid-readings' : ''}${cfg.paidReadings && cfg.monthlyAreas?.length ? ` data-monthly-areas="${attr(cfg.monthlyAreas.join(','))}"` : ''}${cfg.questions ? ' data-questions' : ''}>
<a class="skip" href="#main">${tr('본문 바로가기', 'Skip to content')}</a>
<header class="site-head">
  <div class="wrap head-row">
    <a class="brand" href="/"><img class="brand-logo" src="${BRAND.logo}" alt="" width="48" height="48"><span class="brand-name"><b>${BRAND.name}</b><small>${BRAND.descriptor}</small></span><span class="myod-only myod-logo">M.Y.O.D</span></a>
    ${myodMenu(ctx.today, false, cfg.questions, page)}
    <button type="button" hidden class="current-reader" data-active-reader data-manage-profiles aria-haspopup="dialog" aria-controls="profile-manager"></button>
    <button type="button" class="profiles-tab link-btn" data-manage-profiles aria-haspopup="dialog" aria-controls="profile-manager">${tr('저장한 사람', 'Saved people')}</button>
    <nav class="language-switch" aria-label="${tr('언어 선택', 'Language')}"><a data-set-language="ko" href="${attr(languagePath(page.path, 'ko'))}" hreflang="ko" lang="ko"${ctx.lang !== 'en' ? ' aria-current="true"' : ''}>한국어</a><a data-set-language="en" href="${attr(languagePath(page.path, 'en'))}" hreflang="en" lang="en"${ctx.lang === 'en' ? ' aria-current="true"' : ''}>English</a></nav>
    <button type="button" class="all-menu-button" data-dialog="site-menu" aria-haspopup="dialog" aria-controls="site-menu" aria-label="${tr('전체 메뉴', 'All menus')}"><span class="menu-icon" aria-hidden="true"></span><span>${tr('메뉴', 'Menu')}</span></button>
  </div>
  <div class="wrap gnav-row">
    <nav class="gnav" aria-label="${tr('주요 메뉴', 'Main navigation')}">${headerGroups(groups, page.path)}</nav>
  </div>
</header>
${page.almanac ? almanacStrip(ctx.today) : ''}
${cfg.questions && ctx.lang !== 'en' ? fortuneMenu(groups, ctx.today, page.path, themeSwitch(tr) + homeScreenMenu()) : `<dialog id="site-menu" class="site-menu" aria-labelledby="site-menu-title"><div class="dialog-bar"><h2 id="site-menu-title">${tr('무엇을 살펴볼까요?', 'What would you like to explore?')}</h2><button class="sbtn" type="button" data-close-dialog autofocus>${tr('닫기 ×', 'Close ×')}</button></div>${themeSwitch(tr)}${homeScreenMenu()}<nav class="menu-panel" aria-label="${tr('전체 메뉴', 'All navigation')}">${groupedLinks(ctx.today, page.path, 'purpose-groups', ctx.cfg.paidReadings, ctx.cfg.questions)}</nav></dialog>`}
<dialog id="profile-manager" class="profile-manager" aria-labelledby="profile-manager-title"><h2 id="profile-manager-title">${tr('저장한 사람', 'Saved people')}</h2></dialog>
<aside class="profile-coach" data-profile-coach hidden role="status"><strong>${tr('저장한 사람은 여기서 관리하세요', 'Your people, all in one place')}</strong><p>${tr('위 메뉴의 ‘저장한 사람’에서 가족을 추가하고, 정보를 수정하거나 골라 볼 수 있어요.', 'Open People in the menu to add family, edit details, or choose whose reading to see.')}</p><div><button class="sbtn" type="button" data-manage-profiles aria-controls="profile-manager" aria-haspopup="dialog">${tr('저장한 사람 열기', 'Open People')}</button><button class="link-btn" type="button" data-dismiss-profile-guide>${tr('확인', 'Got it')}</button></div></aside>
<main id="main" class="wrap">
${rankTabs(page.path)}
${crumbsHtml(page.crumbs)}
${page.section === '/tti/' ? `${ttiNav(ctx, page.path)}<div class="tti-content" data-tti-content${page.ttiDate ? ` data-tti-date="${page.ttiDate}"` : ''}>${page.body}${premiumEntry(page, ctx)}</div>` : `${page.body}${premiumEntry(page, ctx)}`}
${page.supplement ? `<section class="search-supplement" aria-label="${tr('계산 예시와 이용 안내', 'Calculation examples and guidance')}">${page.supplement}</section>` : ''}
${ads ? adSlot(ctx, 'bottom') : ''}
${page.share === false ? '' : shareBar(page, url)}
</main>
${partnerAdSlot(page)}
<footer class="site-foot">
${myodMenu(ctx.today, true, cfg.questions, page)}
  <div class="wrap">
    <div class="foot-groups">${foot}</div>
    <div class="foot-note">
      <p>${tr('생년월일시와 성별로 사주를 풀이합니다. 운세는 참고용입니다.', 'Readings are based on your birth date, time and gender. Use them for reflection.')}</p>
      <p><span>${tr('무료 운세와 강화판 첫 점수는 브라우저에서 계산합니다.', 'Free readings and initial add-on scores run in your browser.')}</span> <span>${tr('동의한 한 쪽 미리보기는 서버에서 처리하고 주문과 구매한 책은 서버에 보관합니다.', 'With consent, our server generates page previews and stores orders and purchased reports.')}</span></p>
    </div>
    <div class="foot-meta">
      <span>${tr('운영', 'Operated by')} ${PUBLISHER.name}</span>
      <a href="mailto:${PUBLISHER.email}">${PUBLISHER.email}</a>
      <span>© ${ctx.today.y} ${BRAND.name}</span>
    </div>
  </div>
</footer>
${homeScreenUi()}
${bookPopup(page, ctx)}
<script type="module" src="${ctx.assets.js}"></script>
</body>
</html>
`, ctx);
}
