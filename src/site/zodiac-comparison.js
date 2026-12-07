import { tr } from '../i18n/runtime.js';
import { animalName } from '../i18n/terms.js';
import { ANIMAL_SLUG } from '../engine/core.js';
import { esc } from './util.js';

export function zodiacScoreComparison({ id, heading, before, after, beforeScore, afterScore, detail }) {
  const rows = ANIMAL_SLUG.map((slug, index) => {
    const from = beforeScore(index);
    const to = afterScore(index);
    const diff = to - from;
    const name = animalName(index);
    return `<tr><th scope="row"><a href="${detail(slug)}">${esc(tr(`${name}띠`, name))}</a></th><td>${from}</td><td>${to}</td><td>${diff > 0 ? '+' : ''}${diff}</td></tr>`;
  }).join('');
  return `<section class="prose box-sec" aria-labelledby="${id}">
    <h2 id="${id}">${esc(heading)}</h2>
    <p class="note">${tr('띠 공통 해석의 종합 점수를 비교합니다. 차이는 뒤 시점의 점수에서 앞 시점의 점수를 뺀 값입니다. 내 띠를 누르면 상세 풀이를 볼 수 있습니다.', 'Compare the overall scores for each sign. The difference is the later score minus the earlier score. Select your sign for the full reading.')}</p>
    <div class="table-wrap" tabindex="0" role="region" aria-labelledby="${id}">
      <table class="grid-table" aria-labelledby="${id}"><thead><tr><th scope="col">${tr('띠', 'Sign')}</th><th scope="col">${esc(before)}</th><th scope="col">${esc(after)}</th><th scope="col">${tr('차이', 'Change')}</th></tr></thead><tbody>${rows}</tbody></table>
    </div>
  </section>`;
}
