import { conversationStories, zodiacStories } from '../content/myod-zodiac.js';
import { zodiacAreaStories } from '../content/myod-zodiac-areas.js';
import { ELEMENT_THEME } from '../content/reading-actions.js';
import T from '../content/text.js';
import { BR_H, BR_K, STEM_H, STEM_K, josa, pillarKo } from '../engine/core.js';
import { dayPillar } from '../engine/calendar.js';
import { zodiacTone } from './reading.js';
import { zodiacDayFields } from './zodiac-day-detail.js';
import { zodiacEdition } from './zodiac-edition.js';

function context(r, date, word) {
  const { branch, stem } = r.detailContext;
  const day = dayPillar(date);
  const field = josa(T.catName[r.focus], '을/를');
  const name = r.animal + '띠';
  if (r.rel === '없음') {
    const theme = branch === stem
      ? '둘 다 ' + name + '에겐 ' + ELEMENT_THEME[branch][0] + ' 쪽으로 읽혀.'
      : '첫 글자는 ' + ELEMENT_THEME[stem][0] + ', 둘째 글자는 ' + ELEMENT_THEME[branch][0] + ' 쪽으로 읽혀.';
    const letters = `${STEM_K[day.s]}(${STEM_H[day.s]})와 ${BR_K[day.b]}(${BR_H[day.b]})`;
    const meaning = branch === 3 && stem === 3 && r.behavior === 'lead-with-conclusion'
      ? '둘 다 책임과 순서가 중요한 기운으로 읽혀. 일을 부탁할 때 누가 뭘 정해야 하는지 먼저 짚어 보라는 뜻이야.'
      : theme + ' 그래서 ' + field + ' 먼저 봤어.';
    return `${word}은 ${name}와 뚜렷한 합충이 없어. ${word}의 두 글자, ${letters}를 살펴봤어. ${meaning}`;
  }
  if (r.rel === '같음') return `${pillarKo(day)}일은 ${name}와 지지가 같아. 익숙한 사람을 대하는 내 모습에 주목해서 ${field} 먼저 봤어.`;
  return `${name}의 ${josa(BR_K[r.tti], '과/와')} ${pillarKo(day)}일의 ${josa(BR_K[day.b], '은/는')} ‘${r.rel}’ 관계야. 이 관계를 바탕으로 ${field} 먼저 봤어.`;
}

const onDate = (text, period) => period === 'tomorrow' ? text.replaceAll('오늘', '내일') : text;

export function myodZodiacSummary(r, period) {
  const alternate = Math.floor(r.detailContext.cycle / 12) % 2 === 0 && conversationStories[r.behavior];
  const copy = (alternate || zodiacStories[r.behavior])[zodiacTone(r.score)];
  const story = onDate(copy.story, period);
  const outlook = T.catName[r.focus] + ' · ' + story.split(/(?<=[.!?])\s+/)[0];
  return { title: onDate(copy.title, period), story, outlook };
}

export function myodZodiacDetail(r, date, period, preview = false) {
  const { cycle, branch, stem } = r.detailContext;
  const areas = {};
  if (!preview) {
    for (const [key, theme] of Object.entries(zodiacDayFields(r.rel, branch, stem))) {
      const choices = zodiacAreaStories[key][theme];
      const index = zodiacEdition(r.tti, cycle, key, theme, choices.length);
      areas[key] = onDate(choices[index], period);
    }
  }
  return { ...myodZodiacSummary(r, period), areas, context: context(r, date, period === 'tomorrow' ? '내일' : '오늘') };
}
