import { track } from './analytics.js';
import { isEdition } from '../content/editions.js';
import { pendingProfileChanges, readingVisit, sameProfile, sessionLoad } from './profile.js';

// 직접 고른 분야만 이 탭에서 잠시 기억한다. 저장 인물·점수·출생 정보는 복사하지 않는다.
const lastArea = 'myod:reading-area';
function sameReader(person) {
  if (!person || sessionStorage.getItem('ohaeng:save-device') === 'false' || pendingProfileChanges()) return false;
  const current = sessionLoad('a');
  return sameProfile(person, current) && (!person.profileId || person.profileId === current.profileId);
}
export function rememberArea(area, person) {
  try {
    sessionStorage.removeItem(lastArea);
    if (!isEdition(area) || !sameReader(person)) return;
    const visit = readingVisit(true);
    if (visit) sessionStorage.setItem(lastArea, JSON.stringify({ visit, area, at: Date.now() }));
  } catch { /* 저장이 차단돼도 분야를 바꿀 수 있다. */ }
}

export function recentArea(person) {
  try {
    const entry = JSON.parse(sessionStorage.getItem(lastArea));
    if (!entry) return;
    const age = Date.now() - entry.at;
    if (age >= 0 && age < 30 * 60000 && isEdition(entry.area) && sameReader(person) &&
        entry.visit && entry.visit === readingVisit()) return entry.area;
    sessionStorage.removeItem(lastArea);
  } catch { /* 기본 분야로 연다. */ }
}

// 주소에는 분야 이름만 남긴다. 인물 입력은 기존 탭 세션을 통해 이어 쓴다.
export function syncReadingNavigation(root, hash = location.hash, focus = false) {
  const target = /^#(?:reading-(?:summary|[a-z]+)|detail-\d{4}-\d{2}-\d{2}-[a-z]+)$/.test(hash) ? root.querySelector(hash) : null;
  if (target && target.id.startsWith('detail-')) {
    if (focus) { target.open = true; target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'start' }); }
    return;
  }
  const group = root.querySelector('.seven-readings[data-initial]');
  const initialHash = group ? '#reading-' + group.dataset.initial : '#reading-summary';
  const nextHash = target ? hash : initialHash;
  if (group) {
    const current = nextHash === '#reading-summary' ? group.querySelector('#daily-overall') : group.querySelector(nextHash);
    for (const panel of group.querySelectorAll(':scope > article')) panel.hidden = panel !== current;
    group.toggleAttribute('data-area-selected', target?.classList.contains('daily-cat') === true);
    const status = group.querySelector('[data-area-status]');
    const message = current.querySelector('h3').textContent + ' ' + current.querySelector('.num').textContent + ' 풀이를 표시했습니다.';
    if (status.textContent !== message) status.textContent = message;
  }
  root.querySelectorAll('[data-period-link]').forEach(link => {
    const url = new URL(link.href);
    link.setAttribute('href', `${url.pathname}${url.search}${nextHash}`);
  });
  root.querySelectorAll('[data-reading-area]').forEach(link => {
    if (link.getAttribute('href') === nextHash) {
      link.setAttribute('aria-current', 'location');
      const nav = link.closest('.reading-area-nav');
      if (nav) nav.scrollLeft = Math.max(0, link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2);
    } else link.removeAttribute('aria-current');
  });
  if (focus && target) {
    if (target.matches('details')) target.open = true;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  }
}
export function wireReadingNavigation(root, onSelect) {
  const navigate = (hash, explicit = false) => {
    // 같은 자리에서 바뀌는 일간 풀이만 선택 위치를 유지한다. 다른 기간과 직접 진입은 본문으로 이동한다.
    const inline = root.querySelector('.seven-picks') && /^#reading-[a-z]+$/.test(hash);
    syncReadingNavigation(root, hash, !inline);
    const active = root.querySelector('.seven-picks [aria-current]');
    onSelect?.((active?.hash || hash).replace(/^#reading-/, ''), explicit);
  };
  root.addEventListener('click', event => {
    const link = event.target.closest('.area-switch a');
    if (link) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      track('reading_area_select', { area: link.hash.split('-').at(-1), tool: root.closest('[data-tool]')?.dataset.tool });
      if (location.hash !== link.hash) window.history.pushState(null, '', link.hash);
      navigate(link.getAttribute('href'), true);
    }
  });
  window.addEventListener('hashchange', () => navigate(location.hash));
}
