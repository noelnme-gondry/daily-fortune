import { myodDailyReadings } from './myod-daily.js';
import { publishedReading } from './published-reading.js';

// 공개 예시와 개인 결과는 같은 근거에서 같은 원고를 고른다.
export function publishedDay(chart, report, period = 'today') {
  return myodDailyReadings(chart, report, period).map(({ evidence }, i) => {
    const { key, score, reading } = report.cats[i];
    return { ...publishedReading({ key, score, evidence }, period), change: reading.change };
  });
}
