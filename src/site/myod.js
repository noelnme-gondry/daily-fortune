import { almanacParts } from './almanac.js';
import { paidShortcuts } from './fortune-menu.js';
import { editionShelf } from './edition-shelf.js';
import { bookPromotion } from './book-promotion.js';
import { esc } from './util.js';
import { TOOLS, yearTool } from '../content/pages.js';
import { fortuneProduct } from '../domain/fortune-products.js';
import { ANIMAL_SLUG } from '../engine/core.js';
import { animalName } from '../i18n/terms.js';
import { ttiDay } from '../engine/tti.js';
import { tr, isEnglish } from '../i18n/runtime.js';
import { uiIcon } from './icons.js';
import { languagePath } from './locale.js';

const ranks = () => [['/saju-ranking/', tr('내 사주 랭킹', 'My ranking')], ['/saju/ilju-ranking/', tr('60일주 랭킹', '60 day pillars')]];
export function rankTabs(path) {
  if (!ranks().some(([url]) => url === path)) return '';
  return `<nav class="myod-only m-tabs" aria-label="${tr('랭킹 종류','Rankings')}">${ranks().map(([url, title]) => `<a href="${url}"${path === url ? ' aria-current="page"' : ''}>${title}</a>`).join('')}</nav>`;
}

export function myodMenu(day, mobile, questions, page) {
  const today = [TOOLS.today.path, tr('개인 운세', 'Personal'), 'sun'];
  const signs = ['/tti/today/', mobile ? tr('띠별','Zodiac') : tr('띠별 운세','Zodiac'), 'compass'];
  const shop = questions ? ['/shop/', tr('유료 운세', mobile ? 'Paid' : 'Readings'), 'book'] : [mobile || isEnglish() ? '/shop/' : '/shop/bundle/', tr(mobile ? '운세책' : bookPromotion(day).menu,'Books'), 'book'];
  const entries = mobile ? [['/',tr('홈','Home'),'rise'], signs, today, shop, ['#site-menu',tr('전체','More'),'plus']]
    : [today, signs, [TOOLS.manseryeok.path,tr('만세력','Chart')], ['/tti/compatibility/',tr('궁합','Match')], [ranks()[0][0],tr('랭킹','Rank')], shop];
  const path = languagePath(page.path, 'ko');
  const section = page.section || path;
  let current = entries.find(([url]) => url === path)?.[0];
  if (!current) {
    if (section === '/shop/') current = shop[0];
    else if (section === '/tti/') current = signs[0];
    else if (['/year/', '/tojeong/', TOOLS.tomorrow.path, TOOLS.week.path, TOOLS.month.path,
      TOOLS.lifetime.path, TOOLS.compatibility.path].includes(section)) current = today[0];
  }
  return `<nav class="myod-only ${mobile ? 'm-bottom' : 'm-top'}" aria-label="${tr('빠른 메뉴','Quick links')}">${entries.map(([url,title,icon]) =>
    `<a href="${url}"${url === '#site-menu' ? ' data-dialog="site-menu"' : ''}${url === shop[0] ? ' data-premium-menu' : ''}${url === current ? ` aria-current="${url === path ? 'page' : 'location'}"` : ''}>${mobile ? uiIcon(icon) : ''}${esc(title)}</a>`).join('')}</nav>`;
}

