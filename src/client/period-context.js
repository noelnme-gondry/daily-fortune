import { addDays, isoDate } from '../engine/index.js';
import { dayBox, weekBox, monthBox } from '../site/period-boxes.js';
import { dayExample, periodExample } from '../site/public-examples.js';
import { dailyEvidence } from '../site/forecast-evidence.js';
import { tr } from '../i18n/runtime.js';
import { localizeClientLinks } from './language.js';

// 공개 예시 안에서 키보드로 읽던 표와 링크의 위치를 유지한다.
function replaceSection(section, html, contentsOnly = false) {
  const controls = 'summary, a[href], button, [tabindex]';
  const index = [...section.querySelectorAll(controls)].indexOf(document.activeElement);
  const opened = [...section.querySelectorAll('details')].map(d => d.open);
  const template = document.createElement('template');
  template.innerHTML = html;
  const next = contentsOnly ? section.cloneNode(false) : template.content.firstElementChild;
  if (contentsOnly) next.append(template.content);
  localizeClientLinks(next);
  next.querySelectorAll('details').forEach((d, i) => { if (i < opened.length) d.open = opened[i]; });
  section.replaceWith(next);
  if (index >= 0) next.querySelectorAll(controls)[index]?.focus({ preventScroll: true });
}

// 최초 SSR과 자정 뒤 화면에서 같은 날짜 조각을 사용한다.
export function refreshPeriodContext(root, mode, today, { personal = true } = {}) {
  const daily = mode === 'today' || mode === 'tomorrow';
  const date = mode === 'tomorrow' ? addDays(today, 1) : today;
  const box = document.querySelector('main .daybox');
  const html = daily
    ? dayBox(date, mode === 'tomorrow' ? tr('내일', 'Tomorrow') : tr('오늘', 'Today'))
    : mode === 'week' ? weekBox(today) : mode === 'month' ? monthBox(today) : '';
  if (box && html) replaceSection(box, html);
  const example = document.querySelector('#public-example[data-example-date]');
  if (example && html) replaceSection(example, daily ? dayExample(date, mode) : periodExample(mode, today));
  const evidence = document.querySelector('[data-daily-evidence]');
  if (evidence && daily) replaceSection(evidence, dailyEvidence(mode, today), true);
  let note = root.querySelector('[data-period-notice]');
  if (!personal) {
    note?.remove();
    return;
  }
  if (!note) {
    note = document.createElement('p');
    note.className = 'period-notice';
    note.dataset.periodNotice = '';
    note.setAttribute('role', 'status');
    root.prepend(note);
  }
  note.textContent = tr(`날짜가 바뀌어 ${isoDate(today)} 기준으로 다시 계산했어요.`, `The date changed. Your reading now uses ${isoDate(today)}.`);
}
