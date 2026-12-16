// 토정비결 쉬운 풀이: 괘의 옛 해설에서 길흉의 방향과 다루는 주제만 뽑고, 문장은 이 사이트의 말로 새로 쓴다.
// 옛 해설 문장을 그대로 옮기지 않는다. 한문 사자 구절(원구절)과 괘 번호·계산식만 원래 형태로 보여 준다.
import { READINGS } from '../content/tojeong-readings.js';
import { hash } from '../engine/core.js';

// 부정어가 붙어 오히려 좋은 뜻이 되는 표현 (근심이 사라지고, 재앙이 물러가고 …)
const RELIEF = /(근심|재앙|액운|액|우환|흉|화|막힘|막히는 일|병|고생|어렵게 된 일)[이가은는도들]?\s?(이\s)?(다\s)?(사라|물러|없|흩어|가고|그치|풀리)|(근심|걱정)[가-힣]*\s?생기[가-힣]*\s?(저절로|곧)\s?해결/g;
// 좋은 말이 부정되는 표현 (얻지 못하니, 이루어지기 힘들고, 어찌 이루어지겠는가)
const DENIED = /(얻|이루|이롭|성사|성취|구하)[가-힣]{0,4}(지 못|지 않|기 힘|기 어렵|수 없|기를 바라지)|어찌\s?[가-힣\s]{0,8}(이루어지겠|얻겠|되겠)/g;
// '만일 이같지 않으면 …' 뒤는 대안으로 덧붙인 풀이라 절반만 반영한다.
const ALTERNATIVE = /(만일|만약)?\s?(이같지|그렇지|이와 같지)\s?않으면/;
const POS = /길(?!을)|복[이을]|큰복|만복|다복|여의|웃음|윤택|풍족|넉넉|기쁠|도움|활기|흥성|늘고|늘겠|늘어|순탄|살길|우러러|해결되|번영|성공|이롭|이로움|이익|이득|얻|성취|성사|기쁨|기쁜|기쁘|경사|형통|영화|복락|복록|수복|안락|평안|편안|태평|순조|왕성|번창|흥왕|이루|대통|화평|화목|발전|도우|돕|귀인|부귀|횡재|명랑|화기/g;
const NEG = /곤욕|도둑|흉|불리|해롭|해로움|해를|손해|손재|잃|근심|우환|질병|구설|시비|관재|송사|횡액|액운|조심|주의|삼가|피하|막히|막힘|곤란|고단|고생|낭패|실패|슬픔|슬프|소복|상복|두렵|불안|편치 않|이롭지 않|이로움이 없|되지 않|없으리|이별|도적|실물|다툼|싸움|원망|탄식|외롭|쓸쓸/g;
const count = (re, text) => (text.match(re) || []).length;

import { observations } from '../content/tojeong-observations.js';

const THEMES = {
  money: /재물|재수|재록|재성|이익|이득|횡재|가산|부귀|금전|돈|토지|전답/,
  career: /관록|출세|승진|벼슬|공명|이름|명예|사업|경영|일터|성사|성취|꾀하|계획|소망|소원|목적/,
  dispute: /구설|시비|관재|송사|다툼|싸움|언쟁|말조심|모함/,
  health: /질병|병(?!사)|신액|건강|몸이|횡액|사고|다칠|상처|약/,
  family: /혼인|결혼|배필|가정|집안|부부|자손|자녀|생남|득남|식구|슬하|경사|가운/,
  move: /이사|원행|여행|출행|이동|떠나|객지|먼 길|나그네|외방|타향/,
  helper: /귀인|도움|돕|후원|길인/,
  loss: /손재|도적|실물|잃|손해|낭패|도난/,
};
export const THEME_NAME = { money: '재물', career: '일과 성취', dispute: '말과 다툼', health: '건강', family: '가정과 인연', move: '이동과 여행', helper: '도와주는 사람', loss: '손실' };

