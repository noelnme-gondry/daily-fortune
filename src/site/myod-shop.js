import { esc } from './util.js';

export const chapterQuestions = {
  nature: '어떤 일을 할 때 내 강점이 잘 드러날까?',
  life: '10년마다 바뀌는 대운, 난 지금 어디쯤일까?',
  year: '몇 월에 일이 가장 잘 풀릴까?',
  tojeong: '음력 열두 달 중 특히 신경 쓸 달은 언제일까?',
  together: '우린 어떤 점에서 잘 맞고, 어디서 다를까?',
  areas: '애정 표현과 소비 습관은 얼마나 닮았을까?',
  balance: '나한테 부족한 기운을 상대가 채워 줄까?',
  practice: '같은 일로 또 다툴 땐 어떻게 말을 꺼낼까?',
  years: '결혼을 생각한다면 어느 해가 좋을까?',
  basis: '우리의 차이는 사주 어디에 나타날까?',
  closing: '마음에 걸리는 풀이가 있다면 어떻게 할까?',
};

export function chapterList(product) {
  return `<ol class="m-contents" aria-label="${product.name} 목차">${product.chapters.map(({ id, title }, index) =>
    `<li><span aria-hidden="true">${String(index + 1).padStart(2, '0')}</span><div><strong>${esc(title)}</strong><p>${esc(chapterQuestions[id])}</p></div></li>`
  ).join('')}</ol>`;
}

export function catalogTemplate(product, promotion) {
  return `<template data-catalog-card><div class="m-book-head">
    <span><img src="/myod/${product.id === 'bundle' ? 'cover' : 'pair'}.webp" alt=""></span>
    <div><small>${product.people === 1 ? '한 사람' : '두 사람'} · ${product.chapters.length}부 구성 · PDF</small>
    <h2>${esc(product.id === 'bundle' ? promotion.title : product.name)}</h2><b>${product.price}원</b></div></div>${product.id === 'bundle' ? `<p class="book-product-format">${promotion.description}</p>` : ''}${chapterList(product)}</template>`;
}
