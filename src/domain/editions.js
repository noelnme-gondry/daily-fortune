import { editions } from '../content/editions.js';
import { models } from './edition-models.js';
import { monthParts, rawOf, scale } from './career-score.js';
import { monthPillar } from '../engine/calendar.js';
import { addDays, BR_MAIN, daysIn, isoDate, josa, tenGod } from '../engine/core.js';
import { dayReadingFactors, CATS, scoresOf, combine } from '../engine/fortune.js';

// 직장운은 절기 구간의 가운데 날, 나머지는 매달 15일을 점수와 조언의 공통 기준으로 쓴다.
export function editionGod(chart, month) {
  return tenGod(chart.dm, BR_MAIN[monthPillar(month.mid ?? { y: month.y, m: month.m, d: 15 }).b]);
}

export function editionMonths(id, chart, today, length = 24) {
  const spec = editions[id];
  return Array.from({ length }, (_, i) => {
    const m = ((today.m - 1 + i) % 12) + 1;
    const y = today.y + Math.floor((today.m - 1 + i) / 12);
    const parts = monthParts(chart, { y, m, d: 15 });
    const monthly = scoresOf(combine(parts), 'ym').cats;
    const scores = spec.axes
      ? spec.axes.map((axis) => monthly[CATS.indexOf(axis)])
      : models[id].map((model) => scale(rawOf(parts, model), model.reference));
    return { y, m, label: y + '년 ' + m + '월', scores, through: isoDate({ y, m, d: daysIn(y, m) }) };
  });
}

export function editionPlan(id, chart, today) {
  const months = editionMonths(id, chart, today);
  const peaks = [0, 1].map((n) => months.reduce((a, b) => (b.scores[n] > a.scores[n] ? b : a)));
  const steps = editions[id].stages.map(([name, action, key], i) => {
    const options = Array.from({ length: 7 }, (_, k) => {
      const date = addDays(today, 1 + 7 * i + k);
      const score = dayReadingFactors(chart, date).find((f) => f.key === key).score;
      return { date: isoDate(date), score };
    });
    const picks = options.sort((a, b) => b.score - a.score).slice(0, 2);
    return { name, action, key, picks };
  });
  return { months, peaks, steps };
}

// 같은 근거의 문장이 겹치면 두 번째 달에는 달라진 내용과 실제 순위만 남긴다.
export function monthNotes(spec, rows, a, b) {
  const sentences = text => text.split(/(?<=[.!?])\s+/);
  const stripMonth = text => text.replace(/^\d+월[은는]\s*/, '');
  const basis = text => stripMonth(text).replace(/^(다만|또)\s+/, '');
  const normalize = a.task ? basis : stripMonth;
  const previous = new Set(sentences(a.reading).map(normalize));
  return [a,b].map((m,index)=>{
    const ranks = m.scores.map((score,n)=>1+rows.filter(row=>row.scores[n]>score).length);
    const summary = m.scores.map((score,n)=>spec.pair[n]+' '+score+'점('+ranks[n]+'위)').join(' · ');
    const distinct = sentences(m.reading).filter(s=>!previous.has(normalize(s)));
    if (m.task) {
      // 새 판본은 월운의 근거와 반대 근거를 짝으로 남긴다. 같은 설명이
      // 되풀이되는 경우 두 달 중 달라진 근거만 다시 인용한다.
      const phrases = index ? distinct : sentences(m.reading);
      const text = phrases.join(' ').replace(/^(다만|또)\s+/, '') ||
        '앞에서 짚은 월운의 근거가 같아 두 항목의 순위를 나란히 보세요.';
      const review = m.review;
      const show = review && (!index || review.action !== a.review?.action);
      return { ...m, summary, text, review:show ? review : null };
    }
    const text = !index ? m.reading : distinct.length>=2 ? distinct.join(' ') :
      '두 달은 사주 풀이에서 겹치는 대목이 많아요. '+(Math.abs(m.scores[0]-m.scores[1])<5?
        '이달의 두 점수도 비슷하니 실제 조건에 맞춰 선택해 보세요.' : spec.focus[m.scores[0]>m.scores[1]?0:1]);
    return { ...m, summary, text };
  });
}

