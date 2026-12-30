import { BR_MAIN, groupOf, tenGod } from '../engine/core.js';
import { isEnglish } from '../i18n/runtime.js';
import { stageLines } from '../content/life-stages.js';

// 만 20세가 되기 전과 만 65세부터는 직장·수입·연애를 전제한 풀이가 맞지 않을 수 있다.
export function lifeStage(birth, today) {
  const age = today.y - birth.y - (today.m < birth.m || (today.m === birth.m && today.d < birth.d) ? 1 : 0);
  return age < 20 ? 'student' : age >= 65 ? 'later' : null;
}

// 그 기간에 들어온 기운(지지의 십신)과 분야 점수로 한 줄을 고른다. 60점 미만이면 살필 점을 말한다.
export function stageNote(chart, today, pillar, key, score) {
  const stage = lifeStage(chart.birth, today), bank = stage && stageLines[stage];
  if (!bank?.[key]) return null;
  return { label: bank.label, text: bank[key][groupOf(tenGod(chart.dm, BR_MAIN[pillar.b]))][Number(score < 60)] };
}

// 무료 풀이의 분야별 결과에 붙인다. 주간은 그 분야 점수가 가장 높은 날의 기운을 본다.
export function addStageNotes(chart, today, report) {
  if (isEnglish()) return;
  report.cats.forEach((cat, i) => {
    const pillar = report.pillar ?? report.days?.reduce((a, b) => b.cats[i] > a.cats[i] ? b : a).pillar;
    const note = pillar && stageNote(chart, today, pillar, cat.key, cat.score);
    if (note) cat.stage = note;
  });
}
