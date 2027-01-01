import { trackedShareUrl } from './share-tracking.js';

export function friendInvitation(origin, year) {
  const path = Number.isInteger(year) ? '/year/' + year + '/' : '/year/';
  return trackedShareUrl(new URL(path, new URL(origin).origin), 'copy', 'friend');
}

// 날짜·공개 도구 주소만 들어간 한 번의 로컬 일정. 이름·선택 분야·주문 주소는 넣지 않는다.
export function nextMonthFile(origin, today, now = new Date()) {
  const first = new Date(Date.UTC(today.y, today.m, 1)).toISOString().slice(0, 10).replaceAll('-', '');
  const stamp = now.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z';
  const link = new URL('/month/#compare', new URL(origin).origin).href;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MYOD//Monthly//KO', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:myod-' + first + '@makeyourownday-fortune.com', 'DTSTAMP:' + stamp,
    'DTSTART;VALUE=DATE:' + first, 'DURATION:P1D', 'SUMMARY:이번 달 날짜 두 개 비교하기',
    'URL:' + link, 'DESCRIPTION:' + link, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