export function compareMonths(spec, a, b) {
  return spec.pair.map((name, i) => {
    const delta = a.scores[i] - b.scores[i];
    if (!delta) return name + ' · 두 달 모두 ' + a.scores[i] + '점';
    return name + ' · ' + (delta > 0 ? a : b).label + '에 ' + Math.abs(delta) + '점 더 높아요.';
  });
}

const num = (n) => Math.round(n).toLocaleString('ko-KR');
const diff = (n, unit) => (n === 0 ? '변화 없음' : num(Math.abs(n)) + unit + (n > 0 ? ' 늘어요' : ' 줄어요'));
export function worksheet(id, values, today, spec = editions[id]) {
  if (
    !spec ||
    !spec.fields ||
    values.length !== spec.fields.length ||
    values.some((v) => String(v ?? '').trim() === '')
  )
    return null;
  if (spec.offsets) {
    const [y, m, d] = String(values[0]).split('-').map(Number);
    if (!/^\d{4}-\d\d-\d\d$/.test(values[0]) || y < 1900 || y > 9999 || m < 1 || m > 12 || d < 1 || d > daysIn(y, m))
      return null;
    return spec.offsets.map((n, i) => {
      const date = isoDate(addDays({ y, m, d }, -n));
      return date + ' · ' + spec.stages[i][0] + (date < today ? ' (지난 일정)' : '');
    });
  }
  const [a, b, c, d, e] = values.map(Number);
  if (!spec.units) {
    if (!Number.isInteger(a) || !spec.cases[a]) return null;
    return spec.cases[a].slice(1);
  }
  if (values.some((v) => !Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 1e11)) return null;
  if (id === 'money' && spec.student) {
    if (![a,b,c].every(Number.isInteger) || !c) return null;
    return b > a ? ['따로 둘 돈이 ' + num(b - a) + '원 부족해요.']
      : ['쓸 수 있는 돈 ' + num(a - b) + '원', '하루에 ' + num(Math.floor((a - b) / c)) + '원까지 쓸 수 있어요.'];
  }
  if (id === 'money' && c >= 0.01)
    return ['한 건에 남는 금액 ' + num(a - b) + '원', '시간당 ' + num((a - b) / c) + '원'];
  if (id === 'move' && Number.isInteger(e) && e <= 31 && c <= 1440 && d <= 1440)
    return [(spec.student ? '한 달 차비가 ' : '월비용이 ') + diff(b - a, '원'), (spec.student ? '한 달 이동 시간이 ' : '월 통근 시간이 ') + diff((d - c) * e, '분')];
  if (id === 'health' && Number.isInteger(a) && a <= 7 && b <= 1440 && c <= 10080) {
    const minutes = a * b - c;
    return [
      minutes < 0
        ? '비워 둔 시간보다 ' + num(-minutes) + '분 더 잡혔어요.'
        : '아직 비어 있는 시간은 ' + num(minutes) + '분이에요.',
    ];
  }
  return null;
}

// 비교 순서를 뒤집어도 실행 순서는 실제 달력의 앞뒤를 따른다.
// 문장은 책에 같이 저장해 두어, 보관함에서 다시 열어도 구매한 판본을 읽게 한다.
export function monthDecision(rows, a, b, guidance) {
  const [early, late] = rows.indexOf(a) < rows.indexOf(b) ? [a,b] : [b,a];
  const pick = guidance.comparison;
  if (pick && early.label === pick.first && late.label === pick.second) return pick.advice;
  const [x,y] = early.scores.map((s,i)=>s-late.scores[i]);
  if (!x && !y) return guidance.equal;
  if (x*y < 0) return guidance.split[x>0 ? 0 : 1];
  const lead = x+y>0 ? early : late;
  const [left, right] = guidance.pair;
  const difference = x && y
    ? josa(left, '과/와') + ' ' + right + ' 모두 더 높아요.'
    : (x ? left : right) + '만 더 높고 ' + josa(x ? right : left, '은/는') + ' 동점이에요.';
  return lead.label + '에 ' + difference + ' ' + guidance.together;
}
