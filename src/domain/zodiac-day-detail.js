import { BR_EL, relKey } from '../engine/core.js';
import { ZODIAC_DAY_AREAS } from '../content/zodiac-day-areas.js';
import { ZODIAC_DAY_STORIES } from '../content/zodiac-day-stories.js';
import { tr } from '../i18n/runtime.js';

// Match the relationship of the two branches to a social reading. Element-based
// fields use the existing day-branch and day-stem relationships, without extra scores.
const relationshipTheme = {
  합: 0, 삼합: 0, 같음: 1, 형: 1, 원진: 2, 해: 2, 충: 3, 파: 3, 없음: 4,
};

export function zodiacDayFields(rel, branch, stem) {
  const relationship = relationshipTheme[rel];
  return {
    money: branch, career: stem, love: relationship, social: relationship,
    study: stem, health: branch, move: relationship === 3 ? 3 : branch,
  };
}

export function zodiacDayDetail({ tti, rel, behavior, outlookBody, advice, caution, detailContext: { branch, stem, dayBranch, cycle } }) {
  const fields = zodiacDayFields(rel, branch, stem);
  const relationship = fields.social;
  // Up to three signs can share all seven calculated field themes on one day.
  // Four combinations of love/social editions keep their paragraphs distinct.
  let peer = 0;
  for (let sign = 0; sign < tti; sign++) {
    if (BR_EL[sign] === BR_EL[tti] && relationshipTheme[relKey(dayBranch, sign)] === relationship) peer++;
  }
  const combination = ((Math.floor(cycle / 2) + peer) % 4 + 4) % 4;
  return {
    story: [outlookBody, tr(...ZODIAC_DAY_STORIES[behavior]), advice, caution].join(' '),
    areas: Object.entries(fields).map(([key, index]) => {
      // Each date uses only even or only odd editions across all twelve signs.
      const pair = key === 'love' ? combination % 2 : key === 'social' ? Math.floor(combination / 2) : 0;
      const edition = Math.abs(cycle % 2) + pair * 2;
      return { key, text: tr(...ZODIAC_DAY_AREAS[key][index][edition]) };
    }),
  };
}
