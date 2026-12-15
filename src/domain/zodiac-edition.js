import { DAY_MS, fromUTC } from '../engine/core.js';
import { dayPillar } from '../engine/calendar.js';
import { ttiDayState } from '../engine/tti.js';
import { zodiacDayFields } from './zodiac-day-detail.js';

// 간지는 60일마다 같아진다. 분야·주제별로 몇 번째 등장인지 세고
// 다음 60일에도 그 순번을 이어간다. 조회 이력, 시간대, 탭 순서에 의존하지 않는다.
const periods = new Map();
function periodFor(sign) {
  if (periods.has(sign)) return periods.get(sign);
  const totals = {};
  const days = Array.from({ length: 60 }, (_, i) => {
    const { rel, e, es } = ttiDayState(sign, dayPillar(fromUTC(i * DAY_MS)));
    const fields = zodiacDayFields(rel, e, es);
    const positions = {};
    for (const [key, theme] of Object.entries(fields)) {
      const counts = totals[key] ??= [0, 0, 0, 0, 0];
      positions[key] = counts[theme]++;
    }
    return positions;
  });
  const period = { totals, days };
  periods.set(sign, period);
  return period;
}

export function zodiacEdition(sign, cycle, key, theme, length) {
  const { days, totals } = periodFor(sign);
  const block = Math.floor(cycle / 60);
  const position = block * totals[key][theme] + days[cycle - block * 60][key] + sign;
  return ((position % length) + length) % length;
}
