import { bundleYear } from '../domain/book-edition.js';
import { productEdition, fortuneProduct } from '../domain/fortune-products.js';
import { productPath } from './product-path.js';
import { entryQuestions } from '../domain/product-entry.js';
import T from '../content/text.js';
import { isEnglish, tr } from '../i18n/runtime.js';
import { esc } from './util.js';
import { publicSamplePassages } from './product-samples.js';

function dailyPremiumEntry(product, ctx) {
  const url = productPath(product.id, ctx.cfg.paidReadings);
  const year = bundleYear(ctx.today);
  const offer = (area, title, description, label, hash, preview) => `<template data-daily-offer="${area}">
    <aside class="daily-product-link" data-commerce-list="reading_footer" data-commerce-item="${product.id}" aria-labelledby="daily-product-title">
      <p class="daily-product-meta"><b>${esc(product.name)} · PDF</b><span>${product.price}원</span></p>
      <h3 id="daily-product-title">${esc(title)}</h3>
      <p>${esc(description)}</p>
      ${preview ? `<blockquote class="daily-product-example"><span>내 운세책 3부 발췌</span><p><b>${esc(preview.heading)}</b> ${esc(preview.text)}</p></blockquote>` : ''}
      <a class="btn" data-commerce-select href="${url}#${hash}">${esc(label)} <span aria-hidden="true">→</span></a>
    </aside>
  </template>`;
  const byArea = publicSamplePassages('annual', ctx.today).filter(p => Object.hasOwn(entryQuestions, p.id.slice('annual-'.length))).map(sample => {
    const area = sample.id.slice('annual-'.length), name = T.catName[area];
    return offer(area, entryQuestions[area], `내 사주로 ${year}년 ${name}을 월별로 비교해요.`,
      `${year}년 ${name} 예시 보기`, 'sample-' + sample.id, sample.preview);
  });
  const fallback = offer('contents', '내 운세책에는 어떤 풀이가 담기나요?',
    '타고난 나, 인생 흐름, 연간 운세, 토정비결을 한 권에 담았어요.', '내 운세책 구성 보기', 'book-contents');
  return `<template data-premium-result data-daily-premium="${year}">${byArea.join('')}${fallback}</template>`;
}

// 무료 본문을 읽은 뒤 이어 볼 한 권. 상품 가격·목차는 판매 화면과 같은 기준을 쓴다.
export function premiumEntry(page, ctx) {
  if (page.section === '/shop/' || page.noindex || page.path === '/') return '';
  if (page.path.startsWith('/tti/tomorrow/')) return '';
  if (!page.tool && !['/tti/', '/saju/', '/guides/'].includes(page.section)) return '';
  const id = /compatibility/.test(page.path) ? 'compatibility' : 'bundle';
  const p = productEdition(fortuneProduct(id), bundleYear(ctx.today));
  if (!isEnglish() && ['/today/', '/tomorrow/'].includes(page.path)) return dailyPremiumEntry(p, ctx);
  const chapters = id === 'bundle' ? p.chapters : [p.chapters[0], p.chapters[1], p.chapters.find(c => c.id === 'closing')].filter(Boolean);
  const card = `<section class="premium-entry" aria-labelledby="premium-entry-title" data-commerce-list="reading_footer" data-commerce-item="${id}">
    <div class="premium-copy"><p class="eyebrow">${tr('프리미엄 운세', 'Premium report in Korean')}</p><h2 id="premium-entry-title">${tr('내 이야기로 더 깊이 읽어보세요', 'Continue with your own birth chart')}</h2><p>${tr(p.description, 'Explore a detailed Korean reading based on your birth details, with practical guidance and an offline copy.')}</p></div>
    <div class="premium-entry-contents"><h3>${esc(tr(p.name, p.nameEn))}</h3><ul>${chapters.map(c => `<li>${esc(tr(c.title, c.titleEn))}</li>`).join('')}</ul></div>
    <div class="premium-entry-action"><p><strong>${p.price}${tr('원', ' KRW')}</strong><span>${tr('한 번 결제 · PDF로 받기', 'One-time purchase · PDF')}</span></p><a class="btn" data-commerce-select href="${productPath(id, ctx.cfg.paidReadings, bundleYear(ctx.today))}">${tr('제공 내용·미리보기 확인', 'View contents & preview')}</a></div>
  </section>`;
  return page.tool ? `<template data-premium-result>${card}</template>` : card;
}
