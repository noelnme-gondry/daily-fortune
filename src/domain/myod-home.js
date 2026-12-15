import { addDays } from '../engine/core.js';
import { bandOf, day, dayReadingFactors } from '../engine/fortune.js';
import { sampleCopy, followUp } from '../content/myod-home.js';

function options(cats) {
  // Stable sort preserves the original order on ties without reordering the other six areas.
  const [top, next] = [...cats].sort((a, b) => b.score - a.score);
  return { top, alternate: top.score - next.score <= 5 ? next : null };
}

function featured(chart, reading) {
  const today = options(reading.cats);
  // Walk back only while yesterday could have shown today's leader. No monthly reset
  // or per-visitor state, so cached pages and a direct visit agree across midnight.
  const history = [today];
  let earlier = reading.date;
  while (history.at(-1).alternate && earlier.y > 1900) {
    earlier = addDays(earlier, -1);
    const previous = options(dayReadingFactors(chart, earlier));
    const key = history.at(-1).top.key;
    if (previous.top.key !== key && previous.alternate?.key !== key) break;
    history.push(previous);
  }
  const pick = history.reverse().reduce((last, { top, alternate }) =>
    alternate && last?.key === top.key ? alternate : top, null);
  return { pick, today };
}

export function homePick(chart, reading) {
  const { pick, today } = featured(chart, reading);
  const { key, score, reading: { outlook } } = pick;
  const tag = pick !== today.top ? '오늘의 픽' : score === today.alternate?.score ? '공동 최고점' : '최고점';
  const versions = sampleCopy[outlook];
  // Rotate only on actual appearances of this outlook in the month's public example.
  let occurrence = 0;
  if (versions?.length > 1) {
    for (let d = 1; d < reading.date.d; d++) {
      const prior = day(chart, { ...reading.date, d });
      if (featured(chart, prior).pick.reading.outlook === outlook) occurrence++;
    }
  }
  const copy = versions
    ? versions[occurrence % versions.length]
    : outlook.replace(/입니다\.$/, '이야.') + ' ' + followUp[key][['high', 'good'].includes(bandOf(score)) ? 1 : 0];
  return { key, tag, copy };
}
