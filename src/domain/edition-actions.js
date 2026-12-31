import { decide } from './reading-decision.js';
import { natalBasis, theme } from './edition-evidence.js';

// 원고가 서로 달라도 독자가 다시 하게 되는 일이 같으면 한 번만 고른다.
// 대상과 판단할 조건이 함께 있는 경우만 묶는다. '확인하세요' 같은 동사만으로 합치지 않는다.
const sameWork = {
  career: [
    /실적이 어느 팀|다른 지점.*우리 팀의 실적/, /근무지.*며칠|어디에서 며칠|한 주.*출근.*횟수/,
    /성과.*보상|보상.*성과/, /수습.*(기준|통과|탈락)/, /기본급.*성과급|고정 지급액.*조건|고정급.*성과/,
    /승인 권한|결정.*권한|스스로 정할 수 있는 범위/, /협업.*(평가 자료|제 역할)/,
    /증빙.*경력|경력.*증빙/, /배치.*출근|출퇴근.*시간/,
  ],
  money: [
    /한 (장|쪽|건).*유료|첫 장.*유료|한 건만 진행|작은 단위.*주문/,
    /청구일|어느 시점에 청구/, /동료 몫|협업자 몫/, /전화.*시간|통화 시간|고객과 동료에게 답한 시간/,
    /의견.*(모아|취합)|한 사람.*수정/, /수정.*횟수|몇 번.*수정/,
    /검수.*(지급 예정일|입금 예정일)/, /원본.*넘|편집.*원본/,
  ],
  study: [
    /두 개념.*(차이|반례)|개념을 가르/, /문제.*(가리고|근거).*다시|확신 없이 맞힌/,
    /마지막.*(문제|답).*시간|답.*옮기.*시간/, /맞힌.*(근거|문제.*다시)|우연히 맞/,
    /다른 기기|다른 화면.*파일/, /청중.*(그림|화면)|첫 화면.*(보여|가리)/,
  ],
  love: [
    /먼저.*(연락|소식|대화를 시작)/, /주말.*(쉬고 싶은|만날 곳|연락하고 싶은)/, /쉬고 싶은 시간|휴대폰.*보지 않는 시간/, /거절.*(다음|다시)|답이 없.*(기다|다음)/,
    /산책.*(어때|갈까)|짧게.*산책/, /편한.*(연락|간격)|연락.*(주기|간격)/,
  ],
  move: [
    /아낀 통근 시간|출근길에 아낀 시간/, /교통비.*(더|넣|포함)|월세.*교통비/, /막차.*(요금|비용)|택시비/,
    /엘리베이터.*기다/, /집.*(수리|바꿀 수 있는 불편)|수리.*집/, /퇴근.*(길|걸어)|돌아오는.*(길|걸어)/,
    /낮.*밤.*(소음|소리)|소리.*(시간대|저녁)/,
  ],
  social: [
    /마감.*(변경|늦|먼저 알려)|늦.*(미리|언제).*알/,
    /전해 들은.*(직접|확인)|직접.*전해 들은/, /다음.*(연락|만날).*날짜/,
    /각자.*(맡|할 일).*말|맡.*자기 말/, /따로.*시간.*청|따로.*만날.*편/,
  ],
  health: [
    /도와준.*줄어든 시간|대신 맡을.*넘겨주는 데|대신 맡.*인계 시간/,
    /참석.*(순서|안건)|안건.*(먼저|순서)|필요한 순서|안건.*끝나면/,
    /회의.*(문서|글로)|글로.*회의|문서로 대신/,
    /기다리.*혼자 쓴 시간|혼자 쉬는 시간/, /남은 시간.*(끝|분량|마칠)|오늘 꼭 끝낼 분량/, /이동.*(달력|표시)|오가.*일정/, /혼자.*(쉬|쓰|정리|쓸).*시간|혼자 정리할 틈|실제로 쉰 만큼/,
    /식사.*(남기|비워)|점심.*(비우|비워)/,
  ],
};

const allWork = Object.values(sameWork).flat();

// 같은 사람이 이미 받은 책에서 읽은 문장. 다음 책은 같은 조언을 다시 고르지 않는다.
export function spokenIn(htmls) {
  const said = new Set();
  for (const html of htmls) for (const line of sentencesOf(html)) said.add(line);
  if (!said.size) return undefined;
  // 표현이 달라도 하는 일이 같으면 이미 읽은 조언으로 본다.
  const done = new Set(allWork.filter(pattern => [...said].some(line => pattern.test(line))));
  return {
    has: text => sentencesOf(String(text)).some(line => said.has(line)),
    covers: text => sentencesOf(String(text)).some(line => allWork.some(pattern => done.has(pattern) && pattern.test(line))),
  };
}
const sentencesOf = html => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '\n').split(/\n|(?<=[.!?])\s+| — /)
  .map(line => line.trim()).filter(line => line.length > 12 && /[.!?]$/.test(line));

