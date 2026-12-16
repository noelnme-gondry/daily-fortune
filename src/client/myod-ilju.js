import { myodIlju } from '../content/myod-ilju.js';
import { isEnglish } from '../i18n/runtime.js';
import { esc } from '../site/util.js';

export function iljuCopy({ alias, text }) {
  return `<span class="m-ilju-copy"><b class="m-ilju-alias">${esc(alias)}</b><span>${esc(text)}</span></span>`;
}

// 서버의 기본 문구는 A안·영문·스크립트 차단 환경에서 유지한다.
export function initIljuCopy() {
  if (isEnglish()) return;
  for (const node of document.querySelectorAll('[data-myod-ilju]')) {
    const reading = myodIlju(Number(node.dataset.myodIlju));
    const lead = node.querySelector('.page-hero .lead');
    if (lead) {
      const symbol = reading.intro ?? `일주 상징 · ${reading.symbol}`;
      lead.innerHTML = iljuCopy(reading) + `<span class="m-ilju-symbol">${esc(symbol)}</span>` + esc(node.dataset.iljuFacts);
    } else {
      node.innerHTML = iljuCopy(reading);
    }
    node.removeAttribute('data-myod-ilju');
  }
}
