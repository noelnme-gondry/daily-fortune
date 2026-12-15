import { dailyStories, sharedCostWithIncome } from '../content/myod-daily.js';
import { reasonText } from '../content/plain-reading.js';
import { dayReadingFactors, bandOf } from '../engine/fortune.js';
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
  쉽습니다: '쉬워',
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
  받습니다: '받아',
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
export function chooseDailyStory(a, recent, identity, upcoming = []) {
  if (!Number.isFinite(a.score) || bandOf(a.score) !== a.band) throw Error('invalid score or band');
  const primary = a.evidence.find((e) => e.slot === 'main');
  const sharedCost = a.key === 'money' && primary?.id === '비견' && primary.value < 0 &&
    a.evidence.some((e) => e.id === '정재' && e.value > 0);
  const compatible = pool[a.key].filter((x) => x.allowed.includes(a.band));
  const matched = compatible.filter((x) => primary?.id.includes(x.affinity));
  const eligible = a.key === 'money' && matched.length >= 3 ? matched : compatible;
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
        (sharedCost && x.id === '모임'))
        ? 16
        : 0;
    const ease = x.allowed.length;
    // A previously seen topic may return only as a last resort. Keep the whole pair.
    const preferredBand =
      (a.score >= 60 && !x.allowed.includes('low')) || (a.score < 60 && !x.allowed.includes('high'));
    const similar =
      upcoming.some((s) => s.topic === x.topic || s.advice === x.advice) ||
      recent.some((p) => a.cycle - p.cycle <= 14 && (p.story.topic === x.topic || p.story.advice === x.advice));
    return (
      (similar ? 0 : dual) +
      affinity * 2 +
      (preferredBand ? 1 : 0) -
      ease * 0.32 -
      penalty -
      (similar ? 12 : 0) +
      hash(identity + '|' + a.key + '|' + a.cycle + '|' + x.id) / 4294967296
    );
  };
  if (!compatible.length) throw Error('no compatible scene');
  const chosen = eligible.map((x) => [rank(x), x]).sort((a, b) => b[0] - a[0])[0][1];
  return sharedCost && chosen.id === '초대' ? { ...chosen, ...sharedCostWithIncome } : chosen;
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
    const entries = factors.map(({ key, score, main, counter, elW }, i) => {
      const evidence = [];
      if (main) evidence.push({ id: main[0], value: main[1], slot: 'main' });
      if (counter) evidence.push({ id: counter[0], value: counter[1], slot: 'counter' });
      const input = { key, score, band: bandOf(score), evidence, cycle: n };
      const recent = (block.history[key] ??= []);
      const story = chooseDailyStory(
        input,
        recent,
        chart.key,
        upcoming.map((entry) => entry[i].story),
      );
      recent.push({ cycle: n, story });
      if (recent.length > historyDays) recent.shift();
      return { ...input, story, elW };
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
export function myodDailyReadings(chart, report, dayType = 'today') {
  const cycle = readingCycle(report.date);
  const dates = relativeDates[dayType];
  const atDate = text => dates ? text.replace(/오늘|내일|어제/g, word => dates[word]) : text;
  return selectedDay(chart, cycle).map(({ key, score, band, evidence, story, elW }, i) => {
    const cat = report.cats[i];
    if (cat.key !== key || cat.score !== score) throw Error('Daily story/report mismatch');
    const clauses = evidence.map(({ id, value }, j) => {
      const text = reasonText(id, value, key, j > 0, elW);
      if (!text) return id + (value > 0 ? ' 기운이 힘을 보태고 있어.' : ' 기운이 부담으로 작용할 수 있어.');
      return (j ? (value < 0 ? '다만 ' : '그래도 ') : '') + myodVoice(text);
    });
    const reason = clauses.join(' ') ||
      '이날의 기운만으로는 뚜렷한 이유를 짚기 어려워. 점수에는 전날과 그달, 그해의 흐름도 함께 들어가.';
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
