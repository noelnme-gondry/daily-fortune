import { factorTheme } from './reading.js';
import { hash } from '../engine/core.js';
import { studentExamples, studentScenes, studentTasks } from '../content/student-life.js';

// 무료·유료가 같은 기준을 쓴다. '직장운'과 '연애운'은 계산된 분야의 고유 이름이다.
const adult = /직장(?!운)|회[사식]|업무|부서|상사|동료|윗사람|교대 근무|근무|직무|승진|이직|취업|채용|면접|이력서|출근|퇴근|야근|직원|급여|월급|연봉|일자리|직책|직급|연차|보고서|결재|보고하|납품|주문|고객|의뢰|거래|영업|매출|인계|마감|협업|실적|프로젝트|실무|안건|회의|사업|수입|수익|큰돈|대가[를가로와에의]|일한 몫|고정비|의뢰인|대금|입금|출금|발주|매입|임대료|납기|담당자|보너스|회삿돈|영수증 처리|보상|보수[를가로]|정산|임금|벌금|세금|공과금|세액|납부|이자|대출|카드값|신용카드|지급|자산|부채|채무|할부|투자|예금|전세|월세|부동산|견적|계약|보증금|임대|집주인|입주|매물|차량|운전|연애(?!운)|데이트|소개팅|연인|배우자|부부|결혼|혼인|이성[과을에]|동거|고백|이별|청혼|재회/;
export const studentWords = text => adult.test(text);
// 합은 협력, 변화 신호는 일정과 약속, 오행·운성은 생활의 속도와 준비로 풀어 쓴다.
const groups = { peer: 0, expression: 1, wealth: 2, duty: 3, learning: 4, change: 3 };
const atGroup = id => groups[factorTheme(id)] ?? 4;
const activity = (key, group, seed, used) => {
  const rows = studentScenes[key];
  const actions = rows ? rows[group].slice(2) : studentTasks[key] ?? studentTasks.social;
  const start = hash(seed) % actions.length;
  const pool = [...actions.slice(start), ...actions.slice(0, start), ...(rows?.flatMap(row => row.slice(2)) ?? [])];
  const next = pool.find(line => !used.has(line)) ?? actions[start];
  used.add(next);
  return next;
};
const exampleByAction = new Map();
for (const [key, rows] of Object.entries(studentScenes)) rows.forEach((row, group) => {
  row.slice(2).forEach((task, i) => exampleByAction.set(task, studentExamples[key][group][i]));
});

// 숫자와 근거가 앞에 오는 기간 풀이에서는 날짜, 분야별 점수와 근거를 그대로 둔다.
function leadOf(line) {
  for (const separator of [' — ', ' · ', '을 함께 보면 ', '를 함께 보면 ']) {
    const at = line.lastIndexOf(separator);
    if (at >= 0 && !studentWords(line.slice(0, at))) return line.slice(0, at + separator.length);
  }
  return /^(?:(?:[가-힣]요일|\d+[~·\d일월]*)(?:에는|엔|에) )?(?:특히 )?(?:(?:비견|겁재|식신|상관|정재|편재|정관|편관|정인|편인) (?:때문에|덕분에) )?/.exec(line)[0];
}

export function studentText(text, { key, tg = '비견', up, seed = '', used = new Set(), own = false }) {
  if (!text) return text;
  const group = atGroup(tg);
  const scene = studentScenes[key]?.[group][Number(!up)];
  const lines = text.split(/(?<=[.!?])\s+/);
  const kept = [];
  for (const [i, line] of lines.entries()) {
    const final = own && scene && i === lines.length - 1 && /(?:세요|둡니다)[.]$/.test(line);
    if (!final && !studentWords(line)) { kept.push(line); continue; }
    const lead = leadOf(line);
    if (!lead && !final && kept.length && used.has(scene)) continue;
    const next = !final && scene && !used.has(scene) ? scene : activity(key, group, seed + key + i, used);
    used.add(next);
    kept.push(lead + next);
  }
  return kept.join(' ');
}

// 일간 본문에는 주된 근거와 반대 근거를 함께 남기고 같은 주제의 실천을 고른다.
export function studentStory(key, story, { score, evidence, seed, pair }) {
  const [main, counter] = evidence;
  const tg = main?.id ?? '비견', up = main ? main.value > 0 : score >= 60;
  const opts = { key, tg, up, seed, used: new Set() };
  const result = { ...story };
  if (!studentScenes[key]) {
    for (const part of ['headline', 'reason', 'scene', 'action', 'why']) {
      if (studentWords(result[part])) result[part] = studentText(result[part], opts);
    }
    return result;
  }
  const group = atGroup(tg);
  const headline = studentScenes[key][group][Number(!up)];
  const action = pair ?? activity(key, group, seed, new Set());
  const reason = evidence.map(e => e.id + (e.value > 0 ? '의 도움' : '의 부담'));
  const other = counter && studentScenes[key][atGroup(counter.id)][Number(counter.value < 0)];
  return {
    headline,
    reason: reason.length ? reason.join('과 ') + (counter ? '이 함께 작용해요.' : '이 작용해요.') : studentText(result.reason, opts),
    scene: exampleByAction.get(action), action,
    why: other && other !== headline ? other : '',
  };
}

export function studentPractice({ key, evidence, cycle }, neighbors, identity) {
  if (!studentScenes[key]) return;
  const [main, counter] = evidence;
  const seed = [identity, key, cycle, main?.id, counter?.id].join('/');
  return activity(key, atGroup(main?.id ?? '비견'), seed, new Set(neighbors.map(row => row.student)));
}
