import { BR_MAIN, DAY_MS, groupOf, hash, tenGod, toUTC } from '../engine/core.js';
import { isEnglish } from '../i18n/runtime.js';
import { laterText, workWords } from './later-voice.js';
import { TITLE } from '../content/plain-reading.js';
import { bandOf } from './score-band.js';
import { studentText, studentWords } from './student-voice.js';
import { dayPillar } from '../engine/calendar.js';
import { dailyActivities, stageLines } from '../content/life-stages.js';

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

// 12일 주기 안에서 이 계열의 몇 번째 날인지를 센다. 조회 순서나 브라우저 저장 여부에 영향을 받지 않는다.
const epochBranch = dayPillar({ y: 1970, m: 1, d: 1 }).b;
function dailyNote(chart, date, key, note, tg) {
  const group = groupOf(tg);
  const activities = dailyActivities[lifeStage(chart.birth, date)][key][group];
  const day = Math.floor(toUTC(date) / DAY_MS) + epochBranch;
  const cycle = Math.floor(day / 12);
  let n = hash(chart.key + key);
  BR_MAIN.forEach((stem, b) => {
    if (groupOf(tenGod(chart.dm, stem)) === group) n += cycle + Number(b < day - cycle * 12);
  });
  const options = [note.text, ...activities];
  return { ...note, text: options[((n % options.length) + options.length) % options.length] };
}

// 주간은 본문의 실천 조언과 같이 남은 요일을 우선한다. 지난주라면 한 주 전체를 본다.
export function addStageNotes(chart, today, report) {
  if (isEnglish()) return;
  const date = report.kind === 'day' ? report.date : today;
  const age = lifeStage(chart.birth, date);
  if (!age) return;
  const remaining = report.days?.filter(row => toUTC(row.date) >= toUTC(today));
  const days = remaining?.length ? remaining : report.days;
  const rewrite = age === 'student' ? studentText : laterText;
  const unwanted = age === 'student' ? studentWords : workWords;
  const used = new Set();
  const rows = report.cats.map((cat, i) => {
    const pillar = report.pillar ?? days?.reduce((a, b) => b.cats[i] > a.cats[i] ? b : a).pillar;
    const tg = pillar && tenGod(chart.dm, BR_MAIN[pillar.b]);
    const note = pillar && stageNote(chart, date, pillar, cat.key, cat.score);
    if (note) cat.stage = report.kind === 'day' ? dailyNote(chart, date, cat.key, note, tg) : note;
    const opts = { key: cat.key, tg, up: cat.score >= 60, seed: report.key, used, own: true };
    if (cat.text) cat.text = rewrite(cat.text, opts);
    if (age === 'student' && cat.reading) {
      for (const part of ['reason', 'outlook', 'action', 'opportunity', 'caution', 'basis', 'text']) {
        if (cat.reading[part]) cat.reading[part] = rewrite(cat.reading[part], { ...opts, own: part === 'action' });
      }
    }
    return opts;
  });
  // 제목은 최상위뿐 아니라 점수가 근접한 분야나 주의할 분야에서도 정한다.
  const focus = report.cats.findIndex(cat => cat.key === report.focusKey);
  if (report.overall?.outlook && focus >= 0) {
    const { key, score } = report.cats[focus];
    const { overall } = report;
    overall.outlook = rewrite(overall.outlook, { ...rows[focus], own: false });
    if (unwanted(overall.headline) && (report.kind === 'day' || age === 'student')) {
      const title = TITLE[key][bandOf(score)].find(text => !unwanted(text));
      if (title) overall.headline = title.replaceAll('{U}', ({ week: '주', month: '달', year: '해' })[report.kind] ?? '날');
    }
  }
}

// 열두 달 글. 무료 화면은 이용자의 오늘 나이로, 책과 그 미리보기는 책의 해가 끝날 때 나이로 정한다.
// own: 마지막 할 일까지 이 나이의 생활로 바꾼다(무료 화면).
export function laterMonths(chart, today, months, own = true) {
  const age = lifeStage(chart.birth, today);
  if (isEnglish() || !age) return months;
  const rewrite = age === 'student' ? studentText : laterText;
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
      month.text = rewrite(lead, { ...options, key: best.key, up: best.score >= 60 }) +
        (at < 0 ? '' : ' ' + rewrite(month.text.slice(at).trim(), { ...options, key: worst.key, up: false, own: false }));
    }
    for (const cat of cats) if (cat.text) cat.text = rewrite(cat.text, { ...options, key: cat.key, up: cat.score >= 60 });
  }
  return months;
}
