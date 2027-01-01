import { ILJU_EXAMPLES } from '../content/ilju-examples.js';
import ILJU_DISTRIBUTIONS from '../content/ilju-distributions.js';
import { ZODIAC_BIRTH_GUIDE_DATE, ZODIAC_BIRTH_GUIDES } from '../content/guides-zodiac-birth.js';

// 본문 변경 이력. 빌드 날짜로 모든 페이지의 수정일을 덮지 않는다.
// 두 언어에 공통인 편집은 같은 경로로 조회하고 언어별 편집은 따로 기록한다.
export const CONTENT_BASE_DATE = '2026-10-16';
export const CONTENT_REVISIONS = Object.freeze([
  { date: '2027-01-02', match: /^\/(?:privacy|about|tojeong(?:\/\d{4})?|compatibility|lifetime|manseryeok)\/$/ },
  { date: '2027-01-01', match: /^\/(?:year|shop)\/$/ },
  { date: '2027-01-01', lang: 'en', match: /^\/shop\/bundle\/$/ },
  { date: '2026-12-20', match: /^\/year\/2026\/$/ },
  { date: ZODIAC_BIRTH_GUIDE_DATE, match: new RegExp(`^/guides/(?:${Object.values(ZODIAC_BIRTH_GUIDES).map(g => g.slug).join('|')})/$`) },
  { date: ZODIAC_BIRTH_GUIDE_DATE, match: new RegExp(`^/tti/\\d{4}/(?:${Object.keys(ZODIAC_BIRTH_GUIDES).join('|')})/$`) },
  { date: '2026-12-13', match: /^\/(?:guides|manseryeok)\/$/ },
  { date: '2026-12-09', match: /^\/(?:year\/2027|tti\/2027\/(?:horse|dragon)|manseryeok\/2026\/12)\/$/ },
  { date: '2026-12-09', lang: 'ko', match: new RegExp(`^/saju/ilju/(?:${Object.keys(ILJU_DISTRIBUTIONS).join('|')})/$`) },
  { date: '2026-12-07', match: /^\/(?:$|(?:year(?:\/202[67])?|tomorrow|tojeong(?:\/2027)?|tti\/(?:samjae|\d{4}(?:\/[^/]+)?)|saju\/(?:sipsin\/(?:pyeonjae|jeongjae|pyeongwan|jeonggwan)|ohaeng\/wood|sinsal\/hongran))\/$)/ },
  { date: '2026-12-02', lang: 'ko', match: new RegExp(`^/saju/ilju/(?:${Object.keys(ILJU_EXAMPLES).join('|')})/$`) },
  { date: '2026-12-02', match: /^\/(?:$|shop\/bundle\/$)/ },
  { date: '2026-11-29', match: /^\/(?:life-story|month|compatibility|shop\/compatibility|tti\/compatibility|tti\/\d{4}\/[^/]+|manseryeok\/\d{4}(?:\/\d{1,2})?|saju\/(?:ilju\/[^/]+|ilju-ranking|12unseong|glossary|(?:sipsin|sinsal|ohaeng)\/[^/]+))\/$/ },
  { date: '2026-11-26', match: /^\/(?:$|shop\/|year\/|tojeong\/|lifetime\/$|tti\/$|guides\/zodiac-samjae\/$)/ },
  { date: '2026-11-24', lang: 'ko', match: /^\/(?:$|saju\/sipsin\/pyeonjae\/$|tti\/samjae\/$)/ },
  { date: '2026-11-19', match: /^\/(?:year\/\d{4}\/|tti\/\d{4}\/[^/]+\/)$/ },
  { date: '2026-11-18', match: /^\/(?:$|shop\/|year\/|privacy\/)/ },
  { date: '2026-11-16', match: /^\/shop\// },
  { date: '2026-11-16', match: /^\/(?:$|(?:today|tomorrow|week|month|lifetime|manseryeok|compatibility|life-story|saju-ranking)\/$|year\/\d{4}\/|tti\/)/ },
  { date: '2026-11-14', match: /^\/(?:$|(?:today|tomorrow|week|month|lifetime|manseryeok|compatibility|life-story|saju-ranking)\/$|year\/\d{4}\/)/ },
  { date: '2026-11-10', match: /^\/(?:$|(?:today|tomorrow|about|contact|editorial|lifetime|manseryeok)\/$|tti\/(?:today|tomorrow)\/)/ },
  { date: '2026-11-07', match: /^\/(?:tti\/$|saju\/ilju\/[^/]+\/$)/ },
  { date: '2026-10-26', match: /^\/(?:$|today\/$|tomorrow\/$|guides\/$|guides\/(?:fortune-scores|zodiac-samjae)\/$)/ },
  { date: '2026-10-25', match: /^\/(?:guides\/|saju\/$)/ },
  { date: '2026-10-24', match: /^\/(?:$|guides\/|editorial\/|contact\/|about\/|privacy\/|saju\/|week\/|month\/|compatibility\/|saju-ranking\/)/ },
  { date: '2026-10-20', match: /^\/(?:tojeong(?:\/|$)|year(?:\/|$)|manseryeok(?:\/|$)|tti(?:\/|$)|today\/|tomorrow\/|week\/|month\/|lifetime\/|compatibility\/|life-story\/|saju-ranking\/)/ },
  { date: '2026-10-18', match: /^\/(?:about\/)/ },
]);
export function contentModified(path) {
  const base = path.replace(/^\/en(?=\/)/, '');
  const lang = path === base ? 'ko' : 'en';
  return CONTENT_REVISIONS.find(r => (!r.lang || r.lang === lang) && r.match.test(base))?.date || CONTENT_BASE_DATE;
}
export const LATEST_CONTENT_DATE = CONTENT_REVISIONS.reduce((date, r) => r.date > date ? r.date : date, CONTENT_BASE_DATE);

export const FIRST_ARCHIVE_YEAR = 2026;
export function retainedYears(currentYear) {
  return Array.from({ length: Math.max(2, currentYear + 2 - FIRST_ARCHIVE_YEAR) }, (_, i) => FIRST_ARCHIVE_YEAR + i);
}