// 한 권 안에서 쓴 조언과, 같은 사람이 먼저 산 책에서 읽은 조언을 함께 기억한다.
export class AdviceLedger extends Set {
  constructor(used = [], spoken) {
    super();
    for (const key of used) this.add(key);
    this.spoken = spoken;
  }
  has(key) { return super.has(key) || Boolean(this.spoken?.has(key) || this.spoken?.covers(key)); }
}

export function taskLedger(id, previous) {
  const used = new Set();
  function keys(text) {
    return [text, ...sameWork[id].filter(pattern => pattern.test(text))];
  }
  return {
    has: text => keys(text).some(key => used.has(key)) || Boolean(previous?.has(text)),
    add(text) { for (const key of keys(text)) used.add(key); },
  };
}

// 무료판과 같은 판단 기준으로 주된 힘, 반대 근거, 보조 근거를 분리한다.
// 비교하는 것은 같은 항목 안의 기여도다. 서로 다른 질문의 원점수는 더하지 않는다.
export function issue(id, factors, score) {
  const [first, ...rest] = factors;
  if (!first) return null;
  const substantial = rest.filter(f => Math.abs(f.value) * 3 >= Math.abs(first.value));
  const counter = substantial.find(f => f.value * first.value < 0);
  const support = substantial.find(f => f.value * first.value > 0 && theme(f.key) !== theme(first.key));
  const signed = f => f && [f.key, f.value];
  const decision = decide(id,score,signed(first),signed(counter),[score],signed(support));
  return { first, counter, support, decision };
}

const focusFor = {
  make:'work', learn:'check', rule:'terms', steady:'terms', chance:'terms',
  notice:'people', people:'people', change:'timing', pace:'timing', clash:'check',
};

// 영향이 주된 근거의 2/3 이상인 다른 주제만 공동 판단에 쓴다.
// 같은 신호에 부담이 섞이거나 작은 신호만 있으면 기존 과제를 유지한다.
export function jointRoute({ first, counter, support }) {
  const other = counter || support;
  if (!other || theme(first.key) === theme(other.key) || Math.abs(other.value)*3 < Math.abs(first.value)*2) return null;
  if (counter) return 'mixed';
  return first.value > 0 ? 'joint' : null;
}

export function dayRoutes(primary, alternate) {
  const {first, counter, support, decision} = primary;
  const routes = [];
  const topic = theme(first.key);
  const task = focusFor[topic];
  const aligned = alternate && alternate.decision.direction === decision.direction;
  if (aligned && alternate.first.key === first.key) routes.push('repeat');
  if (first.value < 0 || (counter && Math.abs(counter.value) * 2 >= first.value)) routes.push('limit');
  if (support && Math.abs(support.value) * 1.5 >= Math.abs(first.value)) routes.push(focusFor[theme(support.key)]);
  if (aligned && alternate.decision.mechanism !== decision.mechanism &&
      (topic === 'pace' || (support && theme(alternate.first.key) === theme(support.key)))) routes.push('bridge');
  if (topic === 'chance' || (topic === 'pace' && counter)) routes.push('reserve');
  routes.push(task);
  if (support) routes.push(focusFor[theme(support.key)]);
  if (counter) routes.push('limit');
  routes.push('check');
  return [...new Set(routes)];
}

// 원국 성향으로 세 장면을 모두 덮지 않는다. 월별로 강한 제약과 해당 월의 두 축을 먼저 대조한다.
export function sceneRoute(chart, primary, side, index) {
  const group = natalBasis(chart).index;
  if (!primary) return side;
  const {first, counter, support, decision} = primary;
  const topic = theme(first.key);
  const pressure = decision.direction === 'burden' || (counter && Math.abs(counter.value) * 2 >= first.value);
  if (pressure && (group === 3 || (side === 2 && ['rule','clash'].includes(topic)))) return 'limit';
  if (group === 2 || (index === 0 && topic === 'steady')) return 'reserve';
  if (group === 0 || (side === 2 && ['people','notice'].includes(topic))) return 'people';
  if (group === 1 || (side === 2 && (topic === 'make' || (support && theme(support.key) === 'make')))) return 'work';
  return side;
}

// 공동 1위나 차순위 동률을 임의로 깨지 않는다. 뚜렷한 두 번째 성향이 있는 경우만 사용한다.
export function secondaryBasis(chart) {
  const weights = chart.groupW;
  const [top, next, third] = [...weights].sort((a,b)=>b-a);
  if (top === next || next === third || next <= 0) return null;
  const index = weights.indexOf(next);
  return { index, label:['비겁','식상','재성','관성','인성'][index] };
}
