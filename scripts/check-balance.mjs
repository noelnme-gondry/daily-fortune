// 이용자 한 사람에게 보이는 결과를 묶어서 검사한다: 분야 쏠림, 지난 날짜 조언, 문장 반복, 상품 간 중복, 조언 분류.
// 사용: node scripts/check-balance.mjs [--only=fields|dates|books]
// 표본은 고정된 난수로 만든 가상 사주다. 실제 이용자의 정보는 쓰지 않는다.
import { CATS, year, yearMonths, week, month } from '../src/engine/fortune.js';
import { dow } from '../src/engine/core.js';
import { classify } from '../src/domain/judgment.js';
import { createFortuneReport } from '../src/server/fortune-report.js';
import { sampleCharts } from './gen-calibration.mjs';

const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
// 지금 실제로 지키는 값에 약간의 여유를 둔 상한이다. 값을 올려서 통과시키지 않는다.
export const limits = {
  '연간 최고 분야 쏠림': 0.25, '연간 최저 분야 쏠림': 0.25,
  '월간 최고 분야 쏠림': 0.25, '월간 최저 분야 쏠림': 0.25,
  '주간 지난 요일 조언': 0, '월간 지난 날짜 조언': 0, '연간 지난 달 조언': 0,
  '분류하지 못한 조언': 0,
  '책 안 같은 문장(1권당)': 1, '절반 넘는 사람에게 같은 해설(문장 수)': 4, '상품 사이 같은 해설(1인당)': 2,
};
const found = {};
const share = (hits, n) => n ? hits / n : 0;

export function strip(html) {
  return html.replace(/<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>/g, '')
    .replace(/<(?:\/(?:p|li|small|h\d|div|td|span|b|blockquote)|br)[^>]*>/g, '\n').replace(/<[^>]+>/g, '');
}
export function sentencesOf(html) {
  return strip(html).split(/\n|(?<=[.!?])\s+/).map(s => s.replace(/^.*?— /, '').trim()).filter(s => s.length > 18 && /[.!?]$/.test(s));
}

function fields() {
  const charts = sampleCharts(400, 99);
  const tally = { 연간: [[], []], 월간: [[], []] };
  // 공동 최고·최저는 나눠 센다. 앞에 놓인 분야가 이득을 보지 않게 한다.
  const count = (kind, scores) => [Math.max(...scores), Math.min(...scores)].forEach((edge, side) => {
    const tied = scores.filter(n => n === edge).length;
    tally[kind][side].push(scores.map(n => n === edge ? 1 / tied : 0));
  });
  for (const c of charts) {
    count('연간', year(c, 2027).cats.map(x => x.score));
    for (const m of yearMonths(c, 2027)) count('월간', m.cats.map(x => x.score));
  }
  for (const [kind, sides] of Object.entries(tally)) sides.forEach((rows, side) => {
    found[`${kind} ${side ? '최저' : '최고'} 분야 쏠림`] = Math.max(...CATS.map((_, i) => share(rows.reduce((sum, row) => sum + row[i], 0), rows.length)));
  });
}

function dates() {
  const charts = sampleCharts(60, 41), names = '월화수목금토일';
  const advice = new Set();
  const run = (key, points, read, past) => {
    let n = 0, hits = 0;
    for (const c of charts) for (const at of points) for (const { text } of read(c, at)) {
      n++; hits += Number(past(text, at)); advice.add(text.split(/(?<=[.!?])\s+/).at(-1));
    }
    found[key] = share(hits, n);
  };
  const last = found => +(found[2] || found[1]);
  run('주간 지난 요일 조언', [{ y: 2027, m: 1, d: 7 }, { y: 2027, m: 3, d: 19 }, { y: 2027, m: 6, d: 12 }],
    (c, at) => week(c, at, { published: true, today: at }).cats,
    (text, at) => [...text.matchAll(/([월화수목금토일])요일/g)].some(m => names.indexOf(m[1]) < (dow(at) + 6) % 7));
  run('월간 지난 날짜 조언', [{ y: 2027, m: 1, d: 20 }, { y: 2027, m: 4, d: 11 }, { y: 2027, m: 7, d: 28 }],
    (c, at) => month(c, at.y, at.m, { published: true, today: at }).cats,
    // '지난달 12일에서 이번 달 8일로'처럼 날의 수를 세는 말은 날짜가 아니다.
    (text, at) => [...text.matchAll(/(\d+)(?:~(\d+))?일(?=[에엔부·])(?!에서)/g)].some(m => last(m) < at.d));
  run('연간 지난 달 조언', [{ y: 2027, m: 6, d: 1 }, { y: 2027, m: 10, d: 5 }],
    (c, at) => year(c, at.y, 'this', { today: at }).cats,
    (text, at) => [...text.matchAll(/(\d+)(?:~(\d+))?월/g)].some(m => last(m) < at.m));
  const vague = [...advice].filter(line => !classify(line).sure);
  found['분류하지 못한 조언'] = vague.length;
  if (vague.length) console.log(vague.slice(0, 5));
}

function books() {
  const today = { y: 2027, m: 1, d: 1 }, people = sampleCharts(40, 63).map(c => c.input);
  const ids = ['career', 'money', 'study', 'love', 'move', 'social', 'health'];
  const readers = new Map(), crossed = new Map();
  let repeats = 0;
  people.forEach((input) => {
    const { reports } = createFortuneReport({ productId: 'bundle_' + ids.join('_'), people: [{ ...input, name: '', timeMode: 'exact', noTime: false }],
      privacyConsent: true, targetYear: 2027, tojeongYear: 2027, start: '2027-01-01' }, today);
    const seen = new Set();
    for (const key of ['book', ...ids]) {
      const lines = sentencesOf(reports[key]), own = new Set(lines);
      if (key === 'book') {
        repeats += lines.length - own.size;
        for (const line of own) readers.set(line, (readers.get(line) || 0) + 1);
      }
      for (const line of own) { if (seen.has(line)) crossed.set(line, (crossed.get(line) || 0) + 1); seen.add(line); }
    }
  });
  // 거의 모든 사람에게 나오는 문장은 보는 법을 알리는 안내다. 풀이가 겹치는지만 센다.
  const notice = n => n >= people.length * 0.95;
  const common = [...readers].filter(([, n]) => n > people.length / 2 && !notice(n)).sort((a, b) => b[1] - a[1]);
  common.forEach(([line, n]) => console.log('  같은 해설', n + '/' + people.length, line));
  found['책 안 같은 문장(1권당)'] = repeats / people.length;
  found['절반 넘는 사람에게 같은 해설(문장 수)'] = common.length;
  found['상품 사이 같은 해설(1인당)'] = [...crossed.values()].filter(n => !notice(n)).reduce((a, b) => a + b, 0) / people.length;
}

const parts = { fields, dates, books };
if (only && !parts[only]) throw new Error('알 수 없는 검사 ' + only);
for (const [name, run] of Object.entries(parts)) if (!only || only === name) run();
let failed = false;
for (const [key, value] of Object.entries(found)) {
  const over = value > limits[key];
  failed ||= over;
  console.log(over ? '초과' : '통과', key, Number(value.toFixed(3)), '상한', limits[key]);
}
if (failed) process.exit(1);
