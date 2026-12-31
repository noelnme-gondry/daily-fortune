import { lifeStage } from './life-stage.js';
import { studentPractice } from './student-voice.js';
import { laterDayPractice } from './later-voice.js';
import { guardFor } from '../content/counter-guards.js';
import { orderPractice } from './judgment.js';
import { selectPractice, selectReading } from './reading-plan.js';
import { repeatedOpening } from './reading-openings.js';
import { dailyPurpose } from './daily-purpose.js';
import { responses, reserveChecks } from '../content/daily-response.js';
import { interpretation, constrain } from './interpretation.js';
import { extraPractices, goalLinks } from '../content/daily-links.js';
import { decisionsFor, describeDecision, offsetEffect } from '../content/driver-decisions.js';
import { bestEligible, decide, decisionKey, mechanism } from './reading-decision.js';
import { driverImpact } from '../content/driver-impact.js';
import { hasDailyApplication, applyDailyStory, dailyStories, sharedCostWithIncome } from '../content/myod-daily.js';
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
  '새로운 방식이 수입으로 이어질 수 있습니다.': '새로운 방식에서 수입을 얻을 기회가 보여.',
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
  career: ['합의 범위 범위확인', '의견 수정', '분담 동료', '협업 질문', '성과 보고'],
  health: ['개운 회복 활력 회복감', '리듬 리듬회복', '무리 부담', '활동 활동량', '속도 동행'],
  love: ['속도 거리', '시간 약속', '즐거움 추억', '진심 약속정하기', '호감 다정'],
  move: ['동행 초대', '경로 새길', '여행 외출', '지연 변경', '초행 혼선'],
  social: ['인용 전달','약속 신뢰', '인연 첫인상', '경쟁 인정', '갈등 중재'],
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
// A disruption may require rescheduling, renegotiating or checking a
// commitment. These are alternatives within a decision, not synonyms.
const links={
  변동:['변동','압박','검토','표현','확장'],압박:['압박','평가','검토','유지','도움'],
  평가:['평가','검토','표현','압박','유지'],검토:['검토','유지','도움','표현','평가'],
  도움:['도움','협업','표현','검토','분배'],협업:['협업','분배','도움','관심','표현'],
  분배:['분배','협업','유지','압박','평가'],유지:['유지','검토','평가','분배','압박'],
  관심:['관심','확장','표현','협업','도움'],확장:['확장','변동','관심','표현','도움'],
  표현:['표현','관심','평가','확장','협업'],
};
// Additional contexts are editorial tags on stable story IDs. No text
// search at selection time. A direct and an offsetting response to the
// same decision are peers unless the manuscript requires a signed pair.
const secondary={
  health:{표현:'소음 화면 긴장 자세 휴식 수면 생각',변동:'약속 피곤 이동 시간',검토:'화면 수면 자세',분배:'속도 동행 체력 활동'},
  money:{분배:'대금 거래 납부 내역 한도',협업:'모임 거래 조건 선결제 비용 대금 정산 합의 분배 일감 정보 한도 소개 수입 만남 공동',관심:'만족 만남 초대 선물 소개 비용 일감 실험 조건 기술',검토:'기간 한도 기한 변경 정기'},
  career:{표현:'보고 역할 제안 의견 발표 수정',변동:'마감 재촉 대안',협업:'동료 인계 역할',평가:'의견 합의 성과 발표 신뢰 제안 도전 기회 근거자료 연결고리',확장:'대안 제안 배움 기회 도전 소개 질문 전수 동료'},
  study:{유지:'계획 자료 암기 숫자 마감',검토:'출처 배점 문서 구조 연습',변동:'중단 접수 시험',표현:'자료 저장 발표 질문 설명 구조 반례 글쓰기 문서 출처 정리 연습 시험 응용 분석'},
  social:{압박:'거절 보류 약속 경청 회비',표현:'정정 전달 대화 농담 연락 중재 경청 도움 인연 결정 여유 합류 반응 고민 약속 거절',검토:'정정 경청 서운 약속 비밀 고민 거절 결정 전달 알림 대화',협업:'인정 연결'},
  love:{분배:'비교 고집 시간 관심 비용 경계 약속 취향 차이 감정 표현',압박:'속도 시간 거리 약속정하기 경청 오해 비교 습관 진심 고집',검토:'선택 속도 시간 진심 고마움 응원 차이 발견 표현',표현:'사과 응원 표현 고마움',변동:'거리 오해 비교'},
  move:{분배:'동행 귀가 준비 비용 예약 동선 휴식',평가:'예약 영업 목적',변동:'경로 준비 혼선'},
};
for (const [domain,entries] of Object.entries(pool)) {
  for (const x of entries) {
    const extra=Object.entries(secondary[domain]).filter(([,ids])=>ids.split(' ').includes(x.id)).map(([k])=>k);
    // These stories share a settlement scene or the same rest instruction.
    if (domain==='money' && ['합의','정산'].includes(x.id)) x.shared='정산 상황';
    if (domain==='health' && ['빈틈','화면'].includes(x.id)) x.shared='화면 휴식';
    x.requires={domain,bands:x.allowed,mechanisms:[mechanism(x.affinity),...extra]};
  }
}
const sharedFocus=['모임','대신','공동','한도','정산','합의','분배'];
const paymentFocus=['입금','잔액','한꺼번에','선결제','비상','미수','환급','합의','기한','납부','고정비','내역'];
const incomeFocus=['실험','일감','수입','재능','기술','소개','방식','시범','협상'];
const trustFocus=['비교기준','예고','말뜻','존중','사실','꾸준함','신뢰확인','약속정하기','약속','경청','진심','시간','안부'];

