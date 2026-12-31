// 토정비결 쉬운 풀이: 괘의 옛 해설에서 길흉의 방향과 다루는 주제만 뽑고, 문장은 이 사이트의 말로 새로 쓴다.
// 옛 해설 문장을 그대로 옮기지 않는다. 한문 사자 구절(원구절)과 괘 번호·계산식만 원래 형태로 보여 준다.
import { lunarAdvice } from '../content/tojeong-advice.js';
import { sourceConditions } from '../content/tojeong-conditions.js';
import { READINGS } from '../content/tojeong-readings.js';

// 부정어가 붙어 오히려 좋은 뜻이 되는 표현 (근심이 사라지고, 재앙이 물러가고 …)
const RELIEF = /(근심|재앙|액운|액|우환|흉|화|막힘|막히는 일|병|고생|어렵게 된 일)[이가은는도들]?\s?(이\s)?(다\s)?(사라|물러|없|흩어|가고|그치|풀리)|(근심|걱정)[가-힣]*\s?생기[가-힣]*\s?(저절로|곧)\s?해결/g;
// 좋은 말이 부정되는 표현 (얻지 못하니, 이루어지기 힘들고, 어찌 이루어지겠는가)
const DENIED = /길하지\s*(?:못|않)|편안치 못|복락은 아니|얻는 것은 아니|(?:얻|이루|이롭|성사|성취|구하|모으)[가-힣]{0,4}(지 못|지 않|기[가도는]?\s*(?:힘|어렵)|수 없|기를 바라지)|어찌\s?[가-힣\s]{0,8}(이루어지겠|얻겠|되겠)/g;
// 이익을 부정할 때 재물이라는 주제는 남긴다. 뒤따르는 반대 조건은 따로 평가한다.
const NO_GAIN = /(?:이익|이득|소득|수익|실속)(?:[이가도은는]|과 (?:덕이|공로가)|\s*될(?: 일이|게))?\s*없(?!지\s*않|으면)/;
const noGainAll = new RegExp(NO_GAIN, 'g');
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
  health: /질병|병(?!사)|신액|건강|몸이|횡액|사고|다칠|상처|(?:^|\s)약(?:을|이|으로|도)?(?=\s|[.,]|$)/,
  family: /혼인|결혼|배필|가정|집안|부부|자손|자녀|생남|득남|식구|슬하|경사|가운/,
  move: /이사|원행|여행|출행|이동|떠나|객지|먼 길|나그네|외방|타향/,
  helper: /귀인|도움|돕|후원|길인/,
  loss: /손재|도적|실물|잃|손해|낭패|도난/,
};
export const THEME_NAME = { money: '재물', career: '일과 성취', dispute: '말과 다툼', health: '건강', family: '가정과 인연', move: '이동과 여행', helper: '도와주는 사람', loss: '손실' };

