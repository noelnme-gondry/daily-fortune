import { addDays, fmtDate } from '../engine/core.js';
import { ttiDailyDetail } from '../site/tti-detail.js';
import { tr } from '../i18n/runtime.js';

export function wireWeek(list, article) {
  const [y,m,d] = list.dataset.start.split('-').map(Number);
  const initial = article.innerHTML;
  const header = list.closest('.tti-content').querySelector('.m-daily');
  const title = header.querySelector('h1');
  const lead = header.querySelector('.lead');
  lead.setAttribute('aria-live', 'polite');
  lead.setAttribute('aria-atomic', 'true');
  const today = [title.textContent, lead.textContent];
  const tabs = [...list.children].map((li,index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(index === 0));
    if (li.classList.contains('is-today')) button.setAttribute('aria-current', 'date');
    const score = li.querySelector('.num').textContent;
    button.setAttribute('aria-label', fmtDate(addDays({ y,m,d }, index))+' · '+tr(score+'점', score+' points'));
    button.append(...li.childNodes);
    const label = button.firstElementChild;
    label.textContent = label.textContent.replace(' ', '\n');
    li.append(button);
    return button;
  });
  const tomorrow = location.pathname.includes('/tomorrow/');
  list.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const i = tabs.indexOf(event.target);
    if (i < 0) return;
    const next = { ArrowLeft: (i + 6) % 7, ArrowRight: (i + 1) % 7, Home: 0, End: 6 }[event.key];
    if (!tabs[next]) return;
    event.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  });
  list.addEventListener('click', event => {
    const index = tabs.indexOf(event.target.closest('button'));
    if (index === -1 || tabs[index].getAttribute('aria-pressed') === 'true') return;
    const date = addDays({ y,m,d },index);
    const period = index === 1 && !tomorrow ? 'tomorrow' : 'dated';
    title.textContent = index ? today[0].replace(/오늘의|내일의|Today|Tomorrow/i, tr('선택일', 'Selected Date')) : today[0];
    lead.textContent = index ? fmtDate(date)+' · '+tabs[index].querySelector('.num').textContent+tr('점',' pts') : today[1];
    const html = index ? ttiDailyDetail(+list.dataset.signIndex,date,period)
      .replaceAll(tr('오늘','Today'),tr('이날','This day')) : initial;
    article.innerHTML = html;
    lead.classList.toggle('picked-day', index !== 0);
    tabs.forEach((tab,i) => tab.setAttribute('aria-pressed',String(i === index)));
    list.closest('.tti-content').querySelectorAll('.tti-personal-next').forEach(el=>{ el.hidden = index !== 0; });
  });
}