// Don't borrow a slot reserved for another day's signed pair. The
// original planner can still schedule those slots in its own rotation.
const reserved={
  money:new Set([...sharedFocus,...paymentFocus,...incomeFocus]),
  love:new Set([...trustFocus,...Object.keys(pairedLove)]),
};
function protectedSlot(field,x) {
  return reserved[field]?.has(x.id) || hasDailyApplication(field,x.id);
}

// Resolve the fallback against the factors actually shown. A broad
// association used for the initial draft is not evidence for its action.
const responseBank=new Map();
for (const [field,rules] of Object.entries(responses)) {
  const fixed=pool[field].filter(x=>protectedSlot(field,x));
  for (const [drivers,ids,...examples] of rules) {
    const stories=ids.split(' ').map(id=>{
      const row=pool[field].find(x=>x.id===id);
      if (!row || (field==='love' && pairedLove[id])) throw Error('Invalid response: '+field+'/'+id);
      return row;
    }).filter(row=>!fixed.some(x=>x.topic===row.topic || x.advice===row.advice || (x.shared && x.shared===row.shared)));
    for (const [headline,scene,action] of examples) {
      const id='대응-'+hash(action);
      stories.unshift({id,headline,scene,action,topic:id,advice:id});
    }
    for (const driver of drivers.split(' ')) {
      const key=field+driver;
      responseBank.set(key,[...(responseBank.get(key)??[]),...stories]);
    }
  }
}

