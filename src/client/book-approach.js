// 오늘의 운세에서 같은 탭으로 넘어온 분야만 한 번 전달한다. URL·분석 이벤트와 분리한다.
const key = 'myod:book-approach';

export function rememberBookArea(link, area, year) {
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target === '_blank') return;
    try {
      sessionStorage.setItem(key, JSON.stringify({ area: area(), year, at: Date.now() }));
    } catch { /* 저장이 차단돼도 목차로 이동한다. */ }
  });
}

export function takeBookArea(year) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    sessionStorage.removeItem(key);
    const ref = new URL(document.referrer);
    if (ref.origin !== location.origin || ref.pathname !== '/today/' || location.hash !== '#book-contents') return;
    const entry = JSON.parse(raw);
    const age = Date.now() - entry.at;
    if (entry.year === year && age >= 0 && age < 120000) return entry.area;
  } catch { /* 직접 방문과 동일하게 일반 목차를 보여준다. */ }
}
