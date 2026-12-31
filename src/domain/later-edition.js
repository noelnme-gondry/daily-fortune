import { groupOf, hash } from '../engine/core.js';
import { laterEditions, laterPlaces, laterSlots } from '../content/later-editions.js';
import { ASK, GROUP, INTRO } from '../content/career.js';
import { careerTerms, interviewTopics, jobEnvironment, relocationTerms, workExamples, workPair } from '../content/career-choices.js';
import { stageLines } from '../content/life-stages.js';
import { editionGod } from './editions.js';
import { laterLabel, laterSoft, laterText, workWords } from './later-voice.js';

// 직장·시험 낱말 말고도 그 상품에서만 쓰는 말까지 살핀다.
const trade = {
  // 직장 강화판은 문장 대부분이 구직과 회사 생활을 전제한다. 점수·기간·기운을 설명하는 문장만 남긴다.
  career: /^(?!.*(?:구간|첫 추천|추천 (?:연도|순서)|추천한 달|절기|사흘씩|대운|신호가|역마가|옮기기|인정받기|확답을 보류|제외했습니다|보장하지|따로 확인하고|후보는 없어요|두드러지는 달|알아볼 시기|어디로 갈지|일정은 확인|기운이 (?:커서|들어)|기운입니다|기운이 익숙|기간은 이쪽|드러나는 달)).+/,
  money: /거래|의뢰|단가|정산|청구|검수|작업|주문|반품|선지출|계약|대금|시안|제작|발주|승인|증빙|용역|보수를|보수가|보수도|수수료|판매|재사용|공정|물량|결제 담당|협업|수정본|최종본|샘플|견본|규격|부품|후가공|이체가|건당|포장|손님|재고|운송|총보수|외주|매출|조율 시간|건을 더|수강|시간도 비용|일감까지|대가|지급|갱신일|제안할 가격|결과물|제공할 때|받을 금액|처리할 수 있는 분량|원래 금액|추가 요청|처음 다루는 분야/,
  study: /문제|풀이|답안|오답|채점|배점|제출|접수|과목|모의|해설|정답|개념|공식|규정|발표 첫|원고|증명서|목차|검산|두 정의|정의가|정의에|정의부터|유형|요약본|첫 장|결론|지문|조건을|조건이|실전|복습|암기|응시|수업료|논문|근거를|파일/,
};
// 나이에 맞춰 쓴 한 줄과 일간마다 나를 소개하는 말은 그대로 둔다.
const steady = new Set([...Object.values(stageLines.later).flat(3), ...Object.values(INTRO)].flatMap(line => line.split(/(?<=[.!?])\s+/)));
// 직장 원고에서 마침표 없이 쓰는 항목(오래 가는 곳, 물어볼 것 등). 책에 찍힌 모습 그대로 견준다.
const phrases = value => typeof value === 'string' ? (/[.?!]$/.test(value) ? [] : [value])
  : Object.entries(value ?? {}).flatMap(([key, item]) => key === 'type' || key === 'need' ? [] : phrases(item));