export function resolveDailyResponse(input,neighbors,impacts,selection,reason="",purpose=selection.link ? dailyPurpose(input.key,reason) : null) {
  const {key,band,evidence}=input;
  const used=new Set();
  for (const row of neighbors) {
    const shown=row.example??row.story;
    for (const part of [shown.id,shown.topic,shown.advice,shown.shared,shown.scene,shown.action]) {
      if (part) used.add(part);
    }
  }
  const available=x=>[x.id,x.topic,x.advice,x.shared,x.scene,x.action].every(t=>!t || !used.has(t));
  const inBand=x=>!x.allowed || x.allowed.includes(band);
  const candidates=[];
  const add=(rows,via,source)=>{
    for (const row of rows) if (inBand(row)) candidates.push({row,via,source});
  };
  for (const [i,e] of evidence.entries()) {
    if (!e.value) continue;
    const driver=(e.value>0?'+':'-')+e.id;
    const bank=responseBank.get(key+driver)??[];
    const match=decisionsFor(key,e.id,e.value).find(([,effect])=>
      impacts[i]===describeDecision(e.id,e.value,effect));
    // A tag can narrow an allowed set but cannot grant new permissions.
    if (match) add(bank.filter(x=>match[0].split(' ').includes(x.id)),'effect',driver);
    add(bank,'factor',driver);
  }
  const safe=responseBank.get(key);
  const primary=evidence[0];
  const source=primary && (primary.value>0?'+':'-')+primary.id;
  if (purpose) {
    selection.task=purpose.term;
    selection.purpose=purpose.id;
    // 문장에 같은 단어가 있어도 다른 주제의 후보를 가져오지 않는다.
    const bank=purpose.rows.map(row=>({row,via:'reserve',source}));
    const unseen=bank.find(x=>available(x.row));
    // Exhaustion can change the example, never the purpose.
    const distance=x=>Math.min(...neighbors.filter(r=>{
      const y=r.example??r.story;
      return y.id===x.row.id || y.scene===x.row.scene || y.action===x.row.action;
    }).map(r=>Math.abs(input.cycle-r.cycle)));
    const selected=unseen??bank.reduce((a,b)=>distance(a)>=distance(b)?a:b);
    selection.response={eligible:new Set(bank.map(x=>x.row.id)).size,
      exhausted:selected.via==='reserve',reused:!unseen};
    selection.via=selected.via;
    selection.source=selected.source;
    return selected.row;
  }
  // For an unmatched clause do not jump to an unrelated counter-driver
  // when the lead is spent. Expose unresolved purposes in the QA trace.
  const primaryBank=candidates.filter(x=>x.source===source);
  const tied=primaryBank.filter(x=>x.via==='effect');
  const pick=(tied.length?tied:primaryBank).find(x=>available(x.row));
  if (!pick && reason) {
    for (const [subject,headline,scene,action] of reserveChecks[key]) {
      const match=subject.exec(reason);
      if (!match) continue;
      const id='대응-'+hash(action);
      const row={id,headline,scene,action,topic:id,advice:id};
      if (!available(row)) continue;
      selection.response={eligible:new Set(candidates.map(x=>x.row.id)).size,
        exhausted:candidates.length>0,reused:false};
      selection.via='reserve';
      selection.source=match[0];
      return row;
    }
  }
  const neutral=safe.filter(inBand);
  // With no unused licensed response, ask for an observable check
  // in the same field. Do not assert a new event or diagnosis.
  const unused=neutral.find(available);
  const distance=row=>Math.min(...neighbors.filter(r=>(r.example??r.story).id===row.id)
    .map(r=>Math.abs(input.cycle-r.cycle)));
  const row=pick?.row ?? unused ?? neutral.reduce((a,b)=>distance(a)>=distance(b)?a:b);
  selection.response={eligible:new Set(candidates.map(x=>x.row.id)).size,
    exhausted:!pick && candidates.length>0,reused:!pick && !unused};
  selection.via=pick?.via??'bounded';
  selection.source=pick?.source??null;
  return row;
}

