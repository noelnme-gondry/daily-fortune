import { groupOf, hash, josa } from '../engine/core.js';
import { laterLimits, laterScenes } from '../content/later-life.js';
import { laterSharpLimits, laterSharpScenes } from '../content/later-life-sharp.js';
import { laterLabels } from '../content/later-edition-labels.js';
import { laterDay, laterEffect, laterSpare } from '../content/later-day.js';

const sharp = /겁재|상관|편재|편관|편인/;
// 뜻이 그대로 통하는 낱말은 바꾸고, 뒤에 붙은 조사도 새 낱말에 맞춘다.
const words = { 윗사람: '믿는 사람', 선배: '먼저 겪어 본 사람', '새 동료': '새로 만난 사람', 동료: '곁의 사람', '시험 운': '배움의 운', '좋은 평가': '좋은 말', '성과를 정리': '해 온 일을 정리', '성과': '결실', '직장·사회 자리': '바깥 활동 자리' };
const particles = { 을: '을/를', 를: '을/를', 이: '이/가', 가: '이/가', 은: '은/는', 는: '은/는', 과: '과/와', 와: '과/와' };
const soften = text => Object.entries(words).reduce((line, [from, to]) =>
  line.replace(new RegExp('(?<![가-힣(]|예전 )' + from + '([을를이가은는과와](?=[\\s,.]))?', 'g'), (_, p) => p ? josa(to, particles[p]) : to), text)
  .replaceAll('믿는 사람과 먼저 겪어 본 사람', '먼저 겪어 본 사람');
export const laterSoft = soften;
// 강화판의 제목과 항목 이름. 무료 비교 화면과 책이 같은 이름을 쓴다.
export const laterLabel = (id, text) => (laterLabels[id] ?? []).reduce((line, [from, to]) => line.replaceAll(from, to), text);
// 바꿔 말할 수 없는 장면. 문장째 다른 생활의 문장으로 옮긴다.
const work = /업무|회의|시험|상사|회사|부서|실적|결재|승진|이직|면접|이력서|취업|입사|출근|퇴근|야근|보고서|보고할|보고받|보고하|거래처|고객|납품|견적|프로젝트|인수인계|인계|직책|직급|발표|수험|성적|합격|학교|과제|교재|단원|예제|초안|실무|연봉|월급|급여|팀원|팀의|팀에|소개팅|첫 만남|마감|담당자|문제를 (?:풀|틀)|틀린 문제|풀이 (?:과정|방법|순서)|직장(?!운)|근무|연습 문제|문제에 적용|문제의 조건|더 큰 역할|역할을 제안|시험지|일자리|협업|다음 작업|현장에서|안건/;
const sentences = text => text.split(/(?<=[.!?])\s+/);
const everyRow = [laterScenes, laterLimits, laterSharpScenes, laterSharpLimits, laterDay, laterSpare].flatMap(bank => Object.values(bank).flat(4));
// 이 나이에 맞춰 쓴 문장은 '발표회'나 '교재' 같은 말이 있어도 다시 바꾸지 않는다. 두 번 바꾸면 미리보기와 책이 달라진다.
const written = new Set(everyRow.flatMap(sentences));
export const workWords = text => work.test(text);
export const workWorded = text => sentences(text).some(line => work.test(line) && !written.has(line.slice(line.lastIndexOf(' — ') + 1).replace(/^— /, '')));

// 합·충이나 기운의 세기처럼 십신이 아닌 근거는 이름마다 정해진 자리를 쓴다.
const groupFor = tg => groupOf(tg) >= 0 ? groupOf(tg) : hash(tg) % 5;
const side = (tg, up) => [Number(!up), groupFor(tg), Number(sharp.test(tg))];
const effectOf = (key, { id, value }) => groupOf(id) >= 0 ? laterEffect[key][Number(value < 0)][groupOf(id)]
  : /합|귀인|도화|홍란/.test(id) && value > 0 ? laterEffect[key][0][0]
    : value > 0 ? '마음이 가벼워 하려던 일이 손에 잘 잡혀요' : '생각대로 풀리지 않아 쉽게 지칠 수 있어요';
export function laterRow(key, tg, up) {
  const [dir, group, kind] = side(tg, up);
  return laterDay[key]?.[dir][group][kind];
}

