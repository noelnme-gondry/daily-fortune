import { addDays, isoDate, parseReadingDate } from '../engine/core.js';

export const TIMING_DAYS = 30;
const lastDay = stamp => isoDate(addDays(parseReadingDate(stamp), TIMING_DAYS - 1));

// 오늘부터 30일을 새로 제안한다. 열린 비교에서 지난 날은 그 날을 포함해 30일간 다시 계산할 수 있다.
export function canCompareDay(stamp, today) {
  return Boolean(parseReadingDate(stamp)) && today <= lastDay(stamp) && stamp <= lastDay(today);
}

export function comparisonThrough(today, first, second) {
  if (first === second || !canCompareDay(first, today) || !canCompareDay(second, today)) return null;
  return lastDay([today, first, second].sort()[0]);
}