// Keep the scene tied to what the primary signal actually supports.
// Do not turn general fatigue into a symptom or research into an exam.
const scenesFor = {
  study:{
    탐구:'근거 연결고리 예시 정의 도식 재개 반례 출처 구조 계획 분석 자료 조언 비교 정리 연습 질문 탐구 몰입 응용 설명 글쓰기 분량 순서',
    응용:'근거 연결고리 예시 정의 도식 배점 반례 분량 규정 출처 순서 구조 계획 분석 자료 조언 정리 연습 질문 기억 탐구 협력 몰입 응용 설명 글쓰기 시험',
  },
  health:{
    회복:'축소 교환 중간점검 도구 이완 멈춤 나눔 안배 소음 빈틈 환기 전환 생활 여백 무리 피곤 약속 속도 기복 휴식 자세 쉼 활동 이동 리듬 회복 환경 시간 동행 여유 부담 준비 소모 긴장 활동량 몸풀기 경직',
    긴장:'축소 교환 중간점검 도구 이완 멈춤 나눔 경직 몸풀기 안배 수면 소음 빈틈 전환 화면 생활 여백 무리 피곤 약속 속도 생각 기복 자세 쉼 활동 이동 시간 부담 준비 소모 긴장',
  },
};
function sceneScope(domain,primary) {
  if (!primary) return null;
  const {id,value}=primary;
  if (domain==='social' && id==='비견' && value>0) return '상담 공유 검토 동참 도움 협력 감사 고민 결정 중재 반응 연결 인정 나눔 추천 기획 초대 대화 경청 합류';
  if (domain==='love' && id==='정관' && value>0) return '경계 감정 습관 선택 응원 차이 다정 오해 약속 경청 안부 표현 관심 고마움 시간 진심 약속정하기 신뢰확인 비교기준 예고 말뜻 존중 사실 꾸준함';
  if (domain==='study' && value>0 && ['편인','화개','정인'].includes(id))
    return scenesFor.study[id==='정인'?'응용':'탐구'];
  if (domain==='health' && value<0 && id==='상관') return scenesFor.health.긴장+' 말쉼 목소리 발표';
  if (domain==='health' && value<0)
    return scenesFor.health[id==='편관'?'긴장':'회복'];
  return null;
}
export function chooseDailyStory(a, recent, _identity, upcoming = [], record) {
  if (!Number.isFinite(a.score) || bandOf(a.score) !== a.band) throw Error('invalid score or band');
  const entry=slot=>a.evidence.find(e=>e.slot===slot);
  const primary=entry('main');
  const pair=e=>e && [e.id,e.value];
  const decision=decide(a.key,a.score,pair(primary),pair(entry('counter')),[a.score],a.support);
  const sharedCost=a.key==='money' && primary?.id==='비견' && primary.value<0 &&
    a.evidence.some(e=>e.id==='정재' && e.value>0);
  const specific=primary ? decisionsFor(a.key,primary.id,primary.value).flatMap(([ids])=>ids.split(' ')) : [];
  const related=new Set([decision.mechanism,decision.counter?.mechanism,decision.support?.mechanism]
    .filter(k=>k && k!=='기본').flatMap(k=>links[k]));
  const basis=JSON.stringify([a.key,a.score,a.evidence.map(e=>[e.id,Math.sign(e.value),e.slot])]);
  // Equal responses to a signed combination, listed in editorial order.
  // Do not infer a shared expense, a delayed payment or a commission
  // from a score alone.
  const focus=a.key!=='money'?null:sharedCost?sharedFocus:
    primary?.id==='겁재' && primary.value<0 && a.support?.[0]==='오행' && a.support[1]<0 ?
      paymentFocus :
    primary?.id==='상관' && primary.value>0 && a.support?.[0]==='월지합' && a.support[1]>0 ?
      incomeFocus : null;
  const scope=sceneScope(a.key,primary)?.split(' ');
  const trust=a.key==='love' && primary?.id==='정관' && primary.value>0 &&
    a.evidence.some(e=>e.id==='겁재' && e.value<0);
  const options=[];
  for (const x of pool[a.key]) {
    const rule=x.requires;
    if (!rule.bands.includes(a.band)) continue;
    if (a.key==='money' && ['환급','입금','미수','비상'].includes(x.id) && primary?.id!=='겁재') continue;
    if (a.key==='money' && primary?.value>0 && ['편재','상관','식신'].includes(primary.id) &&
        ['선물','초대','충동','만족','부탁','저축','불안','교체','대신','정기'].includes(x.id)) continue;
    if (a.key==='career' && primary?.id==='식신' && primary.value>0 && ['의견','재촉','인계','분담'].includes(x.id)) continue;
    const need=a.key==='love' && pairedLove[x.id];
    if (need && !(primary?.value>0 && need[0].test(primary.id) &&
        (!need[1] || a.evidence.some(e=>Math.sign(e.value)===(need[2]??-1) && e.id===need[1])))) continue;
    const exact=specific.includes(x.id) || primary?.id.includes(x.affinity);
    // Conditional stories are permitted, not required, when their
    // prerequisites hold. All actions responding to the decision share
    // one tier. Use the domain's background tier only without a driver.
    const matched=focus?.includes(x.id) || (trust && trustFocus.includes(x.id));
    const responds=need || matched || exact || rule.mechanisms.some(m=>related.has(m));
    if (!scope && !responds && related.size) continue;
    if (scope && !scope.includes(x.id) && !matched) continue;
    const fit=matched?3:related.size?2:1;
    options.push({x,fit});
  }
  const top=bestEligible(options);
  if (!top.length) return null;
  const ranked=top.map(({x})=>{
    const same=t=>(x.shared && x.shared===t.shared) || t.topic===x.topic || t.advice===x.advice;
    const seen=recent.some(p=>a.cycle-p.cycle<=14 && same(p.story)) || upcoming.some(same);
    const last=recent.findLast(p=>p.story.id===x.id);
    const age=upcoming.some(s=>s.id===x.id)?0:last?a.cycle-last.cycle:29;
    return {x,seen,age,tie:focus?.includes(x.id)?-focus.indexOf(x.id):hash(x.id+'|'+basis)};
  });
  const chosen=selectReading(ranked.map(row=>({...row,fit:1})),{recent:14}).x;
  const useShared=sharedCost && chosen.id==='모임';
  record?.({decision,selection:{eligible:options.length,top:top.length,fit:top[0].fit,variant:useShared?'sharedCostWithIncome':chosen.id}});
  return useShared ? {...chosen,...sharedCostWithIncome} : chosen;
}

