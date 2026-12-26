import { editionIds, editions } from '../content/editions.js';
import { fortuneProduct } from '../domain/fortune-products.js';
import { productPath } from './product-path.js';

export function editionShelf() {
  return `<section class="ed-shelf" aria-labelledby="shelf-title">
    <div class="m-heading"><h2 id="shelf-title">고민 하나, 깊게 보기</h2><a href="/shop/">전체 보기 ↗</a></div>
    <div class="ed-filters" role="group" aria-label="궁금한 분야">
    ${editionIds.map((id, i) => `<button type="button" data-pick-edition="${id}" aria-pressed="${i === 0}" aria-controls="featured-${id}">${editions[id].name.replace(' 강화판', '')}</button>`).join('')}</div>
    <div aria-live="polite">${editionIds
      .map((id, i) => {
        const e = editions[id],
          p = fortuneProduct(id);
        return `<article id="featured-${id}" data-commerce-item="${id}" data-commerce-list="home_guides"${i ? ' hidden' : ''}>
        <a data-commerce-select href="${productPath(id, true)}"><img src="/myod/${e.image}.webp" alt="" width="160" height="166" loading="lazy">
        <div><small>${e.name} &nbsp;·&nbsp; 24개월</small><h3>${e.title}</h3><p>${e.tool}</p>
        <b>내 운세 먼저 보기 <span>한 권 ${p.price}원 ↗</span></b></div></a></article>`;
      })
      .join('')}</div>
    <a class="ed-free" href="/month/#compare">두 날짜만 비교하고 싶다면? <b>월간 운세에서 무료로 보기 ↗</b></a>
  </section>`;
}
