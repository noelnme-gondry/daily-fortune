import { BR_MAIN, groupOf, tenGod } from '../engine/core.js';
import { isEnglish } from '../i18n/runtime.js';
import { laterText, workWords } from './later-voice.js';
import { TITLE } from '../content/plain-reading.js';
import { bandOf } from './score-band.js';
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
  if (lifeStage(chart.birth, today) !== 'later') return;
  // 덧붙이는 한 줄만으로는 본문이 여전히 직장 이야기로 남는다. 본문도 이 나이의 생활로 바꾼다.
  const used = new Set();
  const rows = report.cats.map((cat, i) => {
    const pillar = report.pillar ?? report.days?.reduce((a, b) => b.cats[i] > a.cats[i] ? b : a).pillar;
    return { key: cat.key, tg: pillar && tenGod(chart.dm, BR_MAIN[pillar.b]), up: cat.score >= 60, seed: report.key, used, own: true };
  });
  report.cats.forEach((cat, i) => { if (cat.text) cat.text = laterText(cat.text, rows[i]); });
  // 제목은 최상위뿐 아니라 점수가 근접한 분야나 주의할 분야에서도 정한다.
  const focus = report.cats.findIndex(cat => cat.key === report.focusKey);
  if (report.overall?.outlook && focus >= 0) {
    const { key, score } = report.cats[focus];
    const { overall } = report;
    overall.outlook = laterText(overall.outlook, { ...rows[focus], own: false });
    if (report.kind === 'day' && workWords(overall.headline)) {
      const title = TITLE[key][bandOf(score)].find(text => !workWords(text));
      if (title) overall.headline = title.replaceAll('{U}', '날');
    }
  }
}

// 열두 달 글. 무료 화면은 이용자의 오늘 나이로, 책과 그 미리보기는 책의 해가 끝날 때 나이로 정한다.
// own: 마지막 할 일까지 이 나이의 생활로 바꾼다(무료 화면).
export function laterMonths(chart, today, months, own = true) {
  if (isEnglish() || lifeStage(chart.birth, today) !== 'later') return months;
  const used = new Set();
  for (const month of months) {
    const options = { tg: month.tgB ?? tenGod(chart.dm, BR_MAIN[month.pillar.b]), seed: 'm' + month.m, used, own };
    const cats = month.cats ?? [];
    // 무료 월 카드는 합산 결과의 본문을, 책과 미리보기는 분야별 본문을 보여 준다.
    if (own && month.text && cats.length) {
      const best = cats.reduce((a, b) => a.score >= b.score ? a : b);
      const worst = cats.reduce((a, b) => a.score < b.score ? a : b);
      const at = month.worst ? month.text.lastIndexOf(' 다만 ' + worst.name + '(') : -1;
      const lead = at < 0 ? month.text : month.text.slice(0, at);
      month.text = laterText(lead, { ...options, key: best.key, up: best.score >= 60 }) +
        (at < 0 ? '' : ' ' + laterText(month.text.slice(at).trim(), { ...options, key: worst.key, up: false, own: false }));
    }
    for (const cat of cats) if (cat.text) cat.text = laterText(cat.text, { ...options, key: cat.key, up: cat.score >= 60 });
  }
  return months;
}
