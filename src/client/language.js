import { LANGUAGE_COOKIE, languagePath } from '../site/locale.js';
import { isEnglish } from '../i18n/runtime.js';
import { requestedTojeongYear } from '../domain/book-edition.js';
import { isEdition } from '../content/editions.js';
import { fortuneProduct, purchasePrice } from '../domain/fortune-products.js';

// 보관함과 구매 문의·보관 안내 사이에는 확인 필요 상태만 이어 준다.
const checkSections = new Map([
  ['/shop/orders/', ''], ['/contact/', '#order-help'], ['/privacy/', '#fortune-purchase'],
]);

export function isCheckingPayment() {
  const values = new URLSearchParams(location.search).getAll('payment');
  return values.length === 1 && values[0] === 'check' && checkSections.has(languagePath(location.pathname, 'ko'));
}

function checkLink(path) {
  const section = checkSections.get(languagePath(path, 'ko'));
  return section === undefined ? null : path + '?payment=check' + section;
}

function bundleYears() {
  const field = document.querySelector('[data-fortune-product="bundle"] #purchase-year');
  if (field) return Array.from(field.options, option => option.value);
  return document.querySelector('.shop-guide[data-tojeong-years]')?.dataset.tojeongYears.split(',');
}

function freshYear(years) {
  if (new URLSearchParams(location.search).get('fresh') !== '1') return;
  const choice = history.state?.freshTojeongChoice;
  if (years?.includes(choice)) return choice;
}

// 새 주소에는 선택값을 싣지 않는다. 같은 탭에서 언어를 바꾼 직후만 한 번 받아
// 해당 방문 기록에 보관하므로 뒤로 가기와 새로고침은 새 주문과 구분된다.
const transferKey = 'myod:fresh-book-year';
function takeBookOptions(years) {
  try {
    const raw = sessionStorage.getItem(transferKey);
    if (!raw) return;
    sessionStorage.removeItem(transferKey);
    const entry = JSON.parse(raw);
    const fresh = location.search === '?fresh=1';
    if (entry.fresh !== fresh || history.state?.bookGroup || freshYear(years)) return;
    const age = Date.now() - entry.at;
    if (!Number.isFinite(age) || age < 0 || age > 120000 ||
        entry.to !== location.pathname || entry.from !== languagePath(location.pathname, isEnglish() ? 'ko' : 'en')) return;
    const ref = document.referrer && new URL(document.referrer);
    if (ref && (ref.origin !== location.origin || ref.pathname !== entry.from)) return;
    // 이전 주소가 없으면 주문 조건을 추측하지 않고 다시 고르도록 한다.
    const state = { ...history.state };
    if (fresh && (entry.reselect || (!ref && years.includes(entry.year)))) state.reselectTojeongYear = true;
    else if (fresh && years.includes(entry.year)) state.freshTojeongChoice = entry.year;
    if (entry.group) {
      const quote = ref && purchasePrice(fortuneProduct('bundle'), entry.group.quantity ?? null);
      state.bookGroup = { quantity: quote?.quantity ?? null, closed: quote?.quantity === 1 && entry.group.closed === true };
    }
    history.replaceState(state, '');
  } catch { /* 전달 정보가 없으면 새 주문의 기본값을 사용한다. */ }
}

// 주문서의 수동 선택은 최초 링크보다 우선한다. 인적 사항·주문 확인·동의는 전달하지 않는다.
function bundleLocation(years) {
  const query = new URLSearchParams(location.search);
  const next = new URLSearchParams();
  if (query.has('fresh')) next.set('fresh', '1');
  else {
    const choice = history.state?.tojeongChoice;
    const year = years.includes(choice) ? choice : requestedTojeongYear(location.search, years);
    if (year) next.set('tojeongYear', year);
    // 잘못된 원본 값을 복사하지 않고 한국어 주문서의 연도 확인 안내를 유지한다.
    else if (query.has('tojeongYear')) next.set('tojeongYear', '');
    const extras = query.getAll('extra');
    if (extras.length === 1 && isEdition(extras[0])) next.set('extra', extras[0]);
  }
  const hash = location.hash === '#order-review' ? '#report-start' : location.hash;
  return (next.size ? '?' + next.toString() : '') + (['#family','#report-start'].includes(hash) ? hash : '');
}

