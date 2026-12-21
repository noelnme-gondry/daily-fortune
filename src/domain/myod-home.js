import { dailyStories } from '../content/myod-daily.js';
import { addDays, hash, isoDate } from '../engine/core.js';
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

const drafts = new WeakMap();
function draft(chart, reading) {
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
  return { key, tag, copy, score };
}

// Use the public example's real area and band. Preserve approved feature
// copy on first use, even across month boundaries and cold page renders.
export function homePick(chart, reading) {
  if (!drafts.has(chart)) drafts.set(chart, new Map());
  const cached = drafts.get(chart);
  const at = date => {
    const k = isoDate(date);
    if (!cached.has(k)) {
      if (cached.size >= 32) cached.delete(cached.keys().next().value);
      cached.set(k, draft(chart, date === reading.date ? reading : day(chart, date)));
    }
    return cached.get(k);
  };
  const parts = text => text.split(/(?<=[.?!])\s+/);
  const firstDay=Math.floor(Date.UTC(reading.date.y,reading.date.m-1,reading.date.d)/86400000);
  // Replay only the neighboring slots of the immutable calendar. Reserve
  // published alternatives too, including at the boundary of a fortnight.
  const memo = new Map();
  function select(i) {
    if (memo.has(i)) return memo.get(i);
    const {key, tag, score, copy}=at(addDays(reading.date,i));
    const blocked = new Set();
    const position = ((firstDay+i)%28+28)%28;
    for(let j=1;j<=14;j++) {
      const row = j<=position ? select(i-j) : at(addDays(reading.date,i-j));
      for(const line of parts(row.copy)) blocked.add(line);
      if(j+position>=28) for (const line of parts(select(i+j).copy)) blocked.add(line);
    }
    const fresh = text => parts(text).every(s=>!blocked.has(s));
    const band=['low','mid','good','high'].indexOf(bandOf(score));
    const options = fresh(copy) ? [copy] : dailyStories[key]
      .filter(([span])=>band>=+span[0]&&band<=+span[1])
      .map(([, , , title, , action])=>title+' '+action)
      // 홈의 짧은 구어체 예비 문장에 설명형 존댓말 원고가 섞이지 않도록 한다.
      .filter(t=>parts(t).length===2 && !/(?:니다|세요)\./.test(t) && fresh(t));
    const pick = { key, tag, copy: options[(hash(key)+firstDay+i)%options.length] ?? copy };
    memo.set(i,pick);
    return pick;
  }
  return select(0);
}
