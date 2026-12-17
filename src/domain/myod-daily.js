import { decisionsFor, describeDecision, offsetEffect } from '../content/driver-decisions.js';
import { topicFit } from './reading-context.js';
import { driverImpact } from '../content/driver-impact.js';
import { dailyStories, sharedCostWithIncome } from '../content/myod-daily.js';
import { pairedReason, reasonText } from '../content/plain-reading.js';
import { dayReadingFactors, bandOf, DAY_WEIGHTS } from '../engine/fortune.js';
import { hash, fromUTC, DAY_MS } from '../engine/core.js';
import { readingCycle } from './reading.js';
import T from '../content/text.js';

const bands = ['low', 'mid', 'good', 'high'];
const pool = Object.fromEntries(
  Object.entries(dailyStories).map(([key, entries]) => [
    key,
    entries.map(([span, affinity, id, headline, scene, action]) => ({
      allowed: bands.slice(+span[0], +span[1] + 1),
      affinity,
      id,
      scene,
      action,
      headline,
    })),
  ]),
);
const endings = Object.entries({
  닿습니다: '닿아', 띕니다: '띄어', 잡힙니다: '잡혀', 맡깁니다: '맡겨', 건넵니다: '건네',
  쉽습니다: '쉬워',
  모읍니다:'모아', 만납니다:'만나', 안정적입니다:'안정적이야', 높입니다:'높여', 좁힙니다:'좁혀', 이어집니다:'이어져', 수월합니다:'수월해', 받습니다:'받아',
  찾습니다: '찾아', 남습니다: '남아',
  됩니다: '돼',
  생깁니다: '생겨',
  나타납니다: '나타나',
  따릅니다: '따라',
  차오릅니다: '차올라',
  떠오릅니다: '떠올라',
  어렵습니다: '어려워',
  집니다: '져',
  립니다: '려',
  모입니다: '모여',
  인정받습니다: '인정받아',
  들어옵니다: '들어와',
  줍니다: '줘',
  얻습니다: '얻어',
  옵니다: '와',
  이끕니다: '이끌어',
  끕니다: '끌어',
  늦습니다: '늦어',
  있습니다: '있어',
  가볍습니다: '가벼워',
  합니다: '해',
  보입니다: '보여',
  쌓입니다: '쌓여',
  갑니다: '가',
  납니다: '나',
  듭니다: '들어',
  빠릅니다: '빨라',
  버팁니다: '버텨',
  버겁습니다: '버거워',
  순조롭습니다: '순조로워',
  즐겁습니다: '즐거워',
  지칩니다: '지쳐',
  좋습니다: '좋아',
  보탭니다: '보태',
  삽니다: '사',
  많습니다: '많아',
  늡니다: '늘어',
  돕니다: '돌아',
  봅니다: '봐',
  않습니다: '않아',
  바꿉니다: '바꿔',
  움직입니다: '움직여',
  붙입니다: '붙여',
  만듭니다: '만들어',
  냅니다: '내',
}).sort((a, b) => b[0].length - a[0].length);

