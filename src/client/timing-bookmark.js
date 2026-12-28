import { isoDate, parseReadingDate, todayKST } from '../engine/core.js';
import { comparisonThrough } from '../domain/timing-window.js';

const storageKey = 'myod:timing:bookmark:1';

// 사용자가 직접 고른 분야와 날짜만 저장하며 출생 정보·점수는 남기지 않는다.
export function bookmarkState(today = isoDate(todayKST())) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return { value: null };
    const value = JSON.parse(raw);
    if (!value || typeof value.area !== 'string' || ![value.first, value.second, value.through]
      .every(stamp => typeof stamp === 'string' && parseReadingDate(stamp))) return { value: null };
    const limit = comparisonThrough(today, value.first, value.second);
    if (!limit || value.through < today) {
      if (localStorage.getItem(storageKey) === raw) localStorage.removeItem(storageKey);
      return { value: null, expired: true };
    }
    // 교체일을 기준으로 기한이 늘어난 구판 저장분도 복원 가능한 날까지만 보여 준다.
    if (value.through > limit) value.through = limit;
    return { value };
  } catch { return { value: null }; }
}

export const readBookmark = today => bookmarkState(today).value;

export function sameBookmark(a, b) {
  return a === b || Boolean(a && b && a.area === b.area && a.first === b.first &&
    a.second === b.second && a.through === b.through);
}

export function watchBookmark(display) {
  window.addEventListener('pageshow', () => display());
  window.addEventListener('focus', () => display());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') display();
  });
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) display();
  });
}

// 누르기 시작한 뒤 다른 탭의 알림이 도착해도 원래 동작을 반대로 실행하지 않는다.
export function bindBookmarkAction(button, displayed, run) {
  let pressed;
  const start = () => { pressed = displayed(); };
  const cancel = () => { pressed = undefined; };
  button.addEventListener('pointerdown', start);
  button.addEventListener('pointercancel', cancel);
  button.addEventListener('blur', cancel);
  button.addEventListener('keydown', e => {
    if (e.repeat && e.key === 'Enter') e.preventDefault();
    if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) start();
  });
  button.addEventListener('click', () => {
    const expected = pressed === undefined ? displayed() : pressed;
    cancel();
    run(expected);
  });
}

export function saveBookmark(value, expected) {
  try {
    const today = isoDate(todayKST());
    if (!sameBookmark(expected, readBookmark(today))) return 'changed';
    if (value) {
      const {area, first, second} = value;
      const through = comparisonThrough(today, first, second);
      if (!through) return 'expired';
      localStorage.setItem(storageKey, JSON.stringify({area, first, second, through}));
    } else localStorage.removeItem(storageKey);
    return 'saved';
  } catch { return 'blocked'; }
}

export function showBookmark(front) {
  const bar = document.createElement('aside');
  bar.className = 'q-resume';
  bar.innerHTML = '<a>저장한 두 날 다시 비교하기 ↗</a><button type="button">홈에서 지우기</button><span role="status"></span>';
  const link = bar.querySelector('a');
  const status = bar.querySelector('span');
  const notice = document.createElement('p');
  notice.dataset.compareExpired = '';
  notice.className = 'hint';
  notice.setAttribute('role','status');
  notice.tabIndex = -1;
  notice.textContent = '저장한 두 날의 비교 기간이 끝났어요. 새 날짜를 골라 주세요.';
  let shown;
  const display = () => {
    const today = isoDate(todayKST());
    const {value, expired} = bookmarkState(today);
    if (!sameBookmark(shown, value)) status.textContent = '';
    if (expired || (!value && shown?.through < today)) {
      if (!notice.isConnected) front.after(notice);
    } else if (value) notice.remove();
    shown = value;
    if (!shown) {
      if (bar.contains(document.activeElement)) (notice.isConnected ? notice : front.querySelector('a'))?.focus();
      bar.remove();
      return;
    }
    link.href = '/month/#compare';
    if (!bar.isConnected) front.after(bar);
  };
  link.addEventListener('click', event => {
    display();
    if (!shown) event.preventDefault();
  });
  bindBookmarkAction(bar.querySelector('button'), () => shown, expected => {
    const result = saveBookmark(null, expected);
    display();
    if (result === 'changed') status.textContent = '저장한 비교가 바뀌었어요. 다시 확인해 주세요.';
    if (result === 'blocked') status.textContent = '지우지 못했어요. 브라우저 저장 설정을 확인해 주세요.';
  });
  display();
  watchBookmark(display);
}
