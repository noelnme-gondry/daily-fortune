import { LANGUAGE_COOKIE, languagePath } from '../site/locale.js';
import { isEnglish } from '../i18n/runtime.js';

export function updateLanguageLinks() {
  // 헤더의 언어 전환과, 좁은 화면에서 전체 메뉴 창 아래에 두는 언어 링크
  document.querySelectorAll('[data-set-language],[data-menu-language]').forEach((link) => {
    const url = new URL(location.href);
    url.pathname = languagePath(url.pathname, link.dataset.setLanguage || link.dataset.menuLanguage);
    // ?lang= 주소는 서버가 리디렉션하므로 링크에는 쓰지 않는다. 선택한 언어는 클릭할 때 쿠키로 저장한다.
    url.searchParams.delete('lang');
    link.href = `${url.pathname}${url.search}${url.hash}`;
  });
}

export function localizeClientLinks(root) {
  if (!isEnglish()) return;
  root.querySelectorAll('a[href^="/"]:not([data-set-language]):not([data-menu-language])').forEach((link) => {
    const url = new URL(link.getAttribute('href'), location.origin);
    if (url.origin !== location.origin || !url.pathname.endsWith('/')) return;
    url.pathname = languagePath(url.pathname, 'en');
    link.href = `${url.pathname}${url.search}${url.hash}`;
  });
}

export function initLanguage() {
  updateLanguageLinks();
  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-set-language],[data-menu-language]');
    if (!link) return;
    // Also works when serving the generated files on static hosting.
    document.cookie = `${LANGUAGE_COOKIE}=${link.dataset.setLanguage || link.dataset.menuLanguage}; Path=/; Max-Age=31536000; SameSite=Lax`;
    updateLanguageLinks();
  });
  window.addEventListener('popstate', updateLanguageLinks);
}