const GOOD = {
  money: ['재물운이 좋은 달입니다. 수입이 늘고 미뤄 둔 돈이 들어옵니다.', '돈이 들어오는 달입니다. 거래와 정산을 진행하기 좋습니다.', '이득이 생기는 달입니다. 들어온 돈은 바로 모아 두세요.'],
  career: ['하던 일이 뜻대로 풀리는 달입니다.', '계획한 일을 밀고 나가면 결실을 보는 달입니다.', '노력이 인정받고 이름이 알려지는 달입니다.'],
  family: ['집안에 기쁜 일이 생기는 달입니다.', '가족과 가까운 사람에게 좋은 소식이 있는 달입니다.', '집안이 화목하고 인연이 깊어지는 달입니다.'],
  move: ['이동이나 여행에서 좋은 일이 생기는 달입니다.', '밖으로 나가 움직일수록 기회가 생기는 달입니다.'],
  helper: ['도와주는 사람이 나타나는 달입니다.', '귀인의 도움으로 막힌 일이 풀리는 달입니다.'],
  health: ['몸과 마음이 편안한 달입니다.'],
  general: ['막힘없이 순조롭게 흘러가는 달입니다.', '걱정이 줄고 마음이 편안해지는 달입니다.'],
};
const BAD = {
  money: ['돈이 새기 쉬우니 지출을 줄이세요.', '재물 손실을 조심하세요. 투자와 돈 거래는 미루는 편이 좋습니다.'],
  career: ['일이 뜻대로 되지 않으니 무리하게 벌이지 마세요.', '새 일보다 하던 일을 지키는 것이 좋습니다.'],
  dispute: ['말다툼과 구설을 조심하세요.', '시비에 휘말리지 않도록 말을 아끼세요.', '남의 일에 끼어들지 말고 말조심하세요.'],
  health: ['건강과 사고를 조심하세요.', '몸이 상하기 쉬우니 무리하지 마세요.'],
  family: ['집안이나 가족 일로 마음 쓸 일이 생깁니다.', '가까운 사람과 서운한 일이 생기지 않게 마음을 쓰세요.'],
  move: ['먼 길 이동이나 이사는 미루는 편이 좋습니다.', '집을 떠나 움직이면 손해가 있으니 자리를 지키세요.'],
  loss: ['물건을 잃어버리거나 손해 보는 일을 조심하세요.'],
  helper: ['사람을 너무 믿다가 손해를 볼 수 있으니 조심하세요.'],
  general: ['욕심을 줄이고 분수를 지키면 무난히 지나갑니다.', '마음이 흔들리기 쉬운 달입니다. 큰 결정은 미루세요.'],
};
// 달마다 덧붙이는 할 일 한 문장
const ADVICE = {
  good: ['미뤄 둔 계획이 있다면 이달에 시작하세요.', '좋은 흐름일 때 중요한 약속과 결정을 잡으세요.', '도움을 준 사람에게 고마움을 전하면 운이 더 커집니다.', '들어온 이득은 일부를 꼭 남겨 두세요.',
    '함께하고 싶은 사람이 있다면 먼저 가능한 날짜를 건네 보세요.',
    '아껴 둔 아이디어가 있다면 작은 시도부터 사람들에게 보여 주세요.',
    '좋은 제안을 받았다면 내가 원하는 조건도 함께 이야기해 보세요.',
    '공들인 일이 있다면 결과를 기다리기만 하지 말고 먼저 소식을 물어보세요.',
    '손에 익은 일에서 한 단계 더 해 보고 싶은 부분을 골라 보세요.',
    '뜻이 맞는 사람과 함께라면 혼자서 엄두가 안 났던 일도 작게 시작해 보세요.',
    '순조롭게 끝난 일은 어떤 준비가 도움이 됐는지 남겨 두세요.',
    '오래 고민해 온 선택이라면 마음이 기운 쪽을 직접 경험해 보세요.'],
  mid: ['무리하게 벌이기보다 하던 일을 차분히 이어 가세요.', '좋은 일과 조심할 일이 섞여 있으니 큰 결정은 한 번 더 따져 보세요.', '작은 약속부터 지키면 흐름이 좋아집니다.', '이달에는 계획을 정리하고 다음 달을 준비하세요.',
    '새로운 부탁을 받으면 이미 잡힌 일정부터 살펴보세요.',
    '처음부터 길게 약속하기보다 한 번 해 본 뒤 다음 일정을 잡으세요.',
    '먼저 시작한 일 중 마무리가 가까운 것부터 끝내 보세요.',
    '여러 사람이 얽힌 일은 누가 어디까지 맡을지 다시 맞춰 보세요.',
    '답을 기다리는 동안 혼자서도 준비할 수 있는 부분을 찾아보세요.',
    '한 번에 결론 내기 어렵다면 지금 정할 일과 나중에 정할 일을 나눠 보세요.',
    '달라진 사정이 있다면 약속한 상대에게 먼저 알려 주세요.',
    '시간을 많이 쓰고도 남는 게 적은 일은 순서를 바꿔 보세요.'],
  low: ['새 일은 미루고 지금 가진 것을 지키는 데 집중하세요.', '말과 돈은 한 번 더 확인하고 움직이세요.', '몸과 마음을 쉬게 하는 시간을 꼭 챙기세요.', '급하게 결정하지 말고 믿을 만한 사람과 상의하세요.',
    '돌이키기 어려운 결정이라면 답을 줄 기한부터 넉넉히 잡으세요.',
    '내가 감당할 수 있는 범위를 넘는 부탁은 사정을 말하고 거절하세요.',
    '계획이 틀어질 때를 생각해 일정에 여유를 남겨 두세요.',
    '중요한 약속은 기억에 맡기지 말고 서로 확인할 수 있게 적어 두세요.',
    '예상보다 부담이 크면 처음 계획을 고집하지 말고 규모부터 줄이세요.',
    '결정을 재촉하는 말에 마음이 급해지면 잠시 자리를 비우고 생각해 보세요.',
    '혼자 수습하기 어려운 일은 더 커지기 전에 도움을 요청하세요.',
    '소식이 늦더라도 확인되지 않은 이야기를 다른 사람에게 옮기지 마세요.'],
};
const TURN = { up: '처음에는 고생스러워도 뒤로 갈수록 좋아집니다.', down: '처음에는 좋아도 끝에 방심하지 마세요.' };