export function myodHome({ today: day, cfg }) {
  const ko = !isEnglish();
  const scores = ko ? ANIMAL_SLUG.map((_, i) => ttiDay(i, day).score) : [];
  const badge = i => {
    const rank = 1 + scores.filter(score => score > scores[i]).length;
    return ko && rank <= 3 ? `<em data-rank="${rank}">${rank}위</em>` : '';
  };
  const book = fortuneProduct('bundle');
  const year = day.y + 1;
  const promotion = bookPromotion(day);
  const sellingCurrent = ko && cfg?.paidReadings && promotion.year === day.y;
  const shortcuts = ko && cfg?.questions;
  const picks = [
    ['/life-story/',tr('내 인생 캐릭터','Life characters'),'cast/flask'],
    ['/tti/compatibility/',tr('우리 띠 궁합','Zodiac match'),'pair'],
    [TOOLS.tomorrow.path,tr('내일의 운세','Tomorrow'),'night'],
    [TOOLS.manseryeok.path,tr('내 사주 원국','Birth chart'),'chart'],
  ];
  const periods = [[TOOLS.week.path,tr('이번 주 운세','This week')],[TOOLS.month.path,tr('이달의 운세','This month')],
    [yearTool(day.y).path,sellingCurrent ? `${day.y}년 내 ${promotion.newYear ? '신년운세' : '운세'}` : tr('올해 운세','This year')],
    [`/year/${year}/`,sellingCurrent ? `${year}년 12띠 비교` : tr(`${year}년 무료 신년운세`, `Free ${year} outlook`)]];
  return `<div class="myod-only m-home">
    <div class="m-front">
      <div class="m-lead">
      <a class="m-hero" data-ga-cta="home_personal" href="${TOOLS.today.path}">
        <span class="m-photo"><em aria-hidden="true">GOOD<br>LUCK!</em><small>${almanacParts(day).date}</small><strong>${tr('오늘의 운세가<br>도착했어요', 'Today’s<br>fortune!')}</strong></span>
        <span class="m-start">${uiIcon('sparkle')} <span data-start-label>${tr('내 생일로 오늘 운세 열기','My free birth reading')}</span><b aria-hidden="true">→</b></span>
      </a>
      <a class="m-year-entry" href="/year/${day.y}/" data-ga-cta="home_annual">
        <span>${tr('내게 가장 좋은 달은 언제일까?', 'Which month looks best for me?')}</span>
        <b>${tr(`${day.y}년 무료로 보기`, `My free ${day.y} reading`)} <span aria-hidden="true">↗</span></b>
      </a>
      ${shortcuts ? paidShortcuts(day) : ''}
      </div>
      <div class="m-signs">
        <div class="m-heading"><h2>${tr('띠로 바로 보기','My sign')}</h2><a data-ga-cta="home_zodiac_entry" href="/tti/today/">${tr('생일 입력 없이','No birth date needed')}</a></div>
        <div class="m-zodiac">${ANIMAL_SLUG.map((slug,i)=>`<a data-ga-cta="home_zodiac_entry" href="/tti/today/${slug}/"><span style="background-image:url('/myod/zodiac/${slug}.webp')"></span>${tr(animalName(i)+'띠',animalName(i))}${badge(i)}</a>`).join('')}</div>
        ${shortcuts ? '' : `<div data-commerce-list="home_reports" data-commerce-item="${book.id}"><a class="m-banner" data-commerce-select href="/shop/bundle/">
          <span class="m-cover" data-edition="${promotion.year}">${promotion.year}</span><span><small>${tr(book.price+'원 · PDF',promotion.year+' EDITION')}</small><b>${esc(tr(promotion.title,'Fortune book · KRW '+book.price))}</b>${tr(promotion.description,'Preview your career outlook')}</span><i>↗</i>
        </a></div>`}
      </div>
    </div>
    <div class="m-heading"><h2>${tr('지금 궁금한 건','What’s on your mind?')}</h2><a href="#site-menu" data-dialog="site-menu">${tr('전체 보기','Explore')} ↗</a></div>
    <div class="m-picks">${picks.map(([url,title,img],i)=>`<a style="background-image:url('/myod/${img}.webp')" href="${url}" data-ga-cta="fun_card">${!i ? `<small>${tr('<span>은둔의 연금술사</span><em>예시</em>','Hermit alchemist')}</small>` : ''}<b>${title}${ko ? '' : ' <span>↗</span>'}</b></a>`).join('')}</div>
    ${ko && cfg?.questions ? editionShelf() : ''}
    <div class="m-heading"><h2>${tr('조금 더 멀리 보면','Looking ahead')}</h2></div>
    <div class="m-periods">${periods.map(([url,title])=>`<a data-ga-cta="period" href="${url}">${title}</a>`).join('')}</div>
    ${sellingCurrent ? `<p class="year-scope">올해 총운과 모든 점수, 최고점인 분야와 달의 풀이는 무료예요. 운세책 PDF는 ${book.price}원이에요.</p>` : ''}
    <div class="m-ranks">${ranks().map(([url,title])=>`<a data-ga-cta="fun_card" href="${url}">${uiIcon('trophy')} ${title} ↗</a>`).join('')}</div>
    ${[['/shop/',cfg?.questions ? tr('유료 운세', 'Choose a reading') : tr('운세책 · 궁합','Premium readings'),'chart'],['/saju/guide/',tr('사주, 어디서부터 볼까?','Getting started with Saju'),'night']].map(([url,title,img])=>`<a class="m-link" href="${url}" data-ga-cta="card"${ko && !cfg?.questions && url === '/shop/' ? ' aria-label="운세책 · 궁합 전체 보기"' : ''}><span style="background-image:url('/myod/${img}.webp')"></span>${title}<b>${ko && url === '/shop/' ? '<strong>전체 보기</strong> ' : ''}›</b></a>`).join('')}
  </div>`;
}