export function updateLanguageLinks() {
  const checking = isCheckingPayment();
  const years = bundleYears();
  const bundle = years && bundleLocation(years);
  // 헤더의 언어 전환과, 좁은 화면에서 전체 메뉴 창 아래에 두는 언어 링크
  document.querySelectorAll('[data-set-language]').forEach((link) => {
    const url = new URL(location.href);
    url.pathname = languagePath(url.pathname, link.dataset.setLanguage || link.dataset.menuLanguage);
    // ?lang= 주소는 서버가 리디렉션하므로 링크에는 쓰지 않는다. 선택한 언어는 클릭할 때 쿠키로 저장한다.
    url.searchParams.delete('lang');
    if (url.pathname === '/en/month/' && url.hash === '#compare') url.hash = '';
    link.href = checking ? checkLink(url.pathname) : url.pathname + (bundle ?? url.search + url.hash);
    // 영문 안내에서 초기 주소로 먼저 이동해 토정비결 연도를 잃지 않게 한다.
    if (link.hasAttribute('data-wait-language')) link.inert = false;
  });
}

export function localizeClientLinks(root) {
  if (!isEnglish()) return;
  root.querySelectorAll('a[href^="/"]:not([data-set-language])').forEach((link) => {
    const url = new URL(link.getAttribute('href'), location.origin);
    if (url.origin !== location.origin || !url.pathname.endsWith('/')) return;
    url.pathname = languagePath(url.pathname, 'en');
    link.href = `${url.pathname}${url.search}${url.hash}`;
  });
}

export function initLanguage() {
  const years = bundleYears();
  if (years) {
    takeBookOptions(years);
    const switcher = document.querySelector('.site-head [data-set-language]:not([aria-current])')?.cloneNode(true);
    const menu = document.querySelector('#site-menu .fm-settings, #site-menu .menu-panel');
    if (switcher && menu) {
      switcher.className = 'sbtn';
      menu.append(switcher);
    }
  }
  updateLanguageLinks();
  if (isCheckingPayment()) {
    const section = checkSections.get(languagePath(location.pathname, 'ko'));
    const scope = document.querySelector(section || 'main');
    scope?.querySelectorAll('a[href^="/"]').forEach(link => {
      if (link.origin !== location.origin) return;
      const href = checkLink(link.pathname);
      if (href) link.href = href;
    });
  }
  const guide = document.querySelector('.shop-guide[data-tojeong-years]');
  if (guide) {
    const group = history.state?.bookGroup;
    if (group) {
      const quote = purchasePrice(fortuneProduct('bundle'), group.quantity ?? null);
      const note = document.createElement('p');
      note.textContent = quote
        ? `${quote.quantity} ${quote.quantity === 1 ? 'person' : 'people'} · KRW ${quote.total.toLocaleString('en-US')} total${quote.discount ? ` (${quote.discount}% off)` : ''}. Check the quantity and total before paying in Korean.`
        : 'We couldn’t verify the number of people. Enter the quantity again and check the total in Korean.';
      guide.querySelector('h1').after(note);
    }
    const year = freshYear(years) ?? requestedTojeongYear(location.search, years);
    if (year || history.state?.reselectTojeongYear) {
      const note = document.createElement('p');
      note.textContent = year
        ? `Part 4 covers ${year} Tojeong. Part 3 is the ${guide.dataset.readingYear} annual reading. Check both years when you continue in Korean.`
        : 'We couldn’t verify your Part 4 selection. Choose the Tojeong year again when you return to the Korean order form.';
      guide.querySelector('h1').after(note);
    }
  }
  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-set-language]');
    if (!link || event.defaultPrevented) return;
    updateLanguageLinks();
    const choice = freshYear(years);
    const reselect = years && location.search === '?fresh=1' && history.state?.reselectTojeongYear;
    const group = years && history.state?.bookGroup;
    const transfer = (choice || reselect || group) && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey &&
      link.target !== '_blank' && link.pathname !== location.pathname;
    if (transfer) {
      try {
        const selection = choice ? { year: choice } : reselect ? { reselect: true } : {};
        const entry = { from: location.pathname, to: link.pathname, fresh: link.search === '?fresh=1', at: Date.now(), ...selection };
        if (group) entry.group = { quantity: group.quantity, closed: group.closed };
        sessionStorage.setItem(transferKey, JSON.stringify(entry));
      } catch {
        const warning = isEnglish()
          ? 'This browser cannot keep your selections. Continue and check the Part 4 year, quantity and total again in Korean?'
          : '이 브라우저에서는 언어를 바꾸면 주문 조건이 초기화돼요. 한국어 주문서로 돌아와 4부 연도와 인원, 합계를 다시 확인하시겠어요?';
        if (!window.confirm(warning)) { event.preventDefault(); return; }
      }
    }
    document.cookie = `${LANGUAGE_COOKIE}=${link.dataset.setLanguage || link.dataset.menuLanguage}; Path=/; Max-Age=31536000; SameSite=Lax`;
  });
  window.addEventListener('popstate', updateLanguageLinks);
  window.addEventListener('pageshow', updateLanguageLinks);
}