const pickOf = (list, key) => list[hash(key) % list.length];
function analyzeText(text) {
  const relieved = text.replace(RELIEF, ' 편안 ').replace(DENIED, ' 불리 ');
  const cut = relieved.search(ALTERNATIVE);
  const main = cut < 0 ? relieved : relieved.slice(0, cut), alt = cut < 0 ? '' : relieved.slice(cut);
  const score = count(POS, main) - count(NEG, main) + (count(POS, alt) - count(NEG, alt)) / 2;
  // 문장 단위로 주제별 길흉을 센다.
  const themes = {};
  const clauses={good:[],low:[]};
  for (const sentence of relieved.split(/(?<=[.!?。])\s*|,\s*/)) {
    const s = count(POS, sentence) - count(NEG, sentence);
    if (s) clauses[s>0?'good':'low'].push(sentence);
    for (const [key, re] of Object.entries(THEMES)) if (re.test(sentence)) {
      themes[key] ??= { key, pos: 0, neg: 0, hits: 0, good:[], low:[] };
      themes[key].hits++;
      if (s) themes[key][s>0?'good':'low'].push(sentence);
      if (s > 0) themes[key].pos += s; else if (s < 0) themes[key].neg -= s;
    }
  }
  const turn = /(처음|먼저|초).{0,12}(고단|고생|잃|불리|어렵).{0,30}(뒤|나중|후).{0,8}(좋|얻|길|이롭)/.test(relieved) ? 'up'
    : /(처음|먼저|초).{0,12}(좋|얻|길|이롭).{0,30}(뒤|나중|후).{0,8}(잃|불리|어렵|흉)/.test(relieved) ? 'down' : null;
  return { score, themes: Object.values(themes), turn, clauses };
}
const toneOf = score => score >= 2 ? 'good' : score <= -1 ? 'low' : 'mid';
const MONTH_LABEL = { good: '좋은 달', mid: '무난한 달', low: '조심할 달' };

