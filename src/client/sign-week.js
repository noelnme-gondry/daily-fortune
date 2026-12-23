import { addDays, fmtDate } from '../engine/core.js';
import { ttiDailyDetail } from '../site/tti-detail.js';
import { tr } from '../i18n/runtime.js';

export function wireWeek(list, article) {
  const [y,m,d] = list.dataset.start.split('-').map(Number);
  const initial = article.innerHTML;
  const header = list.closest('.tti-content').querySelector('.m-daily');
  const title = header.querySelector('h1');
  const lead = header.querySelector('.lead');
  const today = [title.textContent, lead.textContent];
  const tabs = [...list.children].map((li,index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(index === 0));
    button.append(...li.childNodes);
    li.append(button);
    return button;
  });
  const tomorrow = location.pathname.includes('/tomorrow/');
  list.addEventListener('click', event => {
    const index = tabs.indexOf(event.target.closest('button'));
    if (index === -1) return;
    const date = addDays({ y,m,d },index);
    const period = index === 1 && !tomorrow ? 'tomorrow' : 'dated';
    title.textContent = index ? today[0].replace(/오늘의|내일의|Today’s|Tomorrow’s/i, tr('선택일','Selected day')) : today[0];
    lead.textContent = index ? fmtDate(date)+' · '+tabs[index].querySelector('.num').textContent+tr('점',' pts') : today[1];
    const html = index ? ttiDailyDetail(+list.dataset.signIndex,date,period)
      .replaceAll(tr('오늘','Today'),tr('이날','This day')) : initial;
    article.innerHTML = html;
    lead.classList.toggle('picked-day', index !== 0);
    tabs.forEach((tab,i) => tab.setAttribute('aria-pressed',String(i === index)));
    list.closest('.tti-content').querySelectorAll('.tti-personal-next').forEach(el=>{ el.hidden = index !== 0; });
  });
}
