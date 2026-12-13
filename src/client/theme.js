// 메뉴의 밝게·어둡게 버튼. 기본은 밝게이며 고른 값은 이 기기에만 기억한다.
import { track } from './analytics.js';
import { myodEnabled } from '../domain/design-experiment.js';

const KEY = 'ohaeng:theme';
const COLORS = myodEnabled() ? { light:'#faf9f5', dark:'#15151c' } : { light: '#f4f1ea', dark: '#171614' };

const current = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

function apply(theme) {
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = COLORS[theme];
  document.querySelectorAll('[data-set-theme]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.setTheme === theme)));
}

export function initTheme() {
  apply(current());
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-set-theme]');
    if (!button) return;
    const theme = button.dataset.setTheme === 'dark' ? 'dark' : 'light';
    if (theme === current()) return;
    apply(theme);
    try {
      if (theme === 'dark') localStorage.setItem(KEY, 'dark');
      else localStorage.removeItem(KEY);
    } catch { /* 저장이 막힌 브라우저에서는 이번 화면에만 적용한다. */ }
    track('theme_change', { theme });
  });
}
