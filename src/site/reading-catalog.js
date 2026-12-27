import { editions, editionIds, isEdition } from '../content/editions.js';
import { bundleId, fortuneProduct, EDITION_EXTRA } from '../domain/fortune-products.js';
import { bundleYear } from '../domain/book-edition.js';
import { publicSamplePassages, sampleBirths } from './product-samples.js';
import { editionSheets, editionSampleLabel } from './questions.js';
import { productPath } from './product-path.js';
import { uiIcon } from './icons.js';
import { esc } from './util.js';

import { stories, cover } from './reading-presentation.js';

function excerpt(id, today) {
  const story = stories[id];
  if (isEdition(id)) {
    const [flow, note] = editionSheets(id, today);
    const example = editions[id].cases?.[story.example ?? 0];
    const text = example ? `<p>${esc(example[1])}</p><blockquote>${esc(example[2])}</blockquote>` : note[1];
    return `<small>${editionSampleLabel}</small><section class="print-flow">${flow[1]}</section>
      <h3>${esc(story.sample)}</h3>${text}`;
  }
  const product = id === 'bundle' ? 'annual' : id;
  const passage = publicSamplePassages(product, today)[0];
  const [title, body] = passage.sections[0];
  return `<small>가상 인물 예시 · ${esc(sampleBirths(product))}</small>
    <section class="print-flow"><h3>${esc(passage.title)}</h3><p>${esc(passage.intro)}</p></section>
    <h3>${esc(title)}</h3><p>${esc(body)}</p>`;
}

function preview(p, today) {
  const story = stories[p.id];
  return `<dialog id="sample-${p.id}" class="print-preview" aria-labelledby="sample-title-${p.id}">
    <header><h2 id="sample-title-${p.id}">${p.name} 미리보기</h2>
      <button type="button" data-close-dialog autofocus aria-label="견본 닫기">×</button></header>
    <div class="print-page">${excerpt(p.id, today)}</div>
    <footer data-commerce-list="shop_catalog" data-commerce-item="${p.id}">
      <a data-commerce-select href="${productPath(p.id, true)}#report-start">${story.action || '내 생일로 미리보기'} <span aria-hidden="true">↗</span></a></footer>
  </dialog>`;
}

function poster(p, year) {
  const { id, price, name } = p;
  const story = stories[id];
  const badge = story.badge || '24개월';
  return `<article id="read-${id}" class="reading-print" data-cover="${id}" data-commerce-list="shop_catalog" data-commerce-item="${id}" tabindex="-1" aria-labelledby="read-title-${id}">
    <div class="print-art">${cover(p, year)}<span class="print-stamp">${badge}</span></div>
    <div class="print-copy">
      <div class="print-label"><strong>${id === 'bundle' ? year + '년 ' : ''}${name}</strong><span>한 번 결제 · PDF 소장</span></div>
      <h2 id="read-title-${id}">${story.headline.map(esc).join('<br>')}</h2>
      <p>${esc(story.copy)}</p>
      <div class="print-cta">
        <button type="button" aria-haspopup="dialog" data-dialog="sample-${id}" aria-controls="sample-${id}" aria-label="${name} · ${esc(story.sample)} 미리 읽기">
          ${uiIcon('book')}<span>${esc(story.sample)} <b>미리 읽기</b></span><i aria-hidden="true">+</i>
        </button>
        <a data-commerce-select href="${productPath(id, true)}" aria-label="${name} · ${story.action || '내 생일로 보기'} ${price}원"><span>${story.action || '내 생일로 보기'}</span><strong>${price}원 <span aria-hidden="true">↗</span></strong></a>
      </div>
    </div>
  </article>`;
}

export function questionCatalog(today) {
  const year = bundleYear(today);
  const products = ['bundle', ...editionIds, 'compatibility'].map(fortuneProduct);
  const single = fortuneProduct(editionIds[0]).price;
  const pairPrice = fortuneProduct(bundleId([editionIds[0]])).price.toLocaleString('ko-KR');
  return `<div class="reading-store">
    <header class="question-intro">
      <h1>유료 운세</h1>
      <a href="/shop/orders/">${uiIcon('book')}구매 보관함</a>
      <div class="print-prices">
        <p>강화판 단품 ${single}원 <span>운세책에 추가하면 <b>권당 +${EDITION_EXTRA}원</b></span></p>
        <p>운세책 ${products[0].price}원 + 강화판 1권 <strong>총 ${pairPrice}원</strong></p>
        <small>한 사람의 운세책에만 추가할 수 있어요. 궁합은 별도예요.</small>
      </div>
    </header>
    <nav class="print-index" aria-label="상품 바로가기">
      <button type="button" hidden aria-label="이전 상품 보기" aria-controls="print-topics">‹</button>
      <div id="print-topics">
        ${products.map(p => `<a href="#read-${p.id}">${p.id === 'bundle' ? '운세책' : p.name.replace(' 강화판','')}</a>`).join('')}
      </div>
      <button type="button" hidden aria-label="다음 상품 보기" aria-controls="print-topics">›</button>
    </nav>
    <div class="question-list">${products.map(p => poster(p, year)).join('')}</div>
    ${products.map(p => preview(p,today)).join('')}
    <div class="question-foot"><a href="/today/">오늘의 운세 무료로 보기 ↗</a><a href="#main">맨 위로 ↑</a></div>
  </div>`;
}
