// 책력처럼 지면 맨 위에 싣는 오늘의 날짜·음력·일진. 날마다 바뀌어 다시 올 이유가 된다.
import { STEM_H, BR_H, STEM_K, BR_K, STEM_EL, BR_EL, STEM_SLUG, BR_SLUG, josa } from '../engine/core.js';
import { dayPillar, lunarOf } from '../engine/calendar.js';
import { tr } from '../i18n/runtime.js';

const WEEK_KO = ['일', '월', '화', '수', '목', '금', '토'];
const WEEK_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// 오행을 생활의 말로: 목·화·토·금·수 → 나무·불·흙·쇠·물
const NATURE_KO = ['나무', '불', '흙', '쇠', '물'];
const NATURE_EN = ['wood', 'fire', 'earth', 'metal', 'water'];

export function almanacParts(o) {
  const p = dayPillar(o), lunar = lunarOf(o);
  const week = new Date(Date.UTC(o.y, o.m - 1, o.d)).getUTCDay();
  const se = STEM_EL[p.s], be = BR_EL[p.b];
  const nature = se === be
    ? tr(`${NATURE_KO[se]}의 기운이 겹친 날`, `a doubled ${NATURE_EN[se]} day`)
    : tr(`${josa(NATURE_KO[se], '과/와')} ${NATURE_KO[be]}의 날`, `${NATURE_EN[se]} meets ${NATURE_EN[be]}`);
  return {
    ganji: STEM_H[p.s] + BR_H[p.b],
    date: tr(`${o.m}월 ${o.d}일 ${WEEK_KO[week]}요일`, `${WEEK_EN[week]}, ${MONTH_EN[o.m - 1]} ${o.d}`),
    lunar: lunar ? tr(`음력 ${lunar.leap ? '윤' : ''}${lunar.m}월 ${lunar.d}일`, `lunar ${lunar.leap ? 'leap ' : ''}month ${lunar.m}, day ${lunar.d}`) : '',
    day: tr(`오늘은 ${STEM_K[p.s]}${BR_K[p.b]}일, ${nature}`, `Today is the ${STEM_SLUG[p.s]}-${BR_SLUG[p.b]} day: ${nature}`),
  };
}

export function almanacStrip(o) {
  const a = almanacParts(o);
  return `<div class="almanac" data-almanac><div class="wrap"><p><b>${a.date}</b>${a.lunar ? ` · ${a.lunar}` : ''}<br>${a.day}</p><span class="almanac-ganji" lang="zh-Hant" aria-hidden="true">${a.ganji}</span></div></div>`;
}