const moneyReadings = {
  '과감한 결단이 이득으로 돌아옵니다.': '과감한 결정이 이득으로 이어질 수 있어.',
  '재능과 기술이 수입으로 이어집니다.': '재능과 기술이 수입으로 이어질 수 있어.',
  '새로운 방식이 돈이 됩니다.': '새로운 방식에서 수입을 얻을 기회가 보여.',
  '큰돈이 움직이는 기회가 생깁니다.': '큰돈이 오가는 제안을 주고받을 수 있어.',
  '꾸준한 수입이 안정적으로 들어옵니다.': '평소 받던 수입은 비교적 안정적일 수 있어.',
  '안정된 수입과 정당한 대가가 들어옵니다.': '꾸준한 수입과 일한 만큼의 대가를 기대해 볼 만해.',
  '특별한 재주가 돈이 됩니다.': '네 재주가 수입으로 이어질 수 있어.',
  '문서와 계약에서 이득이 생깁니다.': '문서나 계약에서 유리한 조건을 찾을 수 있어.',
};
export function myodVoice(s) {
  for (const [end, phrase] of Object.entries(moneyReadings)) {
    if (s.endsWith(end)) return s.slice(0, -end.length) + phrase;
  }
  const pair = endings.find(([suffix]) => s.endsWith(suffix + '.'));
  // 신규 원고의 어미가 아직 등록되지 않아도 근거 자체는 보존한다.
  return pair ? s.slice(0, -pair[0].length - 1) + pair[1] + '.' : s;
}
const items = ['카드지갑', '펜', '키링', '손거울', '미니 수첩'];
// Curated near-duplicates. Never use a shared factor name as proof of identical advice.
const related = {
  money: [
    '입금 미수 환급 비상',
    '납부 기한 변경',
    '조건 견적',
    '모임 추가 한도',
    '선결제 대신',
    '불안 충동 심리',
    '기술 수입 일감',
    '저축 분배 목표',
  ],
  career: ['합의 범위', '의견 수정', '분담 동료', '협업 질문', '성과 보고'],
  health: ['개운 회복 활력 회복감', '리듬 리듬회복', '무리 부담', '활동 활동량', '속도 동행'],
  love: ['속도 거리', '시간 약속', '즐거움 추억', '진심 약속정하기', '호감 다정'],
  move: ['동행 초대', '경로 새길', '여행 외출', '지연 변경', '초행 혼선'],
  social: ['약속 신뢰', '인연 첫인상', '경쟁 인정', '갈등 중재'],
  study: ['실수 숫자', '접수 서류', '집중 산만 중단', '진도 비교', '협력 조언'],
};
const similarActions = {
  money: ['비상 납부', '한도 모임', '조건 견적', '환급 일정', '미수 변경', '기술 수입 일감'],
  career: ['역할 범위', '협업 검토'],
  health: ['회복 개운', '활동 활동량', '피곤 무리', '준비 습관'],
  love: ['추억 즐거움', '관심 안부'],
  move: ['산책 새길', '추천 길'],
  social: ['연락 재회', '도움 경쟁'],
  study: ['연습 기억', '문서 글쓰기'],
};
for (const [key, entries] of Object.entries(pool)) {
  for (const [field, labels] of [
    ['topic', related[key]],
    ['advice', similarActions[key]],
  ]) {
    for (const label of labels)
      for (const id of label.split(' ')) {
        const entry = entries.find((x) => x.id === id);
        if (!entry || entry[field]) throw Error('invalid grouping ' + key + id);
        entry[field] = label;
      }
    for (const entry of entries) entry[field] ??= entry.id;
  }
}
// These situations need both signals. A score alone cannot supply them.
const pairedLove = {
  작은배려:[/^식신$/,'일지합',1], 공통관심사:[/합$/], 뒤바뀐사정:[/^정재$/,'일지충'],
  비교내려놓기:[/합$/,'겁재'], 의도확인:[/^정재$/,'일지원진'],
  취향교환:[/^편재$/,'비견'], 농담수습:[/^식신$/,'일지형'], 선긋기:[/^도화$/],
};
export function chooseDailyStory(a, recent, _identity, upcoming = []) {
  if (!Number.isFinite(a.score) || bandOf(a.score) !== a.band) throw Error('invalid score or band');
  const primary = a.evidence.find((e) => e.slot === 'main');
  const sharedCost = a.key === 'money' && primary?.id === '비견' && primary.value < 0 &&
    a.evidence.some((e) => e.id === '정재' && e.value > 0);
  const paired = x=>a.key==='love' && pairedLove[x.id];
  const compatible = pool[a.key].filter(x=>{
    if (!x.allowed.includes(a.band)) return false;
    const pair=paired(x);
    if (!pair) return true;
    return primary?.value>0 && pair[0].test(primary.id) &&
      (!pair[1] || a.evidence.some(e=>Math.sign(e.value)===(pair[2]??-1) && e.id===pair[1]));
  });
  const basis = JSON.stringify([a.key,a.score,a.evidence.map(e=>[e.id,Math.sign(e.value),e.slot])]);
  const matched = compatible.filter((x) => primary?.id.includes(x.affinity));
  const repeated = x => upcoming.some(s => s.topic === x.topic || s.advice === x.advice) ||
    recent.some(p => a.cycle - p.cycle <= 14 && (p.story.topic === x.topic || p.story.advice === x.advice));
  // Keep the score gate strict. An affinity subset can run out of new
  // situations well before the whole band does, especially for money.
  const eligible = a.key === 'money' && matched.length >= 3 && matched.some(x => !repeated(x))
    ? matched : compatible;
  const rank = (x) => {
    const last = recent.findLast(
      (p) => p.story.id === x.id || p.story.scene === x.scene || p.story.action === x.action,
    );
    const age = last ? a.cycle - last.cycle : Infinity;
    const reserved = upcoming.some((s) => s.id === x.id || s.scene === x.scene || s.action === x.action);
    const penalty = (age <= 14 ? 100 - age : age <= 28 ? (29 - age) * 0.24 : 0) + (reserved ? 100 : 0);
    const affinity = primary?.id.includes(x.affinity)
      ? 3
      : a.evidence.some((e) => e.id.includes(x.affinity))
        ? 1
        : 0;
    const dual =
      a.key === 'money' &&
      ((primary?.id === '겁재' && x.id === '입금') ||
        (sharedCost && x.id === '모임') ||
        (primary?.id==='상관' && primary.value>0 && a.support?.[0]==='월지합' && a.support[1]>0 && x.id==='실험'))
        ? 16
        : 0;
    const ease = x.allowed.length;
    // A previously seen topic may return only as a last resort. Keep the whole pair.
    const preferredBand =
      (a.score >= 60 && !x.allowed.includes('low')) || (a.score < 60 && !x.allowed.includes('high'));
    const similar = repeated(x);
    return (
      (similar ? 0 : paired(x) ? 12 : dual) +
      affinity * 2 +
      (preferredBand ? 1 : 0) -
      ease * 0.32 -
      penalty -
      (similar ? 12 : 0) +
      topicFit(x.scene+' '+x.action,primary?.id)*0.5 +
      topicFit(x.action,a.evidence[1]?.id)*0.5 +
      hash(x.id+'|'+basis) / 4294967296
    );
  };
  if (!compatible.length) throw Error('no compatible scene');
  const fresh = eligible.filter(x=>!repeated(x));
  const chosen = (fresh.length ? fresh : eligible).map((x) => [rank(x), x]).sort((a, b) => b[0] - a[0])[0][1];
  return sharedCost && ['초대','모임'].includes(chosen.id) && !recent.some(p=>a.cycle-p.cycle<=14 && p.story.scene===sharedCostWithIncome.scene) ? { ...chosen, ...sharedCostWithIncome } : chosen;
}