const items = new Set(phrases([GROUP, ASK, interviewTopics, workExamples, relocationTerms, careerTerms, jobEnvironment, workPair])
  .map(line => laterSoft(laterLabel('career', line.replace(/"/g, '&quot;')))));
const listed = line => items.has(line) || workWords(line);
// 점수의 뜻과 계산 기준을 알리는 말은 조언이 아니므로 언제나 남긴다.
const note = /\d점|\d{4}-\d{2}|\d월 \d+일(?! ·)|확률은 아니에요|보장하지|등을 반영해요|날짜 순위는|날짜가 우선|지난 날짜로 표시|점수는 매달/;
const wants = /(?:세요|둡니다|해요|두어요)[.]?$/;

// 십신은 점수를 구한 기간의 계산값을 받는다. 표지 이름이나 원고에 적힌 낱말로 추측하지 않는다.
function laterEditor(id, seed, tg, reserved = '') {
  const bank = laterEditions[id], used = new Set(), memo = new Map();
  bank?.forEach((rows, g) => rows.forEach((pair, i) => pair.forEach((line, p) => {
    if (reserved.includes(line)) used.add(`${g}${i}${p}`);
  })));
  let group = tg ? groupOf(tg) : hash(seed + id) % 5, turn = 0, open = null, list = 'ask', slot = null;
  // 제목이 붙은 칸의 글은 모두 그 상품의 상황을 전제하므로 낱말과 상관없이 바꾼다.
  const hit = line => !steady.has(line) && !note.test(line) && (slot || workWords(line) || trade[id]?.test(line));
  const place = () => {
    const rows = Array.from({ length: 5 }, (_, i) => laterPlaces[list][(group + i) % 5]).flat();
    const row = rows.find(line => !used.has(line));
    if (row) used.add(row);
    return row;
  };
  // 제목이 붙은 칸에서는 그 제목의 문장을 먼저 쓴다.
  const slotted = part => {
    const rows = slot?.[part + 1] ?? [], start = hash(`${seed}/${slot?.[0]}`) % Math.max(1, rows.length);
    const row = rows.map((_, i) => rows[(start + i) % rows.length]).find(line => !used.has(line));
    if (row) used.add(row);
    return row;
  };
  const next = part => {
    if (slot) {
      const rows = part === 2 ? [slotted(0), slotted(1)].filter(Boolean) : [slotted(part)].filter(Boolean);
      if (rows.length) return rows.join(' ');
    }
    // 장면과 할 일이 다른 칸에 나뉘어 있으면 같은 짝을 이어 쓴다.
    if (part === 1 && open && !used.has(open[0])) { used.add(open[0]); const [, line] = open; open = null; return line; }
    // 한 갈래의 근거가 이어져도 그 갈래에서는 세 쌍까지만 쓴다. 비슷한 사주끼리 같은 책을 읽지 않게 한다.
    const pick = hash(`${seed}/${id}/${turn++}`), others = [1, 2, 3, 4].map(n => (group + 1 + (pick + n) % 4) % 5);
    const rows = g => bank[g].map((_, i) => [g, (pick + i) % bank[g].length]);
    const free = ([g, i]) => part === 2 ? !used.has(`${g}${i}0`) && !used.has(`${g}${i}1`) : !used.has(`${g}${i}${part}`);
    const taken = g => new Set([...used].filter(key => /^\d+$/.test(key) && +key[0] === g).map(key => key.slice(0, -1))).size;
    const order = [group, ...others], found = order.filter(g => taken(g) < 3).flatMap(rows).find(free) ?? order.flatMap(rows).find(free);
    if (!found) return null;
    const [g, i] = found;
    for (const p of part === 2 ? [0, 1] : [part]) used.add(`${g}${i}${p}`);
    open = part === 0 ? [`${g}${i}1`, bank[g][i][1]] : null;
    return part === 2 ? bank[g][i].join(' ') : bank[g][i][part];
  };
  const rewrite = text => {
    const [, lead = '', body] = /^((?:\d+월 \d+일 · |\d{4}년에는 |.* — |.*(?:도움|부담|엇갈림) · )?)([\s\S]*)$/.exec(text);
    const lines = body.split(/(?<=[.!?])\s+/), kept = lines.filter(line => !hit(line) && (/\d/.test(line) || note.test(line)));
    const rest = lines.length - kept.length;
    const row = next(rest > 1 ? 2 : wants.test(lines.at(-1)) ? 1 : 0);
    return row ? lead + [...kept, row].join(' ') : null;
  };
  return (raw, index) => {
    if (index !== undefined) group = index;
    if (!raw) return raw;
    const text = laterSoft(laterLabel(id, raw)), body = text.trim();
    if (/^(?:M\.Y\.O\.D|예시 ·|나는 어떤 자리|이번을 놓치면|이번 달과 비교)/.test(body)) slot = null;
    else if (!/[.?!]$/.test(body) && (id === 'career' || /^(?:\d{2} |\d주차)/.test(body))) slot = (laterSlots[id] ?? []).find(([name]) => body.includes(name)) ?? slot;
    if (id === 'career') {
      if (body === '면접') return '나의 자리';
      if (body === '오래 가는 곳') list = 'good';
      else if (body === '빨리 지치는 곳') list = 'bad';
      else if (body.startsWith('용신으로 본')) list = 'ask';
      else if (!slot && body.length > 7 && !/[.?!]$|·/.test(body) && listed(body)) return place() ?? text;
    }
    // 문장으로 끝나는 글만 바꾼다. 항목 이름은 위의 이름표에서 정한다.
    if (!bank || !/[.?!]$/.test(body) || !body.split(/(?<=[.!?])\s+/).some(hit)) return text;
    if (!memo.has(body)) memo.set(body, rewrite(body));
    return memo.get(body) ?? text;
  };
}

// 인쇄본의 비교 칸과 다시 고른 두 달이 같은 데이터에서 나온다. 근거와 순위, 다음 기회 문장은 그대로 둔다.
export function laterWindows(id, chart, months, windows, decision, second) {
  const name = text => laterLabel(id, text);
  const edit = laterEditor(id, chart.key + '/windows', editionGod(chart, months[0]));
  const used = new Set();
  const adapt = (text, i) => {
    const tg = editionGod(chart, months[i]);
    if (laterEditions[id]) return edit(text, groupOf(tg));
    return laterText(name(text), { key: id, tg, up: windows[i].score >= 60, seed: chart.key + i, used });
  };
  decision.pair = decision.pair.map(name);
  if (decision.comparison) decision.comparison.advice = adapt(decision.comparison.advice, second);
  decision.split = decision.split.map(text => adapt(text, 0));
  decision.together = adapt(decision.together, 0);
  decision.equal = adapt(decision.equal, 0);
  for (const [i, row] of windows.entries()) {
    row.task = name(row.task);
    row.reading = adapt(row.reading, i);
    if (row.review) {
      row.review.label = name(row.review.label);
      row.review.reason = adapt(row.review.reason, i);
      row.review.action = adapt(row.review.action, i);
    }
  }
}

export function laterEdition(html, id, seed, tg) {
  const from = Math.max(0, html.indexOf('<body'));
  const comparison = html.match(/<div class="ed-comparison">[\s\S]*?<\/section>/)?.[0] ?? '';
  const edit = laterEditor(id, seed, tg, comparison);
  return html.slice(0, from) + html.slice(from).replace(/<div class="ed-comparison">[\s\S]*?<\/section>|(<[^>]+>)([^<>]*)/g, (all, tag, raw) => {
    if (!tag || tag.includes('data-reader')) return all;
    if (tag.includes('data-judgment')) return tag + laterLabel(id, raw);
    const group = tag.match(/data-group="([0-4])"/);
    return tag + edit(raw, group ? Number(group[1]) : undefined);
  });
}
