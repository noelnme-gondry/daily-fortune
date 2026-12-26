import { esc } from './util.js';

export function scoreBars(rows) {
  return rows.map(([label, value]) => `<div class="q-score"><span>${esc(label)}</span><i><u style="width:${value}%"></u></i><b>${value}점</b></div>`).join('');
}
