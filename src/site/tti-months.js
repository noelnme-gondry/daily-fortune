import { esc } from './util.js';
import { tr } from '../i18n/runtime.js';
import { term } from '../i18n/terms.js';
export const ttiMonthCards = (months) => months.map((m,i) => {
  const delta=i ? m.score-months[i-1].score : 0;
  const change=Math.abs(delta)>=8 ? tr(`<small class="hint">지난달 대비 종합 점수 ${delta>0?'+':''}${delta}점</small>`, '') : '';
  return `<article class="card"><header><h3>${tr(`${m.m}월`, `Month ${m.m}`)}</h3><b class="num">${tr(`${m.score}점`, `${m.score} points`)}</b></header>${change}<p>${esc(m.text)}</p><section class="tti-reading-basis"><h3>${tr('해석 근거', 'Reading basis')}</h3><p class="hint">${m.pillarText}${tr('월', '')} · ${m.transition ? `지난달 ${term(m.transition.from)} → 이번 달 ${term(m.rel)}` : term(m.rel)}</p></section></article>`;
}).join('');
