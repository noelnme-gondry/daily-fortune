import { isoDate, todayKST } from '../engine/core.js';

const storageKey = 'myod:timing:bookmark:1';
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

// 사용자가 직접 고른 분야와 날짜만 저장하며 출생 정보·점수는 남기지 않는다.
export function readBookmark(today = isoDate(todayKST())) {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey));
    if (!value || typeof value.area !== 'string') return null;
    if (![value.first, value.second, value.through].every(validDate) || value.first === value.second) return null;
    if (value.through < today) {
      localStorage.removeItem(storageKey);
      return null;
    }
    return value;
  } catch { return null; }
}

export function saveBookmark(value) {
  try {
    if (value) localStorage.setItem(storageKey, JSON.stringify(value));
    else localStorage.removeItem(storageKey);
    return true;
  } catch { return false; }
}

export function showBookmark(front) {
  const bar = document.createElement('aside');
  bar.className = 'q-resume';
  bar.innerHTML = '<a>저장한 두 날 다시 비교하기 ↗</a><button type="button">홈에서 지우기</button><span role="status"></span>';
  const link = bar.querySelector('a');
  const display = () => {
    const saved = readBookmark();
    if (!saved) {
      bar.remove();
      return;
    }
    link.href = '/month/#compare';
    if (!bar.isConnected) front.after(bar);
  };
  bar.querySelector('button').addEventListener('click', () => {
    if (!saveBookmark(null)) {
      bar.querySelector('span').textContent = '지우지 못했어요. 브라우저 저장 설정을 확인해 주세요.';
      return;
    }
    bar.remove();
    front.querySelector('a')?.focus();
  });
  display();
  window.addEventListener('pageshow', display);
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) display();
  });
}
