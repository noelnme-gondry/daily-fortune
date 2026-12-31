import { isoDate } from '../engine/core.js';
import { studentStory } from './student-voice.js';
import { laterStory } from './later-voice.js';
import { lifeStage } from './life-stage.js';
import { myodDailyReadings } from './myod-daily.js';
import { publishedReading } from './published-reading.js';

// 공개 예시와 개인 결과는 같은 근거에서 같은 원고를 고른다. 만 65세부터는 같은 근거를 그 나이의 생활로 풀어 쓴다.
export function publishedDay(chart, report, period = 'today') {
  const age = lifeStage(chart.birth, report.date);
  return myodDailyReadings(chart, report, period).map(({ evidence, practice, student, later: dailyPair }, i) => {
    const { key, score, reading } = report.cats[i];
    const story = publishedReading({ key, score, evidence, practice }, period);
    const options = { score, evidence, seed: isoDate(report.date) };
    const readingForAge = age === 'student' ? studentStory(key, story, { ...options, pair: student })
      : age === 'later' ? laterStory(key, story, { ...options, later: dailyPair }) : story;
    return { ...readingForAge, change: reading.change };
  });
}