const GOOD = {
  money: ['재물운이 좋은 달입니다. 수입이 늘고 미뤄 둔 돈이 들어옵니다.', '돈이 들어오는 달입니다. 거래와 정산을 진행하기 좋습니다.', '이득이 생기는 달입니다. 들어온 돈은 바로 모아 두세요.',
    '살림에 보탬이 되는 달입니다. 들어온 돈의 쓰임을 먼저 정해 두세요.', '공들인 만큼 값을 받는 달입니다. 못 받은 돈이 있다면 날짜를 물어보세요.', '작은 이익이 이어지는 달입니다. 쉽게 쓰지 말고 한곳에 모으세요.', '기다리던 돈 소식을 듣는 달입니다. 받기로 한 금액이 맞는지 확인하세요.', '한 일의 값이 제대로 매겨지는 달입니다. 다음 값을 의논하기에도 좋습니다.', '쓰임새가 줄고 남는 돈이 생기는 달입니다. 남은 만큼 앞날에 보태세요.'],
  career: ['하던 일이 뜻대로 풀리는 달입니다.', '계획한 일을 밀고 나가면 결실을 보는 달입니다.', '노력이 인정받고 이름이 알려지는 달입니다.',
    '막혔던 일이 풀리고 다음 순서가 보이는 달입니다.', '맡은 일에서 좋은 소식을 듣는 달입니다.', '오래 준비한 일이 자리를 잡는 달입니다.'],
  family: ['집안에 기쁜 일이 생기는 달입니다.', '가족과 가까운 사람에게 좋은 소식이 있는 달입니다.', '집안이 화목하고 인연이 깊어지는 달입니다.',
    '집안에 웃을 일이 늘어나는 달입니다.', '서먹하던 사이가 풀리고 왕래가 잦아지는 달입니다.', '가족이 뜻을 모아 일을 정하기 좋은 달입니다.'],
  move: ['이동이나 여행에서 좋은 일이 생기는 달입니다.', '밖으로 나가 움직일수록 기회가 생기는 달입니다.',
    '먼 곳에서 반가운 소식이 오는 달입니다.', '자리를 옮기거나 새 길을 살피기 좋은 달입니다.', '나들이에서 좋은 사람을 만나는 달입니다.'],
  helper: ['도와주는 사람이 나타나는 달입니다.', '귀인의 도움으로 막힌 일이 풀리는 달입니다.',
    '뜻밖의 사람이 손을 내미는 달입니다.', '먼저 부탁하면 들어주는 사람이 있는 달입니다.', '아는 사람의 소개로 일이 이어지는 달입니다.', '혼자 끙끙대던 일을 함께 풀 사람을 만나는 달입니다.'],
  health: ['몸과 마음이 편안한 달입니다.',
    '쌓인 피로가 풀리고 몸이 가벼워지는 달입니다.', '잘 자고 잘 먹는 생활이 자리 잡는 달입니다.', '앓던 걱정이 가라앉는 달입니다.'],
  general: ['막힘없이 순조롭게 흘러가는 달입니다.', '걱정이 줄고 마음이 편안해지는 달입니다.',
    '뜻한 일이 하나씩 이루어지는 달입니다.', '서두르지 않아도 일이 제자리를 찾는 달입니다.', '반가운 소식이 이어지는 달입니다.'],
};
const BAD = {
  money: ['돈이 새기 쉬우니 지출을 줄이세요.', '재물 손실을 조심하세요. 투자와 돈 거래는 미루는 편이 좋습니다.',
    '들어오는 돈보다 나가는 돈이 많기 쉬우니 큰 지출은 다음 달로 미루세요.', '남의 말만 믿고 돈을 넣기 쉬우니 하루 더 생각해 보세요.', '빌려준 돈은 늦게 돌아오기 쉬우니 새로 빌려주지 마세요.'],
  career: ['일이 뜻대로 되지 않으니 무리하게 벌이지 마세요.', '새 일보다 하던 일을 지키는 것이 좋습니다.',
    '애쓴 만큼 결과가 바로 보이지 않으니 조급해하지 마세요.', '맡은 일이 자주 바뀔 수 있으니 순서를 다시 정해 두세요.', '중간에 막히는 일이 생기기 쉬우니 여유 있게 날짜를 잡으세요.'],
  dispute: ['말다툼과 구설을 조심하세요.', '시비에 휘말리지 않도록 말을 아끼세요.', '남의 일에 끼어들지 말고 말조심하세요.',
    '사소한 말이 크게 번지기 쉬우니 답을 서두르지 마세요.', '서류나 약속을 두고 다투기 쉬우니 기록을 남기세요.', '가까운 사이일수록 농담을 가려서 하세요.', '남의 이야기를 전하다 내가 오해받기 쉬우니 들은 말은 묻어 두세요.', '옳고 그름을 끝까지 가리려다 사이가 멀어지기 쉬우니 한 걸음 물러서세요.'],
  health: ['건강과 안전을 함께 살피라는 뜻입니다.', '몸이 상하기 쉬우니 무리하지 마세요.',
    '피로가 쌓이기 쉬우니 쉬는 날을 먼저 정하세요.', '넘어지거나 다치기 쉬우니 서둘러 움직이지 마세요.', '아픈 곳을 참지 말고 일찍 진료를 받으세요.', '먹고 자는 때가 흐트러지기 쉬우니 식사 시간부터 지키세요.', '마음이 지치면 몸도 따라 지치니 쉬는 날에는 일을 놓아두세요.'],
  family: ['집안일이나 가족의 사정에 마음을 쓸 수 있습니다.', '가까운 사람과 서운한 일이 생기지 않게 마음을 쓰세요.',
    '집안에서 의견이 갈리기 쉬우니 먼저 듣고 말하세요.', '가족의 건강이나 걱정거리를 한 번 살펴보세요.', '집안일이 몰리기 쉬우니 할 일을 나눠 맡으세요.'],
  move: ['먼 길 이동이나 이사는 미루는 편이 좋습니다.', '집을 떠나 움직이면 손해가 있으니 자리를 지키세요.',
    '길에서 시간이 늦어지기 쉬우니 일찍 나서세요.', '꼭 가야 할 길만 남기고 일정을 줄이세요.', '옮기는 일은 비용과 날짜를 다시 확인한 뒤 정하세요.'],
  loss: ['물건을 잃어버리거나 손해 보는 일을 조심하세요.',
    '쓰던 물건과 지갑을 둔 자리를 자주 확인하세요.', '급히 산 물건에서 손해를 보기 쉬우니 값을 견주어 보세요.', '남에게 맡긴 일에서 손해가 나기 쉬우니 중간에 한 번 확인하세요.', '잃은 것을 되찾으려다 더 잃기 쉬우니 거기서 멈추세요.'],
  helper: ['사람을 너무 믿다가 손해를 볼 수 있으니 조심하세요.',
    '도와주겠다는 말만 믿지 말고 언제까지인지 물어보세요.', '기대한 도움이 늦어질 수 있으니 다른 길도 찾아 두세요.', '친한 사람의 부탁이라도 할 수 있는 만큼만 들어주세요.'],
  general: ['욕심을 줄이고 분수를 지키면 무난히 지나갑니다.', '마음이 흔들리기 쉬운 달입니다. 큰 결정은 미루세요.',
    '일이 더디게 풀리기 쉬우니 기대를 조금 낮추고 기다리세요.', '생각이 자주 바뀌기 쉬우니 정한 것을 적어 두세요.', '작은 걱정이 이어지기 쉬우니 한 번에 하나씩 처리하세요.', '남과 견주다 조급해지기 쉬우니 내가 정한 만큼만 하세요.', '믿었던 일이 미뤄질 수 있으니 다른 방법을 하나 더 마련해 두세요.', '애써도 티가 나지 않는 달이니 벌인 일의 수를 줄이세요.'],
};
// 달마다 덧붙이는 할 일 한 문장
const ADVICE = {
  good: ['미뤄 둔 계획이 있다면 이달에 시작하세요.', '좋은 흐름일 때 중요한 약속과 결정을 잡으세요.', '도움을 준 사람에게 고마움을 전하면 운이 더 커집니다.', '들어온 이득은 일부를 꼭 남겨 두세요.',
    '함께하고 싶은 사람이 있다면 먼저 가능한 날짜를 건네 보세요.',
    '아껴 둔 아이디어가 있다면 작은 시도부터 사람들에게 보여 주세요.',
    '좋은 제안을 받았다면 내가 원하는 조건도 함께 이야기해 보세요.',
    '공들인 일이 있다면 결과를 기다리기만 하지 말고 먼저 소식을 물어보세요.',
    '이미 손에 익은 일이라면 그동안 미뤄 온 부분까지 손이 닿겠습니다.',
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

function analyzeText(text) {
  const relieved = text.replace(RELIEF, ' 편안 ').replace(noGainAll, ' 재물 불리 ').replace(DENIED, ' 불리 ');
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
// Match only evidence in clauses of the requested polarity.
const clues=[
  [/횡재|뜻밖/,/뜻밖|여유|예상|수입/], [/벗|여러 사람|도와|귀인/,/함께|도움|사람|상대/],
  [/참고|견디|기다/,/기다|여유|미뤄|기한/], [/길|외방|객지/,/떠나|일정|출발/],
  [/손재|손해|잃/,/돈|지출|거래|남는/], [/구설|시비/,/말|입장|듣/],
];
// 144괘 가운데 몇 괘에서 같은 문장을 쓰는지 센다. 일곱 중 하나를 넘긴 문장은 같은 주제의 다른 문장에 자리를 내준다.
const crowded = 20;
const linesOf = text => text.split(/(?<=[.!?])\s+/);
const loadOf = (load, text) => Math.max(...linesOf(text).map(s => load.get(s) ?? 0));
const lightest = (load, rows) => {
  const least = Math.min(...rows.map(t => loadOf(load, t)));
  return rows.filter(t => loadOf(load, t) === least);
};
function chooseTip(pool, source, allowed, whole = source, load) {
  const matches=clues.filter(([re])=>re.test(source));
  const fit=t=>matches.filter(([,re])=>re.test(t)).length;
  const eligible = pool.filter(allowed);
  const best = Math.max(...eligible.map(fit));
  let choices = eligible.filter(line=>fit(line)===best);
  if (load && eligible.length) {
    if (choices.every(line => loadOf(load, line) >= crowded)) choices = eligible;
    choices = lightest(load, choices);
  }
  // 맞는 단서가 없으면 문장의 위치가 아닌 원문에 담긴 흐름을 본다.
  if (choices.length<2) return choices[0];
  const cluesInOrder = (source || whole).match(/재물|도움|지인|사업|가정|몸|길|재수|먼|흉|일|성취|조심|막히|걱정|평안|기쁨|귀인|구설|해결|고생|이동|계획|사람|경사|시비|소원|손재|가까|어려|운수|복|이롭|도난|분쟁/g) ?? [];
  const tie = cluesInOrder.reduce((n,clue)=>(n*31+clue.charCodeAt(0))>>>0,0);
  return choices[tie%choices.length];
}
// Keep the source of help, conditions and precautions separate. A negative
// clause cannot establish a windfall; a conditional loss is not a prediction.
export function sourceSlots(text,a=analyzeText(text)) {
  const good=a.clauses.good.join(' '),low=a.clauses.low.join(' ');
  const windfall=/횡재/.test(good) && !/횡재.{0,10}(없|못|않)/.test(good);
  // 큰돈은 어렵지만 작은 몫은 얻는다는 조건도 보존한다.
  const limit=/(?:재물|금전|돈)[^.,!?]{0,32}(얻|모으|구하)기[가도는]?\s*(?:어렵|힘들)/.exec(text);
  const denied = NO_GAIN.exec(text);
  let scope = null;
  if (denied) {
    const before = text.slice(0, denied.index).split(/[.!?]/).slice(-2).join(' ');
    const after = text.slice(denied.index + denied[0].length);
    if (/집에/.test(before) && /출행|나가면|나서서|활동을 해야/.test(after)) scope = 'outside';
    else if (/작은 이익을 얻/.test(after)) scope = 'modest';
    else if (/손해도 없/.test(before)) scope = 'even';
    else if (/믿|다른 말|감언이설|말을 들어|말은/.test(before)) scope = 'hearsay';
    else if (/밖|출행|집을 나서|나가|서쪽에 가지/.test(before)) scope = 'travel';
    else if (/다투|시비|송사/.test(before)) scope = 'conflict';
    else if (/욕|탐하|새 일|다른 일|벌여/.test(before)) scope = 'expand';
    else if (/재물을 얻|재물은 얻/.test(before) || /재물을 얻|재물이 생/.test(after)) scope = 'net';
    else scope = 'effort';
  }
  return Object.freeze({
    funds:!limit?scope:limit[1]==='모으'?'saving':/작은 재물을 얻/.test(text)?'small':'short',
    helper:/여러 사람.{0,12}도와/.test(good)?'group':/귀인.{0,20}횡재/.test(good) && windfall?'benefactor':null,
    news:/먼 곳.{0,10}편지/.test(good), windfall,
    condition:/참고 견디면/.test(text)?'endure':/과욕.{0,15}(않|흉|해)/.test(text)?'restraint':null,
    loss:/도둑|도적|도난/.test(low)?'theft':/손재.{0,30}(사귀|해로운|가까이)|사귀면.{0,8}손재/.test(low)?'trust':null,
    dispute:/구설|시비/.test(low) && /말|언행|입을/.test(low), turn:a.turn,
  });
}
const windfalls = [
  ['생각하지 않던 데서 돈이 들어올 수 있다는 대목입니다.','뜻밖에 생긴 돈은 쓰기 전에 절반을 따로 두세요.'],
  ['기대하지 않았던 이익이 손에 닿는 달로 읽습니다.','좋은 소식을 들어도 입금된 것을 본 뒤에 쓸 곳을 정하세요.'],
  ['우연한 기회로 재물이 붙을 수 있다고 봅니다.','갑자기 생긴 이익일수록 세금과 나눌 몫부터 셈해 보세요.'],
  ['애쓰지 않은 데서 덤이 따라온다는 뜻이 담겨 있습니다.','한 번 생긴 행운을 다시 기대하고 돈을 더 넣지는 마세요.'],
];
const limitedGains = {
  outside: ['집에만 머물면 소득이 적지만 밖에서 기회를 찾아볼 수 있다는 뜻입니다.', '직접 나가서 알아볼 일과 집에서도 확인할 수 있는 일을 구분하세요.'],
  modest: ['밖에서 큰 이익을 찾기 어렵지만 작은 성과는 기대할 수 있습니다.', '지금 하는 일에서 조금씩 남길 수 있는 몫을 살펴보세요.'],
  even: ['이득도 손해도 크지 않은 흐름입니다.', '평소 지출을 기준으로 이번 달 쓸 돈을 정하세요.'],
  hearsay: ['남의 말만 믿고 움직이면 실속을 얻기 어렵다는 경고입니다.', '제안을 받아도 비용과 조건을 직접 확인한 뒤 답하세요.'],
  travel: ['무리하게 밖에서 일을 벌여도 실속을 얻기 어렵다는 뜻입니다.', '멀리 가기 전에 들이는 비용과 시간을 먼저 따져 보세요.'],
  conflict: ['다툼에 끼어들어도 얻는 것이 적은 때입니다.', '남의 일로 비용이나 책임을 떠안게 되지 않는지 살펴보세요.'],
  expand: ['욕심을 내서 일을 키워도 돌아올 몫이 적다는 뜻입니다.', '새로 시작할 일에 들일 시간과 돈의 한도를 정하세요.'],
  net: ['돈이 들어와도 실제로 남는 몫은 적을 수 있습니다.', '들어올 금액에서 꼭 나갈 돈을 빼고 계획을 잡으세요.'],
  effort: ['애쓴 만큼 실속을 얻기 어렵다는 뜻입니다.', '시간을 많이 들이는 일부터 무엇이 남는지 따져 보세요.'],
};
export function sourceDetail(text,a=analyzeText(text),slots=sourceSlots(text,a)) {
  const favorable=toneOf(a.score)==='good';
  if (limitedGains[slots.funds]) return [...limitedGains[slots.funds], 'money'];
  if (slots.funds==='saving') return ['돈을 모으기는 쉽지 않은 때로 풀이합니다.',
    '이번 달에 꼭 필요한 지출을 뺀 뒤 얼마를 저축할 수 있는지 살펴보세요.','money'];
  if (slots.funds==='small') return ['큰돈을 얻기는 어렵지만 작은 수입은 기대할 수 있다는 뜻입니다.',
    '예상보다 적게 들어와도 감당할 수 있게 지출을 정해 두세요.','money'];
  if (slots.funds==='short') return ['애를 써도 기대한 만큼 돈을 마련하기는 어렵다는 뜻입니다.',
    '들어올 돈을 미리 쓰지 말고 지금 가진 돈으로 가능한 일부터 정하세요.','money'];
  if (favorable) {
    if (slots.helper==='group')
      return [slots.news ?
        '먼 곳에서 온 소식이 반가운 만남으로 이어지고, 여러 사람의 도움으로 형편이 나아지는 흐름입니다.' :
        '혼자 해내기 어려운 일에 여럿이 힘을 보태는 흐름입니다.',
        '함께할 사람과 각자 도울 수 있는 부분을 먼저 나눠 보세요.','helper'];
    if (slots.windfall) {
      const origin=slots.helper==='benefactor'?'도움을 받아 ':'';
      const condition=slots.condition==='endure'?' 어려움을 견뎌야 기쁜 일이 온다는 조건도 붙습니다.':'';
      return [origin+'뜻밖의 재물을 얻을 기회가 보입니다.'+condition,
        '아직 들어오지 않은 돈은 당장 쓸 예산에서 빼 두세요.','money'];
    }
    if (/가정.{0,8}화평|집안.{0,8}태평/.test(text) && slots.condition==='restraint')
      return ['집안이 평온할 때 욕심을 더 부리지 말라는 뜻입니다.',
        '가족과 새 계획을 세우기 전에 지금 편하게 지내는 데 도움이 된 습관부터 짚어 보세요.','family'];
  } else {
    if (slots.loss==='theft')
      return ['재물을 잃을 수 있다는 경고 중에서도 물건을 도난당하지 않도록 주의하라는 대목입니다.',
        '외출할 때 귀중품을 둘 곳을 정하고 자리를 뜨기 전에 챙기세요.','loss'];
    if (slots.loss==='trust' && /사귀면/.test(text))
      return ['누구와 어울리는지에 따라 돈을 잃을 수도 있다는 경고입니다.',
        '새로 알게 된 사람이 돈을 부탁하면 그 자리에서 약속하지 마세요.','loss'];
    if (slots.loss==='trust')
      return ['사람을 사귈 때의 판단이 금전 부담으로 이어질 수 있다는 경고입니다.',
        '친분만 믿고 비용을 대신 내기보다 누가 얼마를 낼지 먼저 확인하세요.','loss'];
    if (slots.dispute)
      return ['말이 옮겨지는 과정에서 다툼이 커지기 쉬운 때입니다.',
        '전해 들은 얘기는 당사자에게 먼저 확인하세요.','dispute'];
  }
  return [];
}
function monthsOf(source,byMonth=[],load) {
  const seen=new Set(), months=[];
  let previous;
  for (let i=0;i<12;i++) {
    const row=monthLine(i+1,source.months[i+1],seen,byMonth[i],load);
    const key=JSON.stringify([row.tone,row.themes,row.slots]);
    if (previous===key && Object.values(row.slots).some(Boolean))
      row.line='지난달과 같은 주의점이나 기회가 이어집니다. '+row.line;
    months.push(row);
    previous=key;
  }
  if (load) for (const line of new Set(months.flatMap(row=>linesOf(row.line)))) load.set(line,(load.get(line)??0)+1);
  return months;
}
// 한 해 요약의 주제 문장. 열두 달에서 읽을 문장을 미리 되풀이하지 않는다.
function themesOf(reading, months, load) {
  return analyzeText(reading.chongun).themes.filter(t => t.key !== 'helper' || t.pos > 0).sort((a, b) => b.hits - a.hits).slice(0, 3).map(t => {
    const positive = t.pos >= t.neg && t.key !== 'loss' && t.key !== 'dispute';
    const bank = positive ? GOOD : BAD;
    const choices = bank[t.key] || bank.general, key = (positive ? t.good : t.low).join(' ');
    const line = chooseTip(choices, key, s => !months.some(m => m.line.includes(s)), key, load) || chooseTip(choices, key, () => true, key, load);
    if (load) for (const s of linesOf(line)) load.set(s, (load.get(s) ?? 0) + 1);
    return { name: THEME_NAME[t.key], text: line.replace(/달입니다\./, '해입니다.').replace(/달\b/g, '해') };
  });
}
let calendar;
const yearThemes = new Map();
function editions() {
  if (calendar) return calendar;
  const byMonth = Array.from({length: 12}, () => new Set());
  calendar = new Map();
  const load = new Map();
  for (const [code, source] of Object.entries(READINGS)) {
    const months = monthsOf(source,byMonth,load);
    calendar.set(code, months);
    yearThemes.set(code, themesOf(source, months, load));
  }
  return calendar;
}

export function monthExcerpts(code) {
  return editions().get(String(code)).map(({ m, label, line }) => ({
    m, label, line: line.split(/(?<=\.)\s/)[0],
  }));
}

function monthLine(m, text, usedAdvice, otherReadings = new Set(), load) {
  const a = analyzeText(text), tone = toneOf(a.score);
  const slots=sourceSlots(text,a);
  const mainThemes=slots.funds ? a.themes.filter(t=>t.key!=='money') : a.themes;
  const goodThemes = mainThemes.filter(t => t.pos > t.neg && t.key !== 'loss' && t.key !== 'dispute').sort((x, y) => (y.pos - y.neg) - (x.pos - x.neg));
  const badThemes = mainThemes.filter(t => t.neg > t.pos || t.key === 'loss' || t.key === 'dispute' && t.neg >= t.pos).sort((x, y) => (y.neg - y.pos) - (x.neg - x.pos));
  if (slots.funds) badThemes.unshift(a.themes.find(t=>t.key==='money'));
  let [detail,practice,topic]=sourceDetail(text,a,slots);
  // 횡재를 말하는 괘가 많다. 같은 뜻의 문장 가운데 덜 쓴 것을 고른다.
  if (load && detail?.startsWith('뜻밖의 재물')) {
    const least=lightest(load,[detail,...windfalls.map(x=>x[0])].filter(x=>linesOf(x).every(s=>!usedAdvice.has(s))))[0];
    const row=windfalls.find(x=>x[0]===least);
    if (row) [detail,practice]=row;
  }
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
    const found = variants.filter(([re])=>re && source.some(s=>re.test(s))).map(x=>x[1]);
    const matched = load ? found.filter(t=>loadOf(load,t)<crowded) : found;
    const broad = [...bank[id],...variants.filter(([re])=>!re).map(x=>x[1])];
    const parts = t=>t.split(/(?<=[.!?])\s+/);
    const fresh = t=>parts(t).every(s=>!usedAdvice.has(s));
    const covers=(topic==='helper' && id==='money' && detail.includes('형편')) || topic===id || (topic==='loss' && id==='money') || (topic==='money' && id==='helper' && detail.includes('도움'));
    if (covers && lines.includes(detail)) return;
    const line = (covers && detail && fresh(detail) && detail) || matched.find(fresh) || chooseTip(broad,source.join(' '),fresh,text,load) ||
      chooseTip(variants.map(x=>x[1]),source.join(' '),fresh,text,load) || chooseTip(bank.general,source.join(' '),fresh,text,load) || matched[0] || broad[0];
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
  const topicAdvice = lunarAdvice[subject?.key];
  const guidance = [...(topicAdvice?.[tone] ?? topicAdvice?.mid ?? [])];
  if (badThemes.some(t=>t.key==='health') && badThemes.some(t=>t.key==='family')) {
    guidance.unshift('가족을 돌볼 일이 있다면 무리한 이동을 줄이고 쉴 시간을 나눠 두세요.',
      '집안일을 함께 맡을 사람을 정하고 피로가 쌓일 때는 위험한 작업을 미루세요.');
  }
  if (subject?.key==='family') guidance.push('집안에서 논의할 일은 당사자와 따로 시간을 정해 이야기하세요.',
    '서로 원하는 일과 부담스러운 일을 한 가지씩 물어보세요.');
  const fits = t => !usedAdvice.has(t) && !otherReadings.has([...lines, t].join(' '));
  const key=(tone==='good'?a.clauses.good:a.clauses.low).join(' ');
  const specific = sourceConditions(text,goodThemes[0]?.key,badThemes[0]?.key).find(t=>fits(t) && (!load || loadOf(load,t)<crowded));
  const tip = (practice && lines.includes(detail) && fits(practice) && practice) || specific || chooseTip(guidance, key, t => fits(t) && (!load || loadOf(load,t)<crowded), key, load) || chooseTip(ADVICE[tone], key, fits, key, load)
    || chooseTip(ADVICE[tone], key, t => !usedAdvice.has(t), key, load);
  otherReadings.add([...lines, tip].join(' '));
  usedAdvice.add(tip);
  lines.push(tip);
  const themes = [...goodThemes.slice(0, 2), ...badThemes.slice(0, 2)].map(t => THEME_NAME[t.key]).filter((n, i, all) => all.indexOf(n) === i).slice(0, 3);
  return { m, tone, slots, phrase:phraseOf(text), label: MONTH_LABEL[tone], line: lines.join(' '), themes, score: a.score };
}

// 원구절: 해설 첫머리의 사자성어 두 마디(예: "만리장공 일월명랑이라,")
const phraseOf = text => {
  const m = /^([가-힣]{4}),?\s?([가-힣]{4})(?:이라|라|하니|이로다|로다|이요)?[,.]/.exec(text);
  return m ? `${m[1]} ${m[2]}` : null;
};
// 이전에 써 둔 한 줄 현대어 요약을 단정형으로 다듬는다.
const plainGloss = text => (text || '').replace(/(해|때|풀이)로 읽습니다\./g, '$1입니다.').replace(/는 풀이입니다\./g, '는 뜻입니다.');

export function tojeongPlain(r, reading) {
  const known = reading === READINGS[r.code];
  const months = known
    ? editions().get(String(r.code)).map(row => ({ ...row, themes: [...row.themes] }))
    : monthsOf(reading);
  const chongun = analyzeText(reading.chongun);
  const good = months.filter(m => m.tone === 'good').length, low = months.filter(m => m.tone === 'low').length;
  // 한 해의 판정은 총운의 방향을 크게, 달별 좋고 나쁨의 차이를 함께 본다.
  const yearTone = toneOf(chongun.score);
  const point = good - low + (yearTone === 'good' ? 3 : yearTone === 'low' ? -3 : 0);
  // 한 해의 판정은 사주(운세책 3부)가 기준이다. 토정비결은 괘의 밝기로만 말한다.
  const [tone, label] = point >= 4 ? ['good', '밝은 괘'] : point <= -2 ? ['low', '어두운 괘'] : ['mid', '좋고 나쁨이 섞인 괘'];
  // 총운의 밝기를 가장 크게 드러난 주제와 함께 말한다. 밝기만 적으면 많은 사람에게 같은 문장이 된다.
  const lead = chongun.themes.filter(t => yearTone === 'mid' || (yearTone === 'good') === (t.pos > t.neg)).sort((a, b) => b.hits - a.hits)[0];
  const about = lead ? `${THEME_NAME[lead.key]} 이야기가 가장 많고, ` : '';
  const outline = '한 해의 큰 운(총운)은 ' + about + { good: '밝은 편입니다.', mid: '좋고 나쁨이 섞여 있습니다.', low: '어두운 편이라 지키는 데 힘써야 합니다.' }[yearTone];
  const half = rows => {
    const good = rows.filter(m => m.tone === 'good').length;
    const low = rows.filter(m => m.tone === 'low').length;
    return { good, balance: good - low, text: `좋은 달이 ${good}달, 조심할 달이 ${low}달` };
  };
  const first = half(months.slice(0, 6)), second = half(months.slice(6));
  const change = second.balance - first.balance;
  const split = `상반기에는 ${first.text}이고 하반기에는 ${second.text}입니다. `;
  // 같은 차이라도 좋은 달과 조심할 달이 함께 늘었다면 굴곡이 큰 반기를 알려 준다.
  const flow = split + (change >= 2 ? '뒤로 갈수록 운이 좋아집니다.'
    : change <= -2 ? '앞쪽에 힘을 쓰고 뒤에는 지키는 편이 좋습니다.'
    : change === 1 ? '두 시기의 차이는 작지만 하반기가 조금 더 수월합니다.'
    : change === -1 ? '두 시기의 차이는 작지만 상반기가 조금 더 수월합니다.'
    : first.good === second.good ? '좋은 달과 조심할 달의 수가 두 시기에 각각 같습니다.'
    : first.good > second.good ? '상반기에 좋은 달과 조심할 달이 모두 더 많아 달마다 흐름이 다릅니다.'
    : '하반기에 좋은 달과 조심할 달이 모두 더 많아 달마다 흐름이 다릅니다.');
  const summary = [plainGloss(reading.interpretation), `${outline} 음력 열두 달 가운데 좋은 달이 ${good}달, 조심할 달이 ${low}달로, 종합하면 ${label}입니다. ${flow}`];
  const themes = known ? yearThemes.get(String(r.code)).map(row => ({ ...row })) : themesOf(reading, months);
  const fmt = d => `${d.y}.${d.m}.${d.d}`;
  return {
    code: r.code, year: r.targetYear, upper: r.upper, middle: r.middle, lower: r.lower, values: r.values,
    period: `${fmt(r.period.start)} ~ ${fmt(r.period.end)} (양력)`, phrase: phraseOf(reading.chongun), tone, label, summary, themes, months,
    bestMonths: months.filter(m => m.tone === 'good').map(m => m.m), lowMonths: months.filter(m => m.tone === 'low').map(m => m.m),
  };
}
