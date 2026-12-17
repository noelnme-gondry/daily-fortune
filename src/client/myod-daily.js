import { esc } from '../site/util.js';
import { dailySymbols } from '../domain/myod-daily.js';

const colors = {
  초록: '#42af51',
  청록: '#008e87',
  빨강: '#f34c44',
  주황: '#ff962b',
  보라: '#9960ec',
  노랑: '#ffd223',
  베이지: '#ebd2aa',
  갈색: '#98633f',
  흰색: '#fff',
  은색: '#c8cddb',
  금색: '#ecb432',
  검정: '#17191e',
  남색: '#263f81',
  회색: '#9398a5',
};
const icons = [
  '<svg aria-hidden="true" width="39" height="34" viewBox="0 0 56 44"><rect x="4" y="9" rx="5" width="48" height="32" fill="#06483f"/><g transform="rotate(-9 26 14)"><rect x="8" y="4" rx="3" width="37" height="25" fill="#dfff58" stroke="#103934" stroke-width="2"/><path d="M9 11h35" stroke="#103934" stroke-width="4"/></g><path d="M4 17h48v19q0 5-5 5H9q-5 0-5-5Z" fill="#009486" stroke="#123c33" stroke-width="2"/><rect x="35" y="23" rx="4" width="19" height="11" fill="#fffbdf" stroke="#123c33" stroke-width="2"/><circle cx="41" cy="28.5" r="2" fill="#112623"/></svg>',
  '<path fill="#ff975d" d="M9 31 37 3l10 10-28 28H8z"/><path fill="#ffdf51" d="m9 31 10 10H8z"/><path d="m30 10 10 10M14 36l20-20"/>',
  '<circle fill="#fffcdf" cx="20" cy="15" r="12"/><circle fill="#cef4e8" cx="20" cy="15" r="8"/><path d="m28 20 7 5"/><path fill="#ffc233" d="m38 16 4 7 8 1-6 6 1 9-8-4-8 3 2-9-5-6 8-1z"/>',
  '<path stroke-width="6" d="M20 28 9 40"/><circle fill="#ffb9d4" cx="31" cy="19" r="17"/><circle fill="#e3f9ff" cx="31" cy="19" r="13"/><path stroke="#fff" stroke-width="4" d="m25 20 7-8m-2 14 7-8"/>',
  '<rect fill="#365adf" x="12" y="4" width="32" height="36" rx="4"/><path stroke="#d9fd53" stroke-width="5" d="M19 5v34"/><path stroke="white" d="M25 15h13M25 20h9"/>',
];

export function myodSymbols({ lucky, date }, dayType) {
  const prefix = dayType === 'dated' ? `${date.m}월 ${date.d}일` : dayType === 'tomorrow' ? '내일의' : '오늘의';
  const title = esc(`${prefix} 행운 조합`);
  const { el, colors: names, numbers, item } = dailySymbols(lucky);
  const icon =
    el === 0
      ? icons[0]
      : `<svg aria-hidden="true" viewBox="0 0 56 44" fill="none" stroke="#172737" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${icons[el]}</svg>`;
  return `<aside class="m-symbols" aria-label="${title}">
    <strong><span aria-hidden="true">✦</span> ${title}</strong>
    <dl>
      <div><dt>색깔</dt><dd><span class="m-swatches" aria-hidden="true">${names.map((c) => `<i style="background:${colors[c]}"></i>`).join('')}</span>${esc(names.join(' · '))}</dd></div>
      <div><dt>숫자</dt><dd><span class="m-tickets">${numbers.map((n) => `<b>${esc(n)}</b>`).join(' ')}</span></dd></div>
      <div><dt>아이템</dt><dd>${icon}${esc(item)}</dd></div>
    </dl></aside>`;
}

export function myodDailyBody(story, symbols) {
  const slots={main:'주근거',counter:'반대 근거',support:'보조 근거'};
  const sources={year:'올해',month:'이달',previousDay:'전날'};
  const labels=story.evidence?.map(e=>[sources[e.source],e.id,e.value>0?'도움':'부담',slots[e.slot]].filter(Boolean).join(' '));
  return `<div class="daily-reading-body is-plain">
    <p class="daily-outlook" data-daily-outlook>${esc(story.headline)}</p>
    ${labels?.length ? '<small class="daily-evidence">'+esc(labels.join(' · '))+'</small>' : ''}
    <p class="daily-reason" data-daily-basis>${esc(story.reason)}</p>
    <p class="m-daily-scene">${esc(story.scene)}</p>
    <p class="m-daily-advice" data-daily-action>${esc(story.action)}</p>
    <p class="daily-change" data-daily-change>${esc(story.change)}</p>
    ${symbols}
  </div>`;
}
