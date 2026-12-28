import readerStyle from '../styles/book-reader.css?inline';
import { addDays, isoDate, todayKST } from '../engine/core.js';
import { track } from './analytics.js';

// 기준은 보관한 책의 3부다. 표지·직장운 발췌·음력 토정비결과 구분한다.
export function wireCurrentMonth(main, goTo) {
  const yearTitle = main.querySelector('#part-3 h2')?.textContent.trim();
  const cards = [...main.querySelectorAll('#year-months .book-month-card')];
  if (!yearTitle || !cards.length) return;
  const note = document.querySelector('[data-purchase-result-note]');
  const jump = document.createElement('button');
  jump.type = 'button';
  jump.className = 'sbtn';
  let timer;
  const refresh = () => {
    window.clearTimeout(timer);
    const time = Date.now();
    const today = todayKST(time);
    // 긴 달은 브라우저 타이머 상한을 넘길 수 있어 다음 한국 자정까지만 예약한다.
    const midnight = Date.parse(isoDate(addDays(today, 1)) + 'T00:00:00+09:00');
    timer = window.setTimeout(refresh, midnight - time);
    const month = yearTitle === today.y + '년 운세' &&
      cards.find(card => card.querySelector('header h4')?.textContent.trim() === today.m + '월');
    if (month) {
      const label = `이번 달 바로 읽기 · 양력 ${today.m}월`;
      if (jump.textContent !== label) jump.textContent = label;
      if (!jump.isConnected) note.after(jump);
    } else if (jump.isConnected) {
      const focused = document.activeElement === jump;
      jump.remove();
      if (focused) {
        const target = document.querySelector('.credit-member-bar a') || note;
        if (target === note) note.tabIndex = -1;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
    }
    return month;
  };
  jump.addEventListener('click', () => {
    // 복귀 알림이 지연되거나 그 사이 자정을 넘어도 실제 이동 시점의 달을 쓴다.
    requestAnimationFrame(() => {
      const month = refresh();
      if (!month) return;
      goTo(month);
      track('book_month_jump', { product_id: 'bundle' });
    });
  });
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pagehide', () => window.clearTimeout(timer));
  refresh();
}

// 구매 당시 HTML과 PDF는 그대로 두고 열려 있는 책의 문서에만 적용한다.
export function prepareBookReader(main) {
  const doc = main.ownerDocument;
  const style = doc.createElement('style');
  style.textContent = readerStyle;
  doc.head.append(style);

  const table = main.querySelector('.book-together');
  if (table) labelComparison(table);

  // 이전 책은 점수를 다시 구하지 않고 당시 범례와 날짜의 표시를 그대로 읽는다.
  const key = main.querySelector('.book-cal-key');
  if (key) for (const tone of ['is-good', 'is-low']) {
    const label = key.querySelector('.' + tone)?.textContent.trim();
    if (!label) continue;
    for (const cell of main.querySelectorAll(`.book-cal span.${tone}:not([aria-label])`)) {
      const month = cell.closest('.book-cal').querySelector('b')?.textContent.trim();
      if (!month) continue;
      cell.setAttribute('role', 'img');
      cell.setAttribute('aria-label', `${month} ${cell.textContent.trim()}일 · ${label}`);
    }
  }

  const toc = main.querySelector('#toc');
  for (const link of main.querySelectorAll('.book-jump a[href]')) {
    const match = /^#(solar|lunar)-month-([1-9]|1[0-2])$/.exec(link.hash);
    if (!match) continue;
    const card = doc.getElementById(link.hash.slice(1));
    const header = card?.querySelector('header');
    if (!header || card.querySelector('.book-month-return')) continue;
    const calendar = match[1] === 'solar' ? '양력' : '음력';
    const month = calendar + ' ' + match[2] + '월';
    const actions = doc.createElement('div');
    actions.className = 'book-month-return';
    const back = doc.createElement('a');
    if (!link.id) link.id = 'index-' + card.id;
    back.href = '#' + link.id;
    back.textContent = calendar + ' 월 선택';
    back.setAttribute('aria-label', calendar + ' 월 선택 · ' + match[2] + '월로 돌아가기');
    actions.append(back);
    if (toc) {
      const contents = doc.createElement('a');
      contents.href = '#toc';
      contents.textContent = '전체 목차';
      contents.setAttribute('aria-label', month + '에서 전체 목차로 돌아가기');
      actions.append(contents);
    }
    header.after(actions);
  }
}

// 좁은 화면에서도 하나의 표를 유지한다. 화면용 열 이름을 낭독에서 제외하고
// 각 칸은 실제 열 제목과 그 달의 행 제목을 참조한다.
function labelComparison(table) {
  const columns = table.tHead?.rows[0]?.cells;
  if (columns?.length !== 4 || !table.tBodies.length) return;
  const doc = table.ownerDocument;
  table.setAttribute('role','table');
  table.setAttribute('aria-label','양력 월별 사주와 토정비결 비교');
  for (const group of [table.tHead, ...table.tBodies]) group.setAttribute('role','rowgroup');
  for (const row of table.rows) row.setAttribute('role','row');
  for (const header of columns) {
    if (!header.id) header.id = 'together-col-' + header.cellIndex;
    header.scope = 'col';
    header.setAttribute('role','columnheader');
  }
  for (const row of table.tBodies[0].rows) {
    if (row.cells.length !== columns.length) continue;
    const month = row.cells[0];
    const first = doc.createElement('th');
    for (const attr of month.attributes) first.setAttribute(attr.name, attr.value);
    first.append(...month.childNodes);
    month.replaceWith(first);
    first.scope = 'row';
    if (!first.id) first.id = 'together-row-' + row.rowIndex;
    for (const cell of row.cells) {
      const column = columns[cell.cellIndex];
      cell.setAttribute('role', cell === first ? 'rowheader' : 'cell');
      cell.headers = cell === first ? column.id : first.id + ' ' + column.id;
      const label = doc.createElement('i');
      label.className = 'book-cell-label';
      label.setAttribute('aria-hidden','true');
      label.dataset.column = cell === first ? '양력' : column.textContent.trim();
      cell.prepend(label);
    }
  }
}
