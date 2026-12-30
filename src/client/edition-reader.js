import { editions } from '../content/editions.js';
import { worksheet, compareMonths, monthNotes, monthDecision } from '../domain/editions.js';
import { isoDate, todayKST } from '../engine/core.js';

export function mountWorksheet(doc) {
  const root = doc.querySelector('[data-worksheet]');
  const id = doc.querySelector('[data-edition]')?.dataset.edition;
  if (!root || !Object.hasOwn(editions, id)) return;
  const spec = editions[id];
  const area = doc.querySelector('[data-windows]');
  if (area) {
    const rows = JSON.parse(area.dataset.windows);
    const output = doc.querySelector('.ed-comparison');
    const names = rows.map((m, i) => `<option value="${i}">${m.label}</option>`).join('');
    area.innerHTML = `<label>첫 번째 달<select>${names}</select></label><label>두 번째 달<select>${names}</select></label>`;
    const [a, b] = area.querySelectorAll('select');
    b.value = area.dataset.second;
    output.setAttribute('aria-live', 'polite');
    area.addEventListener('change', () => {
      if (a.value === b.value) {
        output.textContent = '두 날짜가 같은 달이에요. 다른 달을 하나 골라 보세요.';
        return;
      }
      const first = rows[a.value],
        second = rows[b.value];
      const diff = doc.createElement('div');
      diff.className = 'ed-dates';
      for (const s of compareMonths(spec, first, second)) {
        const el = doc.createElement('div');
        el.textContent = s;
        diff.append(el);
      }
      output.replaceChildren(diff);
      for (const m of monthNotes(spec, rows, first, second)) {
        const card = doc.createElement('article'),
          title = doc.createElement('b'),
          note = doc.createElement('p');
        title.textContent = m.label + ' · ' + (m.task || m.field + ' ' + m.score + '점');
        const summary = doc.createElement('p');
        summary.textContent = m.summary;
        note.textContent = m.text;
        card.append(title, summary, note);
        if (m.review) {
          const reason = doc.createElement('small');
          const task = doc.createElement('p');
          reason.textContent = m.review.label;
          task.textContent = m.review.reason+' '+m.review.action;
          card.append(reason, task);
        }
        output.append(card);
      }
      if (area.dataset.decision) {
        const tip = doc.createElement('blockquote');
        tip.textContent = monthDecision(rows, first, second, JSON.parse(area.dataset.decision));
        output.append(tip);
      }
    });
  }
  const kind = spec.offsets ? 'date' : spec.units ? 'number' : 'select';
  root.innerHTML = `<form><b>${spec.result}</b><p>${spec.guide}</p>
    ${spec.fields
      .map(
        (label, i) => `<label>${label}${spec.units ? ' (' + spec.units[i] + ')' : ''}
    ${kind === 'select' ? `<select>${spec.cases.map(([title], j) => `<option value="${j}">${title}</option>`).join('')}</select>` : `<input type="${kind}" required ${kind === 'number' ? 'min="0" step="any" inputmode="decimal"' : ''}>`}</label>`,
      )
      .join('')}
    ${kind === 'select' ? '' : '<button type="button">내 조건으로 보기</button>'}<output aria-live="polite"></output></form>`;
  const inputs = [...root.querySelectorAll('input,select')];
  const result = root.querySelector('output');
  // 새 책의 상황별 해석은 저장된 본문을 그대로 쓴다. 인쇄 시에는 세 가지를 모두 남긴다.
  const examples = kind === 'select' ? [...doc.querySelectorAll('#cases [data-case]')] : [];
  const show = () => {
    if (examples.length) {
      const selected = examples[inputs[0].selectedIndex];
      if (!selected) return;
      result.textContent = Array.from(selected.children).slice(1).map(node => node.textContent).join('\n\n');
      root.dataset.interactive = '';
      return;
    }
    const lines = worksheet(
      id,
      inputs.map((i) => i.value),
      isoDate(todayKST()),
    );
    result.textContent = lines?.join('\n') || '입력한 값과 단위를 확인해 주세요.';
  };
  root.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    show();
  });
  if (kind === 'select') {
    inputs[0].addEventListener('change', show);
    show();
  } else {
    root.querySelector('button').addEventListener('click', show);
    for (const input of inputs)
      input.addEventListener('input', () => {
        result.textContent = '';
      });
  }
}
