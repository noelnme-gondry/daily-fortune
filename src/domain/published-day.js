import { isoDate } from '../engine/core.js';
import { laterStory } from './later-voice.js';
import { lifeStage } from './life-stage.js';
import { myodDailyReadings } from './myod-daily.js';
import { publishedReading } from './published-reading.js';

// 공개 예시와 개인 결과는 같은 근거에서 같은 원고를 고른다. 만 65세부터는 같은 근거를 그 나이의 생활로 풀어 쓴다.
export function publishedDay(chart, report, period = 'today') {
  const later = lifeStage(chart.birth, report.date) === 'later';
  return myodDailyReadings(chart, report, period).map(({ evidence, practice, later: dailyPair }, i) => {
    const { key, score, reading } = report.cats[i];
    const story = publishedReading({ key, score, evidence, practice }, period);
    return { ...(later ? laterStory(key, story, { score, evidence, seed: isoDate(report.date), later: dailyPair }) : story), change: reading.change };
  });
}