// Match each hint to the source topic first. Resolve collisions within a
// book and across different readings for the same lunar month together.
const themedAdvice = {
  career: ['진행 중인 일에서 상대의 답이 있어야 할 부분부터 확인해 보세요.', '이미 한 일과 남은 일을 나눠 적으면 다음 순서가 보입니다.'],
  money: ['받을 돈과 먼저 나갈 돈의 날짜를 나란히 적어 보세요.', '새 지출이 생긴다면 정기적으로 나가는 비용까지 함께 살펴보세요.'],
  loss: ['큰돈이 오가는 약속이라면 서로 정한 조건을 글로 남겨 두세요.', '예정에 없던 비용이 생겨도 지킬 수 있는 계획인지 따져 보세요.'],
  move: ['처음 가는 곳이라면 도착한 뒤의 동선까지 알아 두세요.', '출발 시간을 정할 때 돌아오는 길에 쉴 여유도 남겨 두세요.'],
  family: ['집안일이 한 사람에게 몰려 있다면 한 가지씩 나눠 맡아 보세요.', '가까운 사람과 방해받지 않고 얘기할 시간을 따로 잡아 보세요.'],
  health: ['활동이 많은 날의 다음 일정에는 쉴 틈을 남겨 두세요.', '식사나 휴식이 자주 밀리는 시간대부터 일정을 줄여 보세요.'],
  helper: ['조언이 필요하면 지금 막힌 부분만 추려서 물어보세요.', '도움을 받았다면 그 뒤에 달라진 점을 상대에게 알려 주세요.'],
  dispute: ['전해 들은 말은 당사자에게 확인할 때까지 옮기지 마세요.', '입장이 갈리면 서로 동의한 부분부터 짚어 보세요.'],
};
function chooseTip(pool, seed, allowed) {
  const start = hash(seed) % pool.length;
  for (let i = 0; i < pool.length; i++) {
    const text = pool[(start + i) % pool.length];
    if (allowed(text)) return text;
  }
}
let calendar;
function editions() {
  if (calendar) return calendar;
  const byMonth = Array.from({length: 12}, () => new Set());
  calendar = new Map();
  for (const [code, source] of Object.entries(READINGS)) {
    const seen = new Set();
    calendar.set(code, Array.from({length: 12}, (_, i) =>
      monthLine(i + 1, source.months[i + 1], seen, byMonth[i])));
  }
  return calendar;
}

function monthLine(m, text, usedAdvice, otherReadings = new Set()) {
  const a = analyzeText(text), tone = toneOf(a.score);
  const goodThemes = a.themes.filter(t => t.pos > t.neg && t.key !== 'loss' && t.key !== 'dispute').sort((x, y) => (y.pos - y.neg) - (x.pos - x.neg));
  const badThemes = a.themes.filter(t => t.neg > t.pos || t.key === 'loss' || t.key === 'dispute' && t.neg >= t.pos).sort((x, y) => (y.neg - y.pos) - (x.neg - x.pos));
  const key = text.trim().replace(/\s+/g,' ');
  // Keep the dominant topic of each sign. Match a finer clue only in
  // the sentence that supplied the evidence for that topic.
  const lines = [];
  const observe = (kind, theme) => {
    const bank = kind==='good' ? GOOD : BAD;
    const id = bank[theme?.key] ? theme.key : 'general';
    // Never match a warning against the positive half of an unrelated
    // sentence (or vice versa), including the general fallback.
    const source = theme ? theme[kind] : a.clauses[kind];
    const variants = observations[kind][id] || [];
    const matched = variants.filter(([re])=>re && source.some(s=>re.test(s))).map(x=>x[1]);
    const broad = [...bank[id],...variants.filter(([re])=>!re).map(x=>x[1])];
    const parts = t=>t.split(/(?<=[.!?])\s+/);
    const fresh = t=>parts(t).every(s=>!usedAdvice.has(s));
    const line = matched.find(fresh) || matched[0] || chooseTip(broad,key+kind+id,fresh) || pickOf(broad,key);
    parts(line).forEach(s=>usedAdvice.add(s));
    lines.push(line);
  };
  if (tone==='good') {
    observe('good',goodThemes[0]);
    if (badThemes[0]) observe('low',badThemes[0]);
    else if (goodThemes[1]) observe('good',goodThemes[1]);
  } else if (tone==='low') {
    observe('low',badThemes[0]);
    if (badThemes[1]) observe('low',badThemes[1]);
    else if (goodThemes[0]) observe('good',goodThemes[0]);
  } else {
    if (goodThemes[0]) observe('good',goodThemes[0]);
    observe('low',badThemes[0]);
  }
  if (a.turn) lines.push(TURN[a.turn]);
  const subject = tone === 'good' ? goodThemes[0] : badThemes[0] ?? goodThemes[0];
  const guidance = themedAdvice[subject?.key] ?? [];
  const fits = t => !usedAdvice.has(t) && !otherReadings.has([...lines, t].join(' '));
  const tip = chooseTip(guidance, key, fits) || chooseTip(ADVICE[tone], key + 'a', fits)
    || chooseTip(ADVICE[tone], key, t => !usedAdvice.has(t));
  otherReadings.add([...lines, tip].join(' '));
  usedAdvice.add(tip);
  lines.push(tip);
  const themes = [...goodThemes.slice(0, 2), ...badThemes.slice(0, 2)].map(t => THEME_NAME[t.key]).filter((n, i, all) => all.indexOf(n) === i).slice(0, 3);
  return { m, tone, label: MONTH_LABEL[tone], line: lines.join(' '), themes, score: a.score };
}