// 조회 순서나 기기 저장 상태와 관계없이 같은 일진에 같은 결과를 낸다.
// 60일 구간의 첫 14일은 독립적으로 정한다. 직전 구간 끝에서 이 결과를
// 미리 확인해 경계 양쪽에 같은 이야기가 배정되지 않도록 한다.
const calendars = new WeakMap();
const blockSize = 60;
const historyDays = 28;
const practiceDays = 30;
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
    const following = [];
    const end = start + blockSize;
    for (let offset = end; offset <= n + practiceDays; offset++) {
      following.push(selectedDay(chart, offset));
    }
    // 근거와 기본 원고의 선택 범위는 그대로 둔다. 실천 문장끼리만 30일을 비교한다.
    const upcoming = following.slice(0, Math.max(0, n + 14 - end + 1));
    const exposure = [...block.days.slice(-practiceDays), ...following];
    const date = fromUTC(n * DAY_MS);
    const factors = dayReadingFactors(chart, date);
    const age = lifeStage(chart.birth, date);
    const entries = factors.map(({ key, score, main, counter, support, stage, elW, background }, i) => {
      const evidence = [];
      if (main) evidence.push({ id: main[0], value: main[1], slot: 'main' });
      if (counter) evidence.push({ id: counter[0], value: counter[1], slot: 'counter' });
      const input = { key, score, band: bandOf(score), evidence, support, cycle: n };
      const recent = (block.history[key] ??= []);
      let plan;
      const selected = chooseDailyStory(
        input,
        recent,
        chart.key,
        upcoming.map((entry) => entry[i].story), value=>{plan=value;},
      );
      if (!selected) throw Error('Missing required daily story: '+key+' '+score+' '+main);
      const story=applyDailyStory(key,selected,evidence);
      const neighbors = [...recent.slice(-14), ...upcoming.map(row => row[i])];
      const reading = explainDay(input, stage, elW, background, support, neighbors, story);
      // Keep the base rotation intact, including at 60-day boundaries.
      // Record the actual published example separately for exposure checks.
      const selection=plan.selection;
      const purpose=reading.purpose;
      const example=purpose ? selectDailyAction(input,neighbors,reading,selection,story) : story;
      // 일진과 맞는 목적 안에서 실행 조건과 최근 작업의 종류를 가른다.
      // 같은 행동이나 장면을 30일 안에 다시 쓰지 않는 조건이 우선이다.
      const prior=exposure.map(row=>row[i]);
      const eligible=purpose && orderPractice({natal:chart.groupW,score,main,counter,support},[
        example, ...goalLinks(key,evidence,purpose.id,reading.impacts[0]),
        ...purpose.rows, ...(extraPractices[key+'/'+purpose.id] ?? []),
      ],prior.slice(-7).map(entry=>entry.practice.action));
      const practice=purpose ? choosePractice(n,prior,eligible,'practice').selected : example;
      selection.variant=example.id;
      if (!purpose) {
        selection.via='score';
        selection.purpose='score/'+key+'/'+input.band+'/'+story.id;
      }
      // 둘째 근거가 다르면 챙길 것도 다르다. 같은 문장은 두 주 안에 다시 붙이지 않는다.
      const second=guardFor(key,counter ?? support);
      const guard=second && !neighbors.some(entry=>entry.guard===second) ? second : '';
      const student = age === 'student' ? studentPractice(input, neighbors, chart.key) : undefined;
      const later = age === 'later' ? laterDayPractice(key, input, neighbors, chart.key) : undefined;
      recent.push({ cycle: n, story, example, guard, student, later, ...reading });
      if (recent.length > historyDays) recent.shift();
      return { ...input, story, example, practice, guard, student, later, plan, ...reading };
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
  '-상관': {
    health: [
      ['목소리','상관 때문에 말소리를 높여야 하는 자리에서 목이 쉽게 피로해질 수 있습니다'],
      ['발표','상관 때문에 하고 싶은 말이 많아 한숨에 너무 많은 내용을 전하기 쉽습니다'],
      ['손목','상관 때문에 떠오른 생각을 바로 옮겨 적다가 손에 힘을 준 채 오래 있기 쉽습니다'],
    ],
    social: [
      ['공개','상관 때문에 남의 소식을 먼저 전했다가 신뢰를 잃을 수 있습니다'],
      ['경청','상관 때문에 상대의 말을 끝까지 듣지 않고 엉뚱한 대답을 하기 쉽습니다'],
    ],
  },
  '-편관': {
    social: [
      ['알림','편관 때문에 연락에 바로 응해야 한다는 부담이 커질 수 있습니다'],
      ['정원','편관 때문에 내가 정할 수 없는 일까지 책임지기 쉽습니다'],
    ],
  },
  겁재: {
    move: [
      ['분승','겁재 덕분에 일행을 나눠 움직이면 서로를 기다리는 시간을 줄일 수 있습니다'],
      ['공용짐','겁재 덕분에 여럿이 준비물을 나누면 먼 길도 한결 가볍게 다녀올 수 있습니다'],
    ],
  },
  비견: { move: [['교대','비견 덕분에 동행과 역할을 나누면 낯선 곳에서도 여유가 생깁니다']] },
  식신: { health: [['쉼표','식신 덕분에 긴장을 풀고 잠시 쉬어 갈 여유가 생깁니다']] },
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
function choosePractice(cycle,neighbors,bank,field = 'example') {
  const seen=new Map();
  for (const previous of neighbors) {
    const row=previous[field]??previous.story;
    for (const part of [row.action,row.scene]) {
      seen.set(part,Math.min(seen.get(part)??Infinity,Math.abs(cycle-previous.cycle)));
    }
  }
  return selectPractice(bank,row=>Math.min(seen.get(row.action)??Infinity,seen.get(row.scene)??Infinity));
}
function selectDailyAction(input,neighbors,{purpose,impacts},selection,story) {
  const {key,evidence,cycle}=input;
  const links=goalLinks(key,evidence,purpose.id,impacts[0]);
  const compatibleMoney={sharedCosts:['감면','모임'],split:['감면'],impulse:['감면'],newIncome:['실험'],delay:['입금']};
  const authored=key==='money' && compatibleMoney[purpose.id]?.includes(story.id) &&
    (story.id!=='감면' || story!==pool.money.find(x=>x.id===story.id));
  const bank=[...(authored?[story]:[]),...links,...purpose.rows];
  const { selected, distance } = choosePractice(cycle,neighbors,bank);
  const {id,source,driver,index}=purpose;
  selection.intent={id,source,driver,index,subject:selected.subject??purpose.title,row:selected.id};
  selection.task=selection.purpose=id;
  selection.source=driver.startsWith('-')?driver:'+'+driver;
  selection.via=selected===story?'authored':links.includes(selected)?'linked':'purpose';
  selection.response={eligible:bank.length,exhausted:distance!==Infinity,reused:distance!==Infinity};
  return selected;
}

function explainDay({ key, evidence, cycle }, stage, elW, background, support, neighbors, story) {
  const application = e => !e.source && e.value!==0 && applications[(e.value<0?'-':'')+e.id]?.[key]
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
  const referenced = new Set();
  const impacts = [];
  let purpose;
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
    const option=(text,source,index=0)=>text && {text,source,index};
    const fromCase=row=>option(describe(row),'case',decisions.indexOf(row));
    const applicationIndex=applied ? applications[(e.value<0?'-':'')+e.id][key]
      .findIndex(([ids])=>ids.split(' ').includes(story.id)) : -1;
    const direct=[...matches.map(fromCase),option(combined,'paired'),
      option(applied && applied+'.','app',applicationIndex)].filter(Boolean);
    const eligible=direct.some(t=>distance(t.text)>14) ? direct :
      [...direct,option(balanced,'alt'),option(original,'base'),option(impact,'impact'),...context.map(fromCase)].filter(Boolean);
    const chosen=eligible.reduce((best,t)=>!best || distance(t.text)>distance(best.text) ? t : best,null);
    const specific=chosen?.text;
    if (!i) purpose=interpretation(key,e.id,e.value,chosen?.source,chosen?.index,!e.source && stage,role);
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
  // Display the technical labels separately. Keep relationship and
  // position information when it changes the interpretation.
  for (let i=0;i<clauses.length;i++) {
    const e=evidence[i];
    if (clauses[i].startsWith(e.id+'(')) {
      clauses[i]=clauses[i].replace(/^[가-힣]+\([가-힣 ]+\)(?:의 기운이 들어와 | 덕분에 | 때문에 )/,'');
    }
    // If the same position recurs, spell out which relationship
    // changed and whether it backs the first factor or offsets it.
    const relation=/^들어온 기운이 내 사주의 (.+?) 자리와 (?:합을 이뤄|삼합을 이뤄|부딪혀\(충\)|형\(刑\)으로 엇갈려|원진으로 어긋나|해\(害\)로 엇갈려|파\(破\)로 틀어져) (.+)$/.exec(clauses[i]);
    if (relation && neighbors.some(r=>r.impacts?.some(t=>t?.includes(relation[1]+' 자리')))) {
      const type=e.id.slice(2);
      const role=i===0 ? (e.value>0?'힘을 보태는':'부담을 주는') :
        (e.value*main.value>0?'같은 쪽으로 작용하는':'반대쪽으로 작용하는');
      clauses[i]=role+' '+type+(['해','파'].includes(type)?'가':'이')+' '+relation[1]+' 자리에 들어와 '+relation[2];
    }
    if (e.source || !impacts[i] || !neighbors.some(r=>r.impacts?.includes(impacts[i]))) continue;
    const sameDriver=background.find(b=>b.id===e.id);
    if (!sameDriver || (i===0 && evidence.length>1)) continue;
    referenced.add(sameDriver);
    const source=periods[sameDriver.source];
    const signal=e.id+(e.value>0?'의 도움':'의 부담');
    const change=sameDriver.value*e.value<0 ? source+(source==='올해'?'와':'과')+' 달리 '+signal+'이 나타나 ' :
      Math.abs(sameDriver.value)*DAY_WEIGHTS[sameDriver.source]>Math.abs(e.value)*DAY_WEIGHTS.day ?
      source+'의 '+signal+'이 일진보다 큰 가운데 ' : signal+'이 '+source+(source==='올해'?'와':'과')+' 일진에 함께 작용해 ';
    const effect=clauses[i].replace(/^.+?(?: 덕분에 | 때문에 |의 기운이 들어와 )/,'');
    clauses[i]=change+(clauses[i].startsWith(e.id)?effect:clauses[i]);
  }
  // The third factor is a separate comparison. State which side it
  // reinforces instead of splicing several opposing outcomes together.
  const third = evidence[2];
  // Explain a recurrent pair by comparing only like units. A background
  // factor has to be weighted before it can be compared with the day.
  if (main && counter && !third && repeated && main.value*counter.value<0) {
    const amount=e=>Math.abs(e.value)*DAY_WEIGHTS[e.source??'day'];
    const lead=amount(main)-amount(counter);
    const [strong,weak]=lead>0?[main,counter]:[counter,main];
    const effectOf=e=>(e.source?periods[e.source]+'의 ':'')+e.id+'의 '+(e.value>0?'도움':'부담');
    const balance=Math.abs(lead)<1e-8 ? effectOf(main)+'과 '+effectOf(counter)+'이 비슷한 가운데 ' :
      effectOf(weak)+'보다 '+effectOf(strong)+'이 더 큰 가운데 ';
    clauses[0]=balance+clauses[0];
  }
  if (third) {
    const side = third.value*main.value>0 ? main : counter;
    const sideName = side.id==='운성' ? '기운의 세기' : side.id;
    const strength = Math.abs(third.value*DAY_WEIGHTS[third.source]) < Math.abs(side.value*DAY_WEIGHTS.day);
    const amount = strength ? sideName+' 쪽보다 약하지만' : sideName+' 쪽 못지않게 커서';
    const force = third.value>0 ? '도움' : '부담';
    // Re-evaluate which side has the larger combined contribution.
    const balance = DAY_WEIGHTS.day*(main.value+counter.value)+DAY_WEIGHTS[third.source]*third.value;
    const outcome = Math.abs(balance)<1e-8 ? '도움과 부담이 균형을 이루는 가운데' :
      balance>0 ? '도움이 더 큰 가운데' : '부담이 더 큰 가운데';
    const balanceLead=third.value*main.value<0 && balance*main.value<0
      ? periods[third.source]+'의 '+force+'까지 더하면 하루의 주된 흐름과 달리 '+outcome
      : periods[third.source]+' 흐름까지 반영하면 '+outcome;
    clauses[0] = balanceLead+' '+clauses[0];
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
      aligned.forEach(f=>referenced.add(f));
      const layers = aligned.map(e=>periods[e.source]).join('·');
      const note=layers+'에도 '+main.id+' 기운은 '+(main.value<0?'부담을 더하는':'힘을 보태는')+' 쪽이야.';
      // Background is sorted by absolute weighted contribution. A tie
      // cannot support singling out one period as the strongest.
      const magnitude=e=>Math.abs(e.value)*DAY_WEIGHTS[e.source];
      const repeatedNote=neighbors.some(r=>r.reason?.endsWith(note));
      if (repeatedNote && magnitude(aligned[0])-magnitude(aligned[1])>1e-8) {
        const strongest=periods[aligned[0].source];
        const others=aligned.slice(1).map(e=>periods[e.source]).join('·');
        const direction=main.value<0?'부담을 더하는':'힘을 보태는';
        reason+=' '+main.id+' 기운은 '+direction+' 쪽인데, '+others+'보다 '+strongest+'의 영향이 더 커.';
      } else reason+=' '+note;
    }
  }
  // The exposure window influences wording only. Bind the purpose to the
  // original interpretation before the surface realization changes.

  if (reason) for (const [i,line] of clauses.entries()) {
    const revised=repeatedOpening(line,phrase=>neighbors.some(r=>r.reason?.includes(phrase)));
    if (line!==revised && reason.includes(line)) {
      reason=reason.replace(line,revised);
      clauses[i]=revised;
    }
  }
  if (purpose && evidence[1]) purpose=constrain(key,purpose,[evidence[1].id,evidence[1].value]);
  return { cycle, purpose, referenced:[...referenced], link:link([]), impacts, clauses, reason: reason ||
    '이날은 뚜렷하게 앞서는 기운이 없어. 전날과 이달, 올해의 흐름이 함께 반영됐어.' };
}
export function myodDailyReadings(chart, report, dayType = 'today', trace) {
  const cycle = readingCycle(report.date);
  const dates = relativeDates[dayType];
  const atDate = text => dates ? text.replace(/오늘|내일|어제/g, word => dates[word]) : text;
  const raw=trace && dayReadingFactors(chart,report.date,true);
  return selectedDay(chart, cycle).map(({ key, score, band, evidence, story:base, example, practice, guard, student, later, plan, referenced, clauses, reason }, i) => {
    const story=example ? {
      ...base,id:example.id,topic:example.topic??example.id,advice:example.advice??example.id,
      headline:example.headline,scene:example.scene,action:example.action,
    } : base;
    const cat = report.cats[i];
    if (cat.key !== key || cat.score !== score) throw Error('Daily story/report mismatch');
    if (trace) {
      const {main,counter,support,background,drivers}=raw[i];
      const remaining=[...background,...drivers].filter(f=>![...evidence,...referenced].some(e=>e.id===f.id && (e.source??'day')===(f.source??'day')));
      trace({cat:key,score,main,counter,support,evidence:globalThis.structuredClone(evidence),referenced:globalThis.structuredClone(referenced),remaining,
        decision:plan.decision,decisionKey:decisionKey(plan.decision),selection:plan.selection,manuscript:{id:key+'-'+plan.selection.variant},
        scene:atDate(story.scene),action:atDate(story.action),text:[story.headline,reason,story.scene,story.action].map(atDate).join(' ')});
    }
    const change = cat.reading.change.replace(/점입니다\.$/, '점이야.');
    return {
      ...story, score, band, clauses, reason, change, evidence, student, later,
      practice: {outlook:practice.headline && atDate(practice.headline), scene:atDate(practice.scene), action:[atDate(practice.action),guard && atDate(guard)].filter(Boolean).join(' '), basis:atDate(reason)},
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
