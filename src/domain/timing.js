import { addDays, dow, DOW_K, isoDate } from '../engine/core.js';
import { day } from '../engine/fortune.js';
import { publishedDay } from './published-day.js';
import T from '../content/text.js';
import { TIMING_DAYS } from './timing-window.js';

export const timingQuestions = {
  career: '팀에 새 제안을 언제 꺼낼까?',
  money: '이번 달 지출은 언제 점검할까?',
  love: '먼저 만나자고 언제 말할까?',
  move: '새로 갈 곳을 언제 둘러볼까?',
  health: '바쁜 일정 사이, 언제 쉬어 갈까?',
  social: '미뤘던 대화를 언제 시작할까?',
  study: '준비한 글을 언제 보여 줄까?',
};

export const timingArea = key => Object.hasOwn(timingQuestions, key) ? key : 'career';
export const timingDate = d => `${d.m}월 ${d.d}일 (${DOW_K[dow(d)]})`;

// 기존 일간 점수를 날짜별로 모은다. 비교를 위한 추가 가중치는 없다.
export function timingDays(chart, start, length = TIMING_DAYS) {
  return Array.from({ length }, (_, i) => {
    const date = addDays(start, i);
    const report = day(chart, date, 'dated');
    const stories = publishedDay(chart, report, 'dated');
    const areas = Object.fromEntries(report.cats.map(({ key, score }, index) => [key, {
      score, reason: stories[index].reason, outlook: stories[index].scene,
    }]));
    return { date: isoDate(date), label: timingDate(date), areas };
  });
}

export function topDates(days, area) {
  return [...days].sort((a, b) => b.areas[area].score - a.areas[area].score).slice(0, 3);
}

export function compareDates(a, b, area) {
  const diff = a.areas[area].score - b.areas[area].score;
  if (!diff) return `두 날 모두 ${T.catName[area]} ${a.areas[area].score}점이에요. 일정이 더 편한 날을 골라보세요.`;
  return `${(diff > 0 ? a : b).label}에는 ${T.catName[area]}이 ${Math.abs(diff)}점 더 높아요.`;
}
