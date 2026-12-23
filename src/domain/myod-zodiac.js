import T from '../content/text.js';
import { pillarKo, STEM_K, STEM_H, BR_K, BR_H, josa } from '../engine/core.js';
import { dayPillar } from '../engine/calendar.js';
import { ZODIAC_DAY_STORIES } from '../content/zodiac-day-stories.js';
import { zodiacAreaStories } from '../content/myod-zodiac-areas.js';
import { passages } from '../content/reading-editions.js';
import { themes, relations } from '../content/zodiac-interpretations.js';
import { zodiacDayFields } from './zodiac-day-detail.js';
import { zodiacEdition } from './zodiac-edition.js';

const elements = ['peer', 'expression', 'wealth', 'duty', 'learning'];
const bonds = ['peer','expression','learning','change','pace'];
const subject = (key, theme) => ['love','social'].includes(key) ? bonds[theme] : elements[theme];

function field(r, key, theme) {
  const choices = zodiacAreaStories[key][theme];
  return choices[zodiacEdition(r.tti, r.detailContext.cycle, key, theme, choices.length)];
}

export function myodZodiacSummary(r, period) {
  const { branch, stem, theme } = r.detailContext;
  const area = zodiacDayFields(r.rel, branch, stem)[r.focus];
  const detail = passages[r.focus][subject(r.focus, area)][r.score >= 60 ? 0 : 1];
  const title = themes[theme] || detail.split('. ')[0] + '.';
  const subjectLine = relations[r.rel] || detail;
  const dayStory = ZODIAC_DAY_STORIES[r.behavior][0];
  const story = (dayStory + ' ' + subjectLine).replaceAll('오늘',period === 'tomorrow' ? '내일' : '오늘');
  const outlook = T.catName[r.focus] + ' · ' + dayStory.split('. ')[0] + '.';
  return { title, story, outlook: period === 'tomorrow' ? outlook.replaceAll('오늘','내일') : outlook };
}

export function myodZodiacDetail(r, date, period, preview = false) {
  const { branch, stem } = r.detailContext;
  const areas = {};
  if (!preview) {
    for (const [key, theme] of Object.entries(zodiacDayFields(r.rel, branch, stem))) {
      areas[key] = field(r, key, theme);
    }
  }
  const relation = r.rel === '없음' ? '뚜렷한 합충이 없습니다' : r.rel === '같음' ? '지지가 같습니다' : r.rel + ' 관계입니다';
  const day = dayPillar(date);
  const context = `${pillarKo(day)}일의 두 글자는 ${STEM_K[day.s]}(${STEM_H[day.s]})${josa(STEM_K[day.s], '과/와').slice(-1)} ${BR_K[day.b]}(${BR_H[day.b]})입니다. 이날의 지지는 ${r.animal}띠와 ${relation}. ${josa(T.catName[r.focus], '을/를')} 중심으로 살펴본 ${r.animal}띠의 공통 운세입니다.`;
  return { ...myodZodiacSummary(r, period), areas, context };
}
