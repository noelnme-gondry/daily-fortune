import { TOJEONG_RANGE } from './tojeong-range.js';

export const BOOK_BIRTH_HINT = `토정비결이 포함된 운세책은 ${TOJEONG_RANGE.min}년생부터 이용할 수 있어요.`;
export function bookBirthError(person) {
  return person.y < TOJEONG_RANGE.min || person.y > TOJEONG_RANGE.max ? BOOK_BIRTH_HINT : '';
}

// 한국 날짜 기준. 2027년판만 6월 말까지 판매하고 이후 기존 연도 규칙으로 복귀한다.
export function bundleYear(today) {
  return today.y === 2027 && today.m <= 6 ? today.y : today.y + 1;
}

export const knownOrderYear = value => Number.isInteger(value) && value >= 1000 && value <= 9999;

// 제목과 파일명에는 주문에 기록된 연도만 쓴다.
export function bookYearLabel(targetYear, tojeongYear) {
  if (knownOrderYear(targetYear) && targetYear === tojeongYear) return `${targetYear}년`;
  return [knownOrderYear(targetYear) && `연간 ${targetYear}년`,
    knownOrderYear(tojeongYear) && `토정비결 ${tojeongYear}년`].filter(Boolean).join(' · ');
}

// 무료 토정비결에서 운세책으로 넘기는 값은 4부의 기준 연도뿐이다.
export const tojeongBookYears = today => [today.y, today.y + 1];
export const tojeongBookPath = year => `/shop/bundle/?tojeongYear=${year}`;

export function requestedTojeongYear(search, years) {
  const query = new URLSearchParams(search);
  const values = query.getAll('tojeongYear');
  if (query.has('fresh') || values.length !== 1) return;
  return years.find(y => String(y) === values[0]);
}
