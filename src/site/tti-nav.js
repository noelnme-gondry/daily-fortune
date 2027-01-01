import { tr } from '../i18n/runtime.js';
import { siteText } from './copy.js';
import { pillarLabel, yearPillar } from '../engine/index.js';
import { uiIcon } from './icons.js';
export function ttiNav(ctx, path) {
  const y = ctx.today.y;
  const items = [
    ['/tti/today/', tr('띠별 오늘의 운세', 'Today’s zodiac fortune'), siteText('내 띠의 오늘 흐름'), tr('오늘', 'Today')],
    ['/tti/tomorrow/', tr('띠별 내일의 운세', 'Tomorrow’s zodiac fortune'), tr('내 띠의 내일 흐름', 'Tomorrow for your sign'), tr('내일', 'Tomorrow')],
    ...[...ctx.years.filter(yr => yr < y), y, y + 1].map((yr) => [`/tti/${yr}/`, `${yr}${siteText("년 운세")}`, `${pillarLabel(yearPillar(yr))}${siteText("년 월별 흐름")}`, yr]),
    ['/tti/samjae/', siteText('삼재 확인'), siteText('올해와 내년 삼재'), tr('삼재', 'Samjae')],
    ['/tti/compatibility/', siteText('띠 궁합'), siteText('12띠 관계 살펴보기'), tr('궁합', 'Compatibility')],
  ];
  const links = items.map(([href, name, description, short]) => {
    let current = '';
    if (path === href) current = ' aria-current="page"';
    else if (path.startsWith(href)) current = ' aria-current="location"';
    return `<a class="card link-card" href="${href}"${current} aria-label="${name}" data-short="${short}">${uiIcon(href.includes('compatibility') ? 'help' : 'book')}<b>${name}</b><span>${description}</span></a>`;
  });
  return `<nav class="tti-nav" aria-label="${siteText("띠별 운세 메뉴")}">${links.join('')}</nav>`;
}