// 조회 순서나 기기 저장 상태와 관계없이 같은 일진에 같은 결과를 낸다.
// 60일 구간의 첫 14일은 독립적으로 정한다. 직전 구간 끝에서 이 결과를
// 미리 확인해 경계 양쪽에 같은 이야기가 배정되지 않도록 한다.
const calendars = new WeakMap();
const blockSize = 60;
const historyDays = 28;
function selectedDay(chart, cycle) {
  const start = Math.floor(cycle / blockSize) * blockSize;
  if (!calendars.has(chart)) calendars.set(chart, new Map());
  const blocks = calendars.get(chart);
  if (!blocks.has(start)) {
    if (blocks.size >= 2) blocks.delete(blocks.keys().next().value);
    blocks.set(start, { next: start, days: [], history: {} });
  }
  const block = blocks.get(start);
  while (block.next <= cycle) {
    const n = block.next;
    const upcoming = [];
    const end = start + blockSize;
    for (let offset = end; offset <= n + 14; offset++) {
      upcoming.push(selectedDay(chart, offset));
    }
    const factors = dayReadingFactors(chart, fromUTC(n * DAY_MS));
    const entries = factors.map(({ key, score, main, counter, support, stage, elW, background }, i) => {
      const evidence = [];
      if (main) evidence.push({ id: main[0], value: main[1], slot: 'main' });
      if (counter) evidence.push({ id: counter[0], value: counter[1], slot: 'counter' });
      const input = { key, score, band: bandOf(score), evidence, support, cycle: n };
      const recent = (block.history[key] ??= []);
      const story = chooseDailyStory(
        input,
        recent,
        chart.key,
        upcoming.map((entry) => entry[i].story),
      );
      const neighbors = [...recent.slice(-14), ...upcoming.map(row => row[i])];
      const reading = explainDay(input, stage, elW, background, support, neighbors, story);
      recent.push({ cycle: n, story, ...reading });
      if (recent.length > historyDays) recent.shift();
      return { ...input, story, ...reading };
    });
    block.days.push(entries);
    block.next++;
  }
  return block.days[cycle - start];
}
// 한 번에 바꿔서 오늘 → 내일 → 모레로 두 번 밀리거나 원본이 바뀌지 않게 한다.
const relativeDates = {
  tomorrow: { 오늘: '내일', 내일: '모레', 어제: '오늘' },
  dated: { 오늘: '그날', 내일: '다음 날', 어제: '전날' },
};
// Translate the stage of this day into a pace, without treating traditional
// stage names as a diagnosis. Only nonzero stage weights can be selected.
const stagePace = {
  장생: '기운이 다시 차오르는 시기라 시작할 때보다 조금 움직인 뒤에 몸이 가벼워질 수 있어.',
  관대: '기운이 뻗는 때라 평소 하던 일에 새 일 하나를 더해도 여력이 있겠어.',
  건록: '기운이 꾸준히 받쳐 줘서 하던 일을 오래 이어 가기 좋겠어.',
  제왕: '한 번에 힘을 쓸 수 있는 때야. 기운이 넘쳐도 쉴 몫까지 다 쓰진 마.',
  병: '쓰는 힘에 비해 기운이 더디게 차는 때라 중간에 쉬어야 끝까지 힘이 남겠어.',
  사: '기운이 잦아드는 시기라 일단 멈췄다가 다시 속도를 내는 게 버거울 수 있어.',
  묘: '기운을 모아 두는 때라 여러 일을 오가면 평소보다 빨리 지칠 수 있어.',
  절: '기운이 바닥나기 쉬운 때라 일정을 꽉 채우면 쉴 틈을 찾기 어려워.',
  양: '조금씩 힘이 붙는 때라 가벼운 활동부터 시작하면 리듬을 찾기 쉽겠어.',
};
// Contrast a repeated driver with another real contribution. Never rotate
// the wording of an unchanged fact, or substitute a minor factor for a main one.
const periods = { previousDay: '전날', month: '이달', year: '올해' };
// These circumstances are gated by the actual story, field, sign and star.
// A star by itself does not justify choosing one of these interpretations.
const applications = {
  역마: {
    move: [
      ['동행 초대 만남 추천 경험', '역마(이동)가 들어와 직접 찾아간 자리에서 반가운 인연을 만날 수 있습니다'],
      ['길 경로 연결 새길 초행 동선 산책', '역마(이동)가 들어와 평소와 다른 길에서 더 편한 이동 방법을 찾을 수 있습니다'],
      ['여행 둘러보기 자리 발견 머무름 야외 외출', '역마(이동)가 들어와 밖에서 시간을 보내다 다시 찾고 싶은 곳이 생깁니다'],
    ],
  },
  귀인: {
    career: [
      ['동료 분담 협업 범위 역할 인계', '귀인의 도움으로 혼자 맡던 일을 나눌 사람이 나타납니다'],
      ['발표 의견 검토 질문 보고 수정 제안', '귀인이 짚어 준 한마디가 일의 빈틈을 메워 줍니다'],
      ['소개 배움 기회 전수 도전', '귀인을 통해 혼자서는 알기 어려웠던 기회가 보입니다'],
    ],
    study: [['질문 조언 협력 설명', '귀인의 설명 덕분에 혼자 읽을 때 놓쳤던 부분이 보입니다']],
    social: [['도움 추천 연결 협력 연락', '귀인을 통해 필요한 사람과 연락이 닿을 수 있습니다']],
  },
  도화: {
    love: [
      ['안부 관심 경청 표현 호감 대화', '도화(매력)가 들어와 무심코 건넨 말에도 상대가 관심을 보입니다'],
      ['만남 약속 시간 설렘 일상', '도화(매력)가 들어와 함께 보낸 시간이 상대의 기억에 오래 남습니다'],
    ],
    social: [['환대 모임 첫인상 인연 초대', '도화(매력)가 들어와 낯선 자리에서도 먼저 말을 걸어오는 사람이 생깁니다']],
  },
  화개: {
    study: [
      ['집중 몰입 탐구 분석 자료 출처', '화개(집중)가 들어와 자료를 깊이 읽으며 서로 다른 설명의 연결점을 찾습니다'],
      ['글쓰기 문서 정리 설명 구조', '화개(집중)가 들어와 흩어진 생각을 한 흐름으로 정리하기 좋습니다'],
    ],
  },
};
function explainDay({ key, evidence, cycle }, stage, elW, background, support, neighbors, story) {
  const application = e => !e.source && e.value>0 && applications[e.id]?.[key]
    ?.find(([ids])=>ids.split(' ').includes(story.id))?.[1];
  const clause = ({ id, value, elements = elW, source }) => {
    if (!source && key === 'health' && id === '운성' && stagePace[stage])
      return stagePace[stage].replace('때야. 기운이', '때라 기운이');
    const text = reasonText(id, value, key, false, elements);
    return text ? myodVoice(text) : id + (value > 0 ? ' 기운이 힘을 보태고 있어.' : ' 기운이 부담이 될 수 있어.');
  };
  const main = evidence[0];
  const counter = evidence[1];
  const candidates = [];
  const effect = e => clause(e).split(/의 기운이 들어와 |\) /).at(-1);
  if (main && support && !counter && effect(main)!==effect({id:support[0],value:support[1]})) candidates.push({ id:support[0], value:support[1], slot:'support' });
  for (const other of background) {
    if (evidence.some(e=>e.id===other.id) || !reasonText(other.id,other.value,key,false,other.elements)) continue;
    if (evidence.some(e=>effect(e)===effect(other))) continue;
    candidates.push({ ...other, slot:'support' });
  }
  const seen = new Set(neighbors.map(r=>r.link));
  const fact = e => [e.source || 'day', e.id, Math.sign(e.value)].join('/');
  const link = others => [...evidence,...others].map(fact).join('|');
  // Preserve the leading pair on first exposure. On recurrence, look for
  // the strongest unused offset/reinforcement from the score decomposition.
  const first = link([]);
  const repeated = neighbors.some(r => r.link.split('|')[0] === first.split('|')[0]);
  const extra = (!main || (repeated && (!counter || seen.has(first))))
    ? candidates.find(e=>!seen.has(link([e]))) : null;
  if (extra) evidence.push(extra);
  const impacts = [];
  const clauses = evidence.map((e,i) => {
    const role = e.slot!=='main';
    const applied = application(e);
    const impact = driverImpact(key,e.id,e.value,role);
    const decisions = decisionsFor(key,e.id,e.value);
    const relatedScenes = related[key].filter(tags=>tags.split(' ').includes(story.id)).flatMap(tags=>tags.split(' '));
    const matches = decisions.filter(([ids])=>ids.split(' ').includes(story.id));
    const context = decisions.filter(([ids])=>ids==='*' || ids.split(' ').some(id=>relatedScenes.includes(id)));
    const describe = ([,effect])=>describeDecision(e.id,e.value,effect);
    // Prefer perspectives tied to this actual scenario. Use the least
    // recently exposed one even after all suitable cases have appeared.
    const distance = line => {
      let gap=Infinity;
      for (const [j,r] of neighbors.entries()) {
        if (!r.impacts?.includes(line)) continue;
        gap=Math.min(gap,r.cycle===undefined ? neighbors.length-j : Math.abs(cycle-r.cycle));
      }
      return gap;
    };
    const original=reasonText(e.id,e.value,key,false,e.elements??elW);
    // Prefer the exposure the reader has not already had, while keeping
    // the actual role and the specific situation as hard constraints.
    const balanced = offsetEffect(key,e.id,e.value,i===0 ? counter?.value : main?.value);
    // Only compare strengths in the same daily decomposition.
    const combined = i===1 && !e.source && pairedReason(key,[main.id,main.value],[e.id,e.value],elW);
    const eligible = [...matches.map(describe), combined, applied && applied+'.', balanced, original, impact, ...context.map(describe)].filter(Boolean);
    const specific = eligible.reduce((best,t)=>!best || distance(t)>distance(best) ? t : best,null);
    impacts.push(specific);
    let line = specific && e.id!=='운성' ? myodVoice(specific) : clause(e);
    const other = evidence[i+1];
    if (!other || i===1) return line;
    if (e.id==='운성' && key==='health' && stage==='제왕') return '한 번에 큰 힘을 쓰고 나면 쉴 여유까지 잃기 쉬운데';
    // Contrast or reinforcement, never imply that one scored factor caused another.
    const same = e.value * other.value > 0;
    const formal = key==='health' && e.id==='운성' ? null : specific;
    if (formal && !Object.keys(moneyReadings).some(t=>formal.endsWith(t))) {
      line = formal.replace(/습니다\.$/, same ? '고' : '지만')
        .replace(/([가-힣])니다\.$/, (_,last)=>{
          const code=last.charCodeAt(0);
          const stem=(code-44032)%28===17 ? String.fromCharCode(code-17) : last;
          return stem + (same ? '고' : '지만');
        });
      if (!line.endsWith('.')) return line;
    }
    if (line.endsWith('있어.')) return line.slice(0,-2)+(same?'고':'지만');
    if (line.endsWith('겠어.')) return line.slice(0,-2)+(same?'고':'지만');
    return line.replace(/\.$/,same?'서':'도');
  });
  // The third factor is a separate comparison. State which side it
  // reinforces instead of splicing several opposing outcomes together.
  const third = evidence[2];
  if (third) {
    const side = third.value*main.value>0 ? main : counter;
    const sideName = side.id==='운성' ? '기운의 세기' : side.id;
    const strength = Math.abs(third.value*DAY_WEIGHTS[third.source]) < Math.abs(side.value*DAY_WEIGHTS.day);
    const amount = strength ? sideName+' 쪽보다 영향은 작지만' : sideName+' 쪽 못지않게 영향이 커서';
    const force = third.value>0 ? '도움' : '부담';
    // Re-evaluate which side has the larger combined contribution.
    const balance = DAY_WEIGHTS.day*(main.value+counter.value)+DAY_WEIGHTS[third.source]*third.value;
    const outcome = Math.abs(balance)<1e-8 ? '도움과 부담이 균형을 이루는 가운데' :
      balance>0 ? '도움이 더 큰 편이라' : '부담이 더 큰 편이라';
    clauses[0] = periods[third.source]+' 흐름까지 세 가지를 견주면 '+outcome+' '+clauses[0];
    clauses[2] = periods[third.source]+'의 '+force+'은 '+amount+' '+clauses[2];
  }
  if (clauses.length>=2) clauses[1] = clauses[1].replace(/^([^()]+\([^)]+\))의 기운이 들어와 /,
    '$1'+(evidence[1].value>0?' 덕분에 ':' 때문에 '));
  let reason = clauses.slice(0,2).map((t,i) => {
    const e = evidence[i];
    return (e.source ? periods[e.source] + ' 흐름까지 보면 ' : '') + t;
  }).join(', ');
  if (third) reason+=' '+clauses[2];
  // Two different natal positions can imply exactly the same outcome.
  // Only credit a second position when it was actually in the evidence.
  if (main && evidence.length===2 && effect(main)===effect(evidence[1])) {
    const [a,b]=evidence.map(e=>clause(e).match(/^들어온 기운이 내 사주의 (.+?) 자리와 (.+)$/));
    if (a && b && a[2]===b[2]) {
      clauses.splice(0,2,a[1]+' 자리',b[1]+' 자리');
      reason='들어온 기운이 내 사주의 '+clauses.join('와 ')+' 양쪽에 작용해. 두 자리 모두 '+a[2];
    }
  }
  if (main && !extra) {
    const aligned = background.filter(e=>main.id===e.id && e.value*main.value>0);
    if (aligned.length>=2) {
      const layers = aligned.map(e=>periods[e.source]).join('·');
      reason += ' '+layers+'에도 '+main.id+' 기운은 '+(main.value<0?'부담을 더하는':'힘을 보태는')+' 쪽이야.';
    }
  }
  return { cycle, link:link([]), impacts, clauses, reason: reason ||
    '이날은 뚜렷하게 앞서는 기운이 없어. 전날과 이달, 올해의 흐름이 함께 반영됐어.' };
}
export function myodDailyReadings(chart, report, dayType = 'today') {
  const cycle = readingCycle(report.date);
  const dates = relativeDates[dayType];
  const atDate = text => dates ? text.replace(/오늘|내일|어제/g, word => dates[word]) : text;
  return selectedDay(chart, cycle).map(({ key, score, band, evidence, story, clauses, reason }, i) => {
    const cat = report.cats[i];
    if (cat.key !== key || cat.score !== score) throw Error('Daily story/report mismatch');
    const change = cat.reading.change.replace(/점입니다\.$/, '점이야.');
    return {
      ...story, score, band, clauses, reason, change, evidence,
      headline: atDate(story.headline), scene: atDate(story.scene), action: atDate(story.action),
    };
  });
}
export function dailySymbols({ el, color, number }) {
  const first = (value, all) => [value, ...all.filter((x) => x !== value)];
  return {
    colors: first(color, T.element[el].color),
    numbers: first(number, T.element[el].number),
    item: items[el],
    el,
  };
}
