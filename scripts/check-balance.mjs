// 이용자 한 사람에게 보이는 결과를 묶어서 검사한다: 분야 쏠림, 지난 날짜 조언, 문장 반복, 상품 간 중복, 조언 분류.
// 사용: node scripts/check-balance.mjs [--only=fields|dates|books|advice|later]
// 표본은 고정된 난수로 만든 가상 사주다. 실제 이용자의 정보는 쓰지 않는다.
import { CATS, day, dayReadingFactors, year, yearMonths, week, month } from '../src/engine/fortune.js';
import { addDays, dow } from '../src/engine/core.js';
import { spokenIn } from '../src/domain/edition-actions.js';
import { addStageNotes, lifeStage } from '../src/domain/life-stage.js';
import { laterEditions, laterSlots } from '../src/content/later-editions.js';
import { publishedDay } from '../src/domain/published-day.js';
import { classify } from '../src/domain/judgment.js';
import { createFortuneReport, normalizeReading, renderReading } from '../src/server/fortune-report.js';
import { sampleCharts } from './gen-calibration.mjs';

const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
// 지금 실제로 지키는 값에 약간의 여유를 둔 상한이다. 값을 올려서 통과시키지 않는다.
export const limits = {
  '연간 최고 분야 쏠림': 0.25, '연간 최저 분야 쏠림': 0.25,
  '월간 최고 분야 쏠림': 0.25, '월간 최저 분야 쏠림': 0.25,
  '주간 지난 요일 조언': 0, '월간 지난 날짜 조언': 0, '연간 지난 달 조언': 0,
  '분류하지 못한 조언': 0,
  '책 안 같은 문장(1권당)': 1, '절반 넘는 사람에게 같은 해설(문장 수)': 0, '열에 넷 넘는 사람에게 같은 해설(문장 수)': 2, '상품 사이 같은 해설(1인당)': 2,
  '강화판을 먼저 산 뒤 책에 되풀이되는 조언(1인당)': 1,
  '반대 근거가 달라도 같은 하루 조언': 0.05,
  '만 65세부터 반대 근거가 달라도 같은 하루 조언': 0.05,
  '만 65세 미만 반대 근거가 달라도 같은 하루 조언': 0.05,
  '만 65세부터 절반 넘게 겹치는 직장운 강화판 해설(문장 수)': 0,
  '만 65세부터 직장·시험을 전제한 무료 풀이': 0.03, '만 65세부터 직장·시험을 전제한 책 문장': 0.01, '만 65세부터 직장·시험을 전제한 강화판 문장': 0.002,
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
  let repeats = 0, again = 0, checked = 0;
  people.forEach((input, n) => {
    const { reports } = createFortuneReport({ productId: 'bundle_' + ids.join('_'), people: [{ ...input, name: '', timeMode: 'exact', noTime: false }],
      privacyConsent: true, targetYear: 2027, tojeongYear: 2027, start: '2027-01-01' }, today);
    // 강화판을 먼저 사고 책을 나중에 사도 같은 조언을 다시 읽지 않는다.
    if (n % 5 === 0) {
      const editions = ids.map(id => reports[id]), said = spokenIn(editions);
      const later = renderReading(normalizeReading({ productId: 'bundle', people: [{ ...input, name: '', timeMode: 'exact', noTime: false }],
        privacyConsent: true, targetYear: 2027, tojeongYear: 2027 }, today), today, undefined, false, editions).reports.book;
      again += new Set(sentencesOf(later).filter(line => /(세요|둡니다|만합니다)\.$/.test(line) && (said.has(line) || said.covers(line)))).size;
      checked++;
    }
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
  found['열에 넷 넘는 사람에게 같은 해설(문장 수)'] = [...readers.values()].filter(n => n > people.length * 0.4 && !notice(n)).length;
  found['강화판을 먼저 산 뒤 책에 되풀이되는 조언(1인당)'] = again / checked;
  found['상품 사이 같은 해설(1인당)'] = [...crossed.values()].filter(n => !notice(n)).reduce((a, b) => a + b, 0) / people.length;
}

// 주된 근거가 같고 반대 근거가 다른 두 사람(또는 두 날)이 같은 조언을 읽는 비율.
function advice() {
  const rows = new Map();
  sampleCharts(16, 91).forEach(c => {
    for (let j = 0; j < 21; j++) {
      const d = addDays({ y: 2027, m: 3, d: 1 }, j), factors = dayReadingFactors(c, d);
      const older = lifeStage(c.birth, d) === 'later';
      publishedDay(c, day(c, d)).forEach(({ action }, i) => {
        const name = f => f && f[0] + (f[1] > 0 ? '+' : '-'), key = CATS[i] + name(factors[i].main);
        if (!rows.has(key)) rows.set(key, []);
        rows.get(key).push({ counter: name(factors[i].counter), action, older });
      });
    }
  });
  // 연령별 발행 문구가 전체 평균에 가려지지 않도록 같은 연령대끼리도 집계한다.
  const groups = ['', '만 65세부터 ', '만 65세 미만 '].map(prefix => ({ prefix, n: 0, hits: 0 }));
  for (const list of rows.values()) list.forEach((row, i) => {
    for (let j = 0; j < i; j++) {
      const other = list[j];
      if (row.counter === other.counter) continue;
      const repeated = Number(row.action === other.action);
      groups[0].n++;
      groups[0].hits += repeated;
      if (row.older === other.older) {
        const group = groups[row.older ? 1 : 2];
        group.n++;
        group.hits += repeated;
      }
    }
  });
  for (const { prefix, hits, n } of groups) {
    if (!n) throw new Error(prefix + '하루 조언 비교 표본이 없습니다.');
    found[prefix + '반대 근거가 달라도 같은 하루 조언'] = share(hits, n);
  }
}

// 나이에 맞춘 문장에도 남는 말(자격증, 예전 동료)은 직장을 전제하지 않으므로 세지 않는다.
const workLife = /업무|회의|상사|회사|부서|실적|결재|승진|이직|면접|이력서|취업|출근|퇴근|야근|거래처|고객|납품|견적|직책|직급|성적|과제|예제|근무|윗사람|직장(?!운)/;
function later() {
  const today = { y: 2027, m: 3, d: 9 }, elders = sampleCharts(200, 63).filter(c => lifeStage(c.birth, today) === 'later').slice(0, 24);
  let n = 0, hits = 0, lines = 0, worded = 0, editionLines = 0, editionHits = 0;
  // 이사 강화판의 '견적'과 '열쇠 인계'는 이사에 쓰는 말이다.
  const examLife = /시험|모의|답안|오답|채점|이력서|면접|지원서|단가|의뢰|거래처/, moving = /견적|열쇠 인계/;
  elders.forEach((c, i) => {
    const texts = publishedDay(c, day(c, today)).map(x => [x.headline, x.reason, x.scene, x.action].join(' '));
    for (const r of [week(c, today, { published: true, today }), month(c, 2027, 3, { published: true, today }), year(c, 2027, 'this', { today })]) {
      addStageNotes(c, today, r);
      texts.push(...r.cats.map(x => x.text));
    }
    n += texts.length; hits += texts.filter(t => workLife.test(t)).length;
    if (i % 4) return;
    const { reports } = createFortuneReport({ productId: 'bundle_career_money_study_love_move_social_health', people: [{ ...c.input, name: '', timeMode: 'exact', noTime: false }],
      privacyConsent: true, targetYear: 2027, tojeongYear: 2027, start: '2027-03-09' }, today);
    for (const [id, html] of Object.entries(reports)) if (id !== 'book') {
      const read = sentencesOf(html);
      editionLines += read.length;
      editionHits += read.filter(line => (workLife.test(line) || examLife.test(line)) && !(id === 'move' && moving.test(line))).length;
    }
    const read = sentencesOf(reports.book);
    lines += read.length; worded += read.filter(line => workLife.test(line)).length;
  });
  found['만 65세부터 직장·시험을 전제한 무료 풀이'] = share(hits, n);
  found['만 65세부터 직장·시험을 전제한 책 문장'] = share(worded, lines);
  found['만 65세부터 직장·시험을 전제한 강화판 문장'] = share(editionHits, editionLines);

  // 표지·점수 설명은 빼고 이 나이에 맞춘 직장운 원고만 비교한다. 한 문장은 한 사람당 한 번 센다.
  const readers = sampleCharts(400, 64).filter(c => lifeStage(c.birth, today) === 'later').slice(0, 40);
  const phrases = new Set([laterEditions.career, laterSlots.career].flat(5).filter(line => /[.]$/.test(line)));
  const counts = new Map();
  for (const c of readers) {
    const { reports } = createFortuneReport({ productId: 'career', people: [{ ...c.input, name: '', timeMode: 'exact', noTime: false }],
      privacyConsent: true, start: '2027-03-09' }, today);
    for (const line of phrases) if (reports.book.includes(line)) counts.set(line, (counts.get(line) || 0) + 1);
  }
  const common = [...counts].filter(([, count]) => count > readers.length / 2);
  for (const [line, count] of common) console.log('  같은 직장운 해설', count + '/' + readers.length, line);
  found['만 65세부터 절반 넘게 겹치는 직장운 강화판 해설(문장 수)'] = common.length;
}

const parts = { fields, dates, books, advice, later };
if (only && !parts[only]) throw new Error('알 수 없는 검사 ' + only);
for (const [name, run] of Object.entries(parts)) if (!only || only === name) run();
let failed = false;
for (const [key, value] of Object.entries(found)) {
  const over = value > limits[key];
  failed ||= over;
  console.log(over ? '초과' : '통과', key, Number(value.toFixed(3)), '상한', limits[key]);
}
if (failed) process.exit(1);