// 한 분야의 글에서 직장·시험을 전제한 문장을 골라 바꾼다. 첫 문장만 새로 쓰고, 같은 이야기가 이어지면 뺀다.
export function laterText(text, { key, tg = '비견', up, seed = '', used = new Set(), own = false }) {
  if (!text) return text;
  const lines = sentences(soften(text));
  // 직장운과 학업운의 마지막 할 일은 낱말이 무난해도 일터나 책상을 전제한다. 날짜만 남기고 이 나이의 할 일로 바꾼다.
  const row = own && laterRow(key, tg, up);
  if (row && lines.length > 1 && /(?:세요|둡니다)[.]$/.test(lines.at(-1)) && !used.has(row[1])) {
    const when = /^((?:[가-힣]요일|\d[\d~·일월]*)(?:에는|엔|에) )/.exec(lines.at(-1))?.[1] ?? '';
    const cut = lines.at(-1).lastIndexOf(' — ');
    lines[lines.length - 1] = (cut > 0 ? lines.at(-1).slice(0, cut + 3) : when) + row[1];
    used.add(row[1]);
  }
  if (!lines.some(workWorded)) return lines.join(' ');
  const period = (up ? sharp.test(tg) ? laterSharpScenes : laterScenes : sharp.test(tg) ? laterSharpLimits : laterLimits)[key];
  const group = groupFor(tg), spare = laterSpare[key]?.[Number(!up)] ?? laterDay[key]?.[Number(!up)].flat().map(row => row[1]) ?? [];
  const start = hash(seed + key) % Math.max(1, spare.length);
  const pool = [period?.[group], ...spare.map((_, i) => spare[(start + i) % spare.length]), ...(period ?? [])].filter(Boolean);
  let replaced = false;
  const kept = lines.flatMap(line => {
    if (!workWorded(line)) return [line];
    const cut = line.lastIndexOf(' — ');
    const lead = cut > 0 && !workWorded(line.slice(0, cut)) ? line.slice(0, cut + 3) : '';
    if (replaced && !lead) return [];
    const next = pool.find(row => !used.has(row) && !text.includes(row));
    if (!next) return [];
    replaced = true;
    used.add(next);
    return [lead + next];
  }).join(' ');
  // 여러 달을 잇달아 바꾸다 문장이 떨어져도 빈 글을 내보내지 않는다.
  return kept || pool[0] || soften(text);
}

// 하루 풀이. 직장운과 학업운은 장면과 할 일을 모두 이 나이의 생활로 쓴다.
export function laterStory(key, story, { score, evidence, seed }) {
  const main = evidence?.[0], tg = main?.id ?? '비견', up = main ? main.value > 0 : score >= 60;
  const next = { ...story };
  const row = laterRow(key, tg, up);
  if (row) [next.scene, next.action] = row;
  const opts = { key, tg, up, seed };
  next.reason = soften(story.reason);
  if (workWorded(next.reason)) {
    const about = evidence.slice(0, 2).filter(e => laterEffect[key] && !e.source).map(e =>
      `${e.id}${e.value > 0 ? ' 덕분에' : ' 때문에'} ${effectOf(key, e)}.`);
    next.reason = about.length ? about.join(' ') : sentences(next.reason).filter(line => !workWorded(line)).join(' ') || laterText(next.reason, opts);
  }
  for (const part of ['headline', 'scene', 'action']) next[part] = laterText(next[part], { ...opts, seed: seed + part });
  if (!next.headline) next.headline = story.headline;
  next.why = story.why && sentences(soften(story.why)).filter(line => !workWorded(line)).join(' ');
  return next;
}

// 운세책과 건강·대인 강화판. 태그는 그대로 두고 글만 바꾼다. 앞에서 읽은 분야 이름을 따라 문장을 고른다.
const fieldOf = { 직장운: 'career', 금전운: 'money', 연애운: 'love', 이동운: 'move', 건강운: 'health', 대인운: 'social', 학업운: 'study', '학업·문서운': 'study' };
const fieldName = new RegExp(Object.keys(fieldOf).sort((a, b) => b.length - a.length).join('|'), 'g');
export function laterHtml(html, tg, field) {
  const from = Math.max(0, html.indexOf('<main'));
  const used = new Set(everyRow.filter(row => html.includes(row)));
  let key = field ?? 'career', n = 0;
  return html.slice(0, from) + html.slice(from).replace(/>([^<>]+)(?=<)/g, (all, text) => {
    const named = text.match(fieldName);
    if (named && !field) key = fieldOf[named[0]];
    const soft = soften(text);
    if (!workWorded(soft) || text.trim().length < 12) return '>' + soft;
    const next = laterText(text.trim(), { key, tg, up: !/조심|낮|부담|주의|미루|줄이/.test(text), seed: 'b' + n++, used });
    return next ? '>' + next : all;
  });
}
