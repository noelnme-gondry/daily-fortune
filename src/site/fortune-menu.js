import { portrait } from './reading-presentation.js';
import { editionIds } from '../content/editions.js';
import { fortuneProduct, EDITION_EXTRA } from '../domain/fortune-products.js';
import { bookPromotion } from './book-promotion.js';
import { uiIcon } from './icons.js';
import { esc } from './util.js';
import { productPath } from './product-path.js';

const current = (path, here) => path === here ? ' aria-current="page"' : '';

// 홈 첫 화면과 전체 메뉴에서 같은 두 경로와 가격을 안내한다.
export function paidShortcuts(today, { menuPath } = {}) {
  const book = fortuneProduct('bundle');
  const year = bookPromotion(today).year;
  const home = !menuPath;
  const path = productPath(book.id, true);
  return `<div class="paid-shortcuts">
    <div${home ? ` data-commerce-list="home_reports" data-commerce-item="${book.id}"` : ''}>
      <a class="quick-book${home ? ' m-banner' : ''}" href="${path}"${home ? ' data-commerce-select' : current(path, menuPath)}>
        <span class="m-cover" data-edition="${year}" aria-hidden="true">${year}</span>
        <span><b>${book.name} <em>${book.price}원</em></b><span>강화판 한 권당 +${EDITION_EXTRA}원</span></span>
        <span class="quick-arrow" aria-hidden="true">↗</span>
      </a>
    </div>
    <a class="quick-shop" data-premium-menu href="/shop/"${current('/shop/', menuPath)}>
      <span>유료 운세 전체 보기</span><span class="quick-arrow" aria-hidden="true">↗</span>
    </a>
  </div>`;
}

const menuArt = {
  '/today/': 'hero', '/tomorrow/': 'night',
  '/manseryeok/': 'cast/stargazer', '/tti/compatibility/': 'pair',
  '/life-story/': 'cast/flask', '/saju-ranking/': 'cast/crown', '/saju/ilju-ranking/': 'cast/magistrate',
};

function directorySection(group, here, today) {
  const icons = { '/week/': 'sun', '/month/': 'moon', [`/year/${today.y}/`]: 'sparkle', '/tti/': 'compass' };
  const guide = group.key === 'guide';
  return `<section class="fm-${group.key}">
    <h3>${guide ? uiIcon('book') : ''}${esc(group.name)}</h3>
    <div>${group.links.map(({ path, name }) => {
      const image = menuArt[path];
      const icon = icons[path];
      return `<a href="${path}"${current(path, here)}>
        ${image ? `<img src="/myod/${image}.webp" alt="" loading="lazy" width="160" height="160">` : ''}
        ${icon ? uiIcon(icon) : ''}<span>${esc(name)}</span>
        ${!icon ? '<i aria-hidden="true">↗</i>' : ''}
      </a>`;
    }).join('')}</div>
  </section>`;
}

export function fortuneMenu(groups, today, here, settings) {
  const shop = groups.find(g => g.path === '/shop/');
  const singles = [...editionIds, 'compatibility'].map(fortuneProduct);
  const library = shop.links.find(l => l.path === '/shop/orders/');
  const samePrice = singles.every(p => p.price === singles[0].price);
  return `<dialog id="site-menu" class="site-menu fortune-menu" aria-labelledby="site-menu-title">
    <div class="fm-bar">
      <a href="/" class="fm-brand" aria-label="M.Y.O.D 홈">M.Y.O.D</a>
      <h2 id="site-menu-title">전체 메뉴</h2>
      <a class="fm-library" href="${library.path}"${current(library.path, here)}>${uiIcon('book')}${library.name}</a>
      <button type="button" data-close-dialog autofocus aria-label="전체 메뉴 닫기">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5L19 19M5 19L19 5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>
      </button>
    </div>
    <nav class="fm-body" aria-label="전체 메뉴">
      <section class="fm-shop" aria-label="유료 운세">
        ${paidShortcuts(today, { menuPath: here })}
        <div class="fm-heading"><h3>강화판 ${editionIds.length}종과 궁합</h3>${samePrice ? `<span>단품 ${singles[0].price}원</span>` : ''}</div>
        <div class="fm-topics">${singles.map(p => {
          const link = shop.links.find(l => l.path === productPath(p.id, true));
          return `<a href="${link.path}"${current(link.path, here)} aria-label="${esc(link.name)}">
            <img src="/myod/${portrait(p.id)}.webp" alt="" width="64" height="64" loading="lazy">
            <span>${esc(p.name.replace(' 강화판', ''))}${samePrice ? '' : ` · ${p.price}원`}</span></a>`;
        }).join('')}</div>
      </section>
      <div class="fm-directory">${groups.filter(g => g !== shop).map(g => directorySection(g, here, today)).join('')}</div>
    </nav>
    <div class="fm-settings">${settings}</div>
  </dialog>`;
}
