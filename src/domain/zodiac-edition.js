import { DAY_MS, fromUTC } from '../engine/core.js';
import { dayPillar } from '../engine/calendar.js';
import { ttiDayState } from '../engine/tti.js';
import { zodiacDayFields } from './zodiac-day-detail.js';

// One cell for each (day, sign). Cells sharing an edition must be at
// least 15 days apart for a sign and cannot fall on the same date.
// The calendar repeats every 60 days, including the December/January seam.
let fields;
const editions = new Map();
function assign(key, theme, length) {
  fields ??= Array.from({ length: 60 }, (_, d) => {
    const pillar = dayPillar(fromUTC(d * DAY_MS));
    return Array.from({ length: 12 }, (_, sign) => {
      const { rel, e, es } = ttiDayState(sign, pillar);
      return zodiacDayFields(rel, e, es);
    });
  });
  const cells = [];
  for (const [day, signs] of fields.entries()) {
    signs.forEach((row, sign) => {
      if (row[key] === theme) cells.push({day, sign, adjacent: [], used: 0, color: -1});
    });
  }
  for (const a of cells) for (const b of cells) {
    const diff = Math.abs(a.day - b.day);
    if (a !== b && (!diff || (a.sign === b.sign && Math.min(diff, 60 - diff) <= 14))) a.adjacent.push(b);
  }
  // Constrain the busiest cells first. Break ties by the least-used story.
  const usage = Array(length).fill(0);
  const result = new Int8Array(60 * 12).fill(-1);
  for (let n = 0; n < cells.length; n++) {
    let next, best = -1;
    for (const cell of cells) {
      if (cell.color >= 0) continue;
      let count = 0;
      for (let mask = cell.used; mask; mask &= mask - 1) count++;
      const rank = count * 100 + cell.adjacent.length;
      if (rank > best) { best = rank; next = cell; }
    }
    const color = usage.reduce((pick, count, i) => !(next.used & (1 << i)) && (pick < 0 || count < usage[pick]) ? i : pick, -1);
    if (color < 0) throw Error('More zodiac stories required: ' + key + theme);
    usage[color]++;
    next.color = color;
    result[next.day * 12 + next.sign] = color;
    for (const other of next.adjacent) other.used |= 1 << color;
  }
  return result;
}

export function zodiacEdition(sign, cycle, key, theme, length) {
  const group = key + ':' + theme;
  if (!editions.has(group)) editions.set(group, assign(key, theme, length));
  const day = ((cycle % 60) + 60) % 60;
  const index = editions.get(group)[day * 12 + sign];
  if (index < 0) throw Error('Inconsistent zodiac theme: ' + group);
  return index;
}