// 원구절: 해설 첫머리의 사자성어 두 마디(예: "만리장공 일월명랑이라,")
const phraseOf = text => {
  const m = /^([가-힣]{4}),?\s?([가-힣]{4})(?:이라|라|하니|이로다|로다|이요)?[,.]/.exec(text);
  return m ? `${m[1]} ${m[2]}` : null;
};
// 이전에 써 둔 한 줄 현대어 요약을 단정형으로 다듬는다.
const plainGloss = text => (text || '').replace(/(해|때|풀이)로 읽습니다\./g, '$1입니다.').replace(/는 풀이입니다\./g, '는 뜻입니다.');

export function tojeongPlain(r, reading) {
  const usedAdvice = new Set();
  const months = reading === READINGS[r.code]
    ? editions().get(String(r.code)).map(row => ({ ...row, themes: [...row.themes] }))
    : Array.from({ length: 12 }, (_, i) => monthLine(i + 1, reading.months[i + 1], usedAdvice));
  const chongun = analyzeText(reading.chongun);
  const good = months.filter(m => m.tone === 'good').length, low = months.filter(m => m.tone === 'low').length;
  // 한 해의 판정은 총운의 방향을 크게, 달별 좋고 나쁨의 차이를 함께 본다.
  const yearTone = toneOf(chongun.score);
  const point = good - low + (yearTone === 'good' ? 3 : yearTone === 'low' ? -3 : 0);
  // 한 해의 판정은 사주(운세책 3부)가 기준이다. 토정비결은 괘의 밝기로만 말한다.
  const [tone, label] = point >= 4 ? ['good', '밝은 괘'] : point <= -2 ? ['low', '어두운 괘'] : ['mid', '좋고 나쁨이 섞인 괘'];
  const outline = { good: '한 해의 큰 운(총운)은 밝은 편입니다.', mid: '한 해의 큰 운(총운)은 좋고 나쁨이 섞여 있습니다.', low: '한 해의 큰 운(총운)은 어두운 편이라 지키는 데 힘써야 합니다.' }[yearTone];
  const half = (from, to) => months.slice(from, to).reduce((s, m) => s + (m.tone === 'good' ? 1 : m.tone === 'low' ? -1 : 0), 0);
  const first = half(0, 6), second = half(6, 12);
  const flow = second - first >= 2 ? '상반기보다 하반기로 갈수록 운이 좋아집니다.' : first - second >= 2 ? '상반기에 운이 좋고, 하반기에는 지키는 데 집중하는 편이 좋습니다.' : '한 해 동안 운의 흐름이 크게 기울지 않고 고르게 이어집니다.';
  const summary = [plainGloss(reading.interpretation), `${outline} 음력 열두 달 가운데 좋은 달이 ${good}달, 조심할 달이 ${low}달로, 종합하면 ${label}입니다. ${flow}`];
  const topThemes = chongun.themes.filter(t => t.key !== 'helper' || t.pos > 0).sort((a, b) => b.hits - a.hits).slice(0, 3);
  const themes = topThemes.map(t => ({ name: THEME_NAME[t.key], text: (t.pos >= t.neg && t.key !== 'loss' && t.key !== 'dispute' ? pickOf(GOOD[t.key] || GOOD.general, r.code + t.key) : pickOf(BAD[t.key] || BAD.general, r.code + t.key)).replace(/달입니다\./, '해입니다.').replace(/달\b/g, '해') }));
  const fmt = d => `${d.y}.${d.m}.${d.d}`;
  return {
    code: r.code, year: r.targetYear, upper: r.upper, middle: r.middle, lower: r.lower, values: r.values,
    period: `${fmt(r.period.start)} ~ ${fmt(r.period.end)} (양력)`, phrase: phraseOf(reading.chongun), tone, label, summary, themes, months,
    bestMonths: months.filter(m => m.tone === 'good').map(m => m.m), lowMonths: months.filter(m => m.tone === 'low').map(m => m.m),
  };
}
