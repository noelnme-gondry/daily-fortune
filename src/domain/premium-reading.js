import { otherEditions, editionChapters } from '../content/editions.js';
import { tr } from '../i18n/runtime.js';
// 풀이의 해석과 생활 적용만 보강한다. 점수·사주·토정 괘는 기존 엔진의 값을 사용한다.
const closingChapter = { id: 'closing', title: '풀이를 읽고 난 뒤', titleEn: 'Practical next steps', detail: '걱정될 때의 대처·실천·사주 읽기 도움말' };
const bookChapters = [
    { id: 'nature', title: '타고난 나', titleEn: 'Who you are', detail: '성격·사주의 구조·일과 적성·재물·연애와 결혼·건강' },
    { id: 'life', title: '인생 흐름', titleEn: 'Your life in ten-year cycles', detail: '평생의 10년 대운을 시기마다 자세히, 평생 운 그래프' },
    { id: 'year', title: '연간 운세', titleEn: 'Annual fortune', detail: '한 해의 일곱 분야와 열두 달 운세, 분야별 좋은 날짜와 1년 달력' },
    { id: 'tojeong', title: '토정비결', titleEn: 'Tojeong', detail: '선택한 해의 괘와 음력 열두 달을 쉬운 말로' },
  ];
const careerChapters = [
  { id: 'answer', title: '옮기기와 인정받기', detail: '두 흐름을 따로 읽고 비교할 시기' },
  { id: 'me', title: '나에게 맞는 자리', detail: '일하는 성향과 면접에서 물어볼 세 가지' },
  { id: 'map', title: '절기별 24개월 지도', detail: '이번 절기부터 24개 구간의 두 점수' },
  { id: 'good', title: '이직을 검토할 때', detail: '후보 기간별 이유와 준비' },
  { id: 'stay', title: '지금 자리에 남는다면', detail: '면담을 잡거나 결정을 미룰 때' },
  { id: 'days', title: '단계별 날짜', detail: '지원부터 퇴사 면담까지 평일 후보' },
  { id: 'years', title: '다음 기회', detail: '해마다 달라지는 흐름과 대운' },
];
export const READING_CHAPTERS = Object.freeze({
  bundle: bookChapters, career: careerChapters,
  ...Object.fromEntries(otherEditions.map(id => [id, editionChapters(id)])),
  // 2026-12 이전 묶음 주문은 세 풀이를 따로 저장했다.
  bundleLegacy: [
    { id: 'tojeong', title: '토정비결' }, { id: 'lifetime', title: '평생 사주' }, { id: 'annual', title: '내년 신년운세' },
  ],
  annual: [
    { id: 'annual', title: '한 해의 총운', titleEn: 'Your year ahead', detail: '세운과 대운으로 읽는 종합·일곱 분야 풀이' },
    { id: 'months', title: '열두 달의 흐름', titleEn: 'Twelve monthly readings', detail: '월별 점수·강점과 주의할 분야' },
    { id: 'quarters', title: '세 달씩 세우는 계획', detail: '분기별 점수 변화와 강점을 활용할 제안' },
    { id: 'plan', title: '분야별 계획 달력', detail: '일·돈·관계 등 일곱 분야에서 힘을 쓸 달과 여유를 둘 달' },
    closingChapter,
  ],
  tojeong: [
    { id: 'annual', title: '한 해의 총운', titleEn: 'Your year ahead', detail: '내 괘의 전체 흐름과 읽는 법' },
    { id: 'themes', title: '생활 속 여섯 가지 이야기', titleEn: 'Six areas of everyday life', detail: '일·재물·관계·가정·변화·쉼' },
    { id: 'months', title: '음력 열두 달', detail: '월별 전문과 생활에 적용할 질문' },
    { id: 'plan', title: '나의 한 해 계획', detail: '시작할 일, 지킬 일, 돌아볼 일' },
    { id: 'basis', title: '내 괘가 나온 과정', detail: '음력 생일·기간·상중하괘 계산' },
    closingChapter,
  ],
  lifetime: [
    { id: 'nature', title: '타고난 나의 모습', titleEn: 'Your natural tendencies', detail: '일간의 성향·강점·다듬을 점' },
    { id: 'balance', title: '오행과 균형', titleEn: 'Elements and balance', detail: '오행 분포·강약·균형을 돕는 방식' },
    { id: 'living', title: '일과 돈, 관계와 생활', detail: '적성·재물·인연 해설과 실천 질문' },
    { id: 'cycles', title: '대운을 읽는 법', detail: '10년 단위 흐름과 시기별 활용법' },
    { id: 'years', title: '앞으로 15년의 주요 시기', detail: '선정 이유·분야별 점수·용어 설명' },
    { id: 'basis', title: '사주 원국과 계산 근거', detail: '내 명식과 출생 시각의 반영 범위' },
    closingChapter,
  ],
  compatibility: [
    { id: 'together', title: '두 사람이 만났을 때', titleEn: 'When two people meet', detail: '전체 궁합과 서로의 기본 성향' },
    { id: 'areas', title: '다섯 분야의 궁합', titleEn: 'Five areas of compatibility', detail: '성격·애정·소통·경제·가정의 근거' },
    { id: 'balance', title: '서로 채워 주는 부분', detail: '두 사람의 오행 비교와 보완' },
    { id: 'practice', title: '오래 함께하는 방법', detail: '조심할 점과 서로의 생활 방식' },
    { id: 'years', title: '함께 맞을 주요 시기', detail: '연도별 신호와 결혼 날짜 참고' },
    { id: 'basis', title: '두 사람의 사주 원국', detail: '각자의 명식과 해석의 범위' },
    closingChapter,
  ],
});

// English matches refer to words in the translated source, not a new forecast.
const monthlyThemes = {
  work: [/\b(work|business|career|achievement)\b/i, [
    ['이번 달에 공을 들인 일은 어디까지 진척됐나요?', 'Where have you made progress in your work this month?'],
    ['하던 일이 예상보다 늦어졌다면 어느 대목에서 막혔나요?', 'If your work is behind schedule, where did it slow down?'],
    ['지금 맡은 일에서 어떤 결과를 얻어야 다음 단계로 넘어갈 수 있을까요?', 'What would let you take the next step in your work?'],
  ]],
  money: [/\b(money|wealth|income|expenses?|property)\b/i, [
    ['들어올 돈 가운데 시기와 금액이 정해진 몫은 얼마인가요?', 'Which payments do you know the amount and timing of?'],
    ['이번 달에 받은 돈 중 이미 나갈 곳이 정해진 몫은 얼마인가요?', 'How much of your income is already committed this month?'],
    ['지난달과 견주어 여윳돈이 달라졌다면 수입과 지출 중 어디에서 차이가 났나요?', 'Have changes in income or spending affected what you have left?'],
  ]],
  people: [/\b(friend|friends|conversation|people|gossip)\b/i, [
    ['최근 나눈 말 중에 서로 다르게 받아들인 대목이 있나요?', 'Have you and someone else understood the same words differently?'],
    ['도움을 주고받을 때 서로 기대하는 바가 같았나요?', 'When giving or receiving help, did you both expect the same thing?'],
    ['가까운 사람과의 약속 중 아직 뜻을 맞추지 못한 부분은 무엇인가요?', 'Which part of an agreement with someone close still needs clarification?'],
  ]],
  home: [/\b(family|household|children)\b/i, [
    ['집안에서 요즘 가장 자주 오가는 이야기는 무엇인가요?', 'What comes up most often in family conversations lately?'],
    ['가족 중 한 사람에게만 책임이 쏠린 일은 없나요?', 'Is one person taking on most of the responsibility at home?'],
    ['집안일을 결정할 때 미처 듣지 못한 가족의 의견이 있나요?', 'Whose view might be missing from a family decision?'],
  ]],
  change: [/\b(travel|journey|change|abroad)\b/i, [
    ['지금 자리를 옮기거나 하던 일을 바꾸면 무엇이 달라질까요?', 'What would change if you moved or took a different direction?'],
    ['변화를 앞두고 미리 확인할 수 있는 조건은 무엇인가요?', 'What can you check before making a change?'],
    ['계획이 바뀌어도 그대로 지키고 싶은 것은 무엇인가요?', 'What would you want to keep even if your plans changed?'],
  ]],
  rest: [/\b(rest|peace|worry|health|tired|busy)\b/i, [
    ['요즘 마음이 가장 편안할 때와 분주할 때는 어떻게 다른가요?', 'When do you feel most at ease, and when do you feel rushed?'],
    ['부담이 이어진다면 어떤 일에 가장 많은 기운을 쓰고 있나요?', 'What has been taking the most energy lately?'],
    ['지친 날에도 무리해서 떠맡고 있는 일이 있나요?', 'What do you still take on even when you feel tired?'],
  ]],
};

export const READING_TOPICS = [
  { id: 'work', name: '일과 성취', pattern: /경영|사업|공명|관록|성취|하는 일|새 일|직업|공로/, meaning: '일의 성취를 말하는 대목은 목표와 진행 방식을 돌아보는 소재입니다. 좋은 표현이 있어도 준비와 실행이 생략되는 것은 아니며, 막힌다는 표현은 중간 점검의 계기로 읽어 보세요.', action: '지금 하는 일에서 끝냈다고 말할 수 있는 기준을 한 문장으로 정하고, 가장 작은 다음 단계부터 실행해 보세요.', question: '이번 달에 끝낼 일 하나와 도움을 요청할 사람은 누구인가요?' },
  { id: 'money', name: '재물과 생활', pattern: /재물|손재|이득|소득|가산|금전|재산|소모|재수/, meaning: '재물의 들어옴과 나감은 수입뿐 아니라 지출·보관·약속을 함께 살피라는 상징으로 읽을 수 있습니다. 원문의 재물운은 실제 수익이나 손실을 계산한 값이 아닙니다.', action: '기대하는 돈과 이미 확보한 돈을 구분해 적고, 반복해서 나가는 지출과 함께 쓰는 비용의 약속부터 확인해 보세요.', question: '이번 달에 지키고 싶은 지출 기준과 미리 확인할 약속은 무엇인가요?' },
  { id: 'people', name: '인연과 대화', pattern: /인연|귀인|친구|구설|시비|언행|말조심|사람|이성/, meaning: '귀인과 인연은 도움을 주고받는 관계를, 구설과 시비는 말과 기대의 차이를 돌아보는 표현으로 읽습니다. 특정한 사람을 경계하거나 관계를 단정하는 근거로 삼을 필요는 없습니다.', action: '상대에게 바라는 것이 있다면 추측하게 두지 말고 요청으로 바꿔 말해 보세요. 중요한 약속은 서로 같은 뜻으로 이해했는지 한 번 더 확인하세요.', question: '고마움을 전할 사람, 오해를 풀고 싶은 대화가 있나요?' },
  { id: 'home', name: '가정과 가까운 사이', pattern: /가족|집안|가정|식구|자손|슬하|자녀|집은|가택/, meaning: '집안과 가족의 이야기는 가까운 사람과 나누는 시간, 책임, 생활 공간을 돌아보는 실마리입니다. 경사나 자녀에 관한 표현은 실제 사건이나 임신·출산의 예측과 구분해 읽어 주세요.', action: '돌봄이나 집안일 중 한 사람에게 몰린 일이 있는지 함께 살펴보고, 원하는 도움을 구체적인 역할과 시간으로 정해 보세요.', question: '함께 사는 사람과 이번 달에 다시 나눠 맡을 일은 무엇인가요?' },
  { id: 'change', name: '이동과 새로운 선택', pattern: /이동|출행|타향|먼 곳|멀리|변화|역마|떠나|새 것/, meaning: '이동과 변화는 여행만 아니라 활동 범위나 일의 방식이 달라지는 상황에도 비춰 볼 수 있습니다. 방향·출행에 대한 옛 표현을 실제 안전 판단의 근거로 사용할 필요는 없습니다.', action: '새 선택을 앞두었다면 얻고 싶은 것, 감당할 일정, 되돌릴 수 있는 범위를 나눠 적어 보세요. 작은 경험으로 먼저 확인할 방법도 찾아보세요.', question: '바꾸고 싶은 것과 지금 유지해야 할 것은 각각 무엇인가요?' },
  { id: 'rest', name: '마음과 생활 리듬', pattern: /마음|안정|평안|편안|분주|고단|지치|근심|건강|질병/, meaning: '분주함과 평안함은 현재 생활의 속도를 점검하는 소재로 읽습니다. 건강·질병에 관한 원문은 전통적 표현이며 개인의 몸 상태를 판단하는 자료가 아닙니다.', action: '가장 바쁜 시간대와 쉴 수 있는 시간을 함께 적어 보세요. 해야 할 일만 채우기보다 미뤄도 되는 일을 골라 일정에 여유를 남겨 보세요.', question: '지금 줄이고 싶은 부담 하나와 회복에 도움이 되는 습관은 무엇인가요?' },
];
export const readingSentences = text => text.split(/(?<=[.!?。])\s+/).filter(Boolean);

// 주제에 해당하는 실제 원문만 연결한다. 일치하지 않으면 근거가 없음을 그대로 반환한다.
export function topicEvidence(reading, topic, limit = 2) {
  const sources = [{ label: '한 해의 총운', anchor: 'reading-annual', text: reading.chongun }, ...Object.entries(reading.months).map(([month, text]) => ({ label: `음력 ${month}월`, anchor: `tj-month-${month}`, text }))];
  return sources.flatMap(source => readingSentences(source.text).filter(s => topic.pattern.test(s)).map(text => ({ ...source, text }))).slice(0, limit);
}
// 원문에 먼저 나온 주제를 유지한다. 같은 주제가 반복될 때만 그 안에서 질문을 바꾼다.
export function monthPractices(reading) {
  const frequency = new Map();
  return Array.from({ length: 12 }, (_, i) => {
    const text = reading.months[i + 1];
    const matches = READING_TOPICS.flatMap(topic => {
      const [english, questions] = monthlyThemes[topic.id];
      const match = text.match(topic.pattern) || text.match(english);
      return match ? [{ topic, questions, source: match[0], index: match.index }] : [];
    });
    if (!matches.length) return null;
    const { topic, questions, source } = matches.sort((a, b) => a.index - b.index)[0];
    const used = frequency.get(topic.id) || 0;
    frequency.set(topic.id, used + 1);
    return { source, name: topic.name, action: tr(...questions[used % questions.length]) };
  });
}

export const ELEMENT_PRACTICE = [
  { name: '목', focus: '방향을 정하고 차근차근 키우기', text: '배우고 싶은 일이나 새로운 계획을 작은 단계로 나눠 보세요. 시작한 일을 계속 키울 수 있도록 다음 행동과 점검 날짜를 함께 정하는 방식입니다.', question: '지금 시작한 일 중 꾸준히 키워 보고 싶은 것은 무엇인가요?' },
  { name: '화', focus: '생각을 표현하고 반응을 나누기', text: '혼자 품고 있던 생각을 말이나 결과물로 보여 주고 반응을 들어 보세요. 표현할 시간과 조용히 정리할 시간을 함께 두면 소통의 속도를 조절하기 쉽습니다.', question: '상대가 알아주길 기다리기보다 직접 말해 볼 것은 무엇인가요?' },
  { name: '토', focus: '생활의 중심과 우선순위 세우기', text: '여러 부탁과 일정 사이에서 지킬 기준을 정해 보세요. 맡을 수 있는 범위를 먼저 말하고, 반복되는 일은 익숙한 순서로 정리하는 방법입니다.', question: '이번 주에 꼭 지킬 일과 다른 사람에게 나눌 일은 무엇인가요?' },
  { name: '금', focus: '기준을 세우고 끝맺기', text: '결정이 필요한 일의 기준을 적고, 충분히 끝난 일과 더 손볼 일을 구분해 보세요. 기준을 상대에게도 설명하면 서로 다른 기대를 조율하기 쉽습니다.', question: '완벽하지 않아도 마무리해도 되는 일은 무엇인가요?' },
  { name: '수', focus: '듣고 살피며 여유 남기기', text: '바로 결론을 내리기 전에 필요한 정보를 모으고 상대의 말을 끝까지 들어 보세요. 생각할 시간을 확보하되 결정을 계속 미루지 않도록 확인할 시점도 정해 보세요.', question: '판단 전에 더 알아야 할 사실 하나는 무엇인가요?' },
];

export const TEN_GOD_PRACTICE = {
  비견: '스스로 결정할 영역과 협력할 영역을 구분해 보세요. 도움을 요청하는 것이 자립을 해치는 것은 아닙니다.',
  겁재: '비교와 경쟁이 자극이 되는 만큼, 함께하는 일에서는 역할과 기여를 먼저 합의해 보세요.',
  식신: '익숙한 재능을 꾸준히 결과물로 남겨 보세요. 편안한 리듬 속에서도 마감과 피드백 기회를 만들어 두면 좋습니다.',
  상관: '기존 방식의 불편을 발견하면 대안까지 함께 제안해 보세요. 표현의 힘을 살리되 전달 순서와 상대의 상황을 살피세요.',
  편재: '새로운 사람과 경험으로 범위를 넓히되, 동시에 진행할 일의 수와 감당할 시간을 먼저 정해 보세요.',
  정재: '반복해서 쌓을 수 있는 습관과 기록을 만들어 보세요. 꼼꼼함이 모든 변수를 통제하려는 부담으로 이어지지 않도록 여유를 남기세요.',
  편관: '어려운 역할을 맡을 때 권한과 지원도 함께 확인해 보세요. 압박을 혼자 버티기보다 해결 순서를 나누는 편이 현실적입니다.',
  정관: '맡은 책임의 기준을 분명히 하고 중간에 확인받아 보세요. 다른 사람의 기대와 내가 지킬 기준이 같은지도 살펴보세요.',
  편인: '관심 있는 분야를 깊이 살피고 배운 내용을 작은 실험으로 확인해 보세요. 탐구한 것을 누군가에게 설명하면 정리에도 도움이 됩니다.',
  정인: '배울 기회와 도움을 받을 통로를 활용해 보세요. 준비한 내용을 실제로 써 볼 시점을 함께 정하면 배움이 경험으로 이어집니다.',
};

export const COMPAT_PRACTICE = {
  personality: { meaning: '일간과 강약, 월지의 관계를 바탕으로 두 사람이 자기 방식을 드러낼 때의 차이를 읽습니다. 취향이 같거나 다른지 직접 측정한 값은 아닙니다.', caution: '결정을 서두르는 사람과 혼자 생각할 시간이 필요한 사람은 약속을 정하는 순간부터 속도가 갈릴 수 있습니다.', agreement: '결정하기 전에 각자가 중요하게 생각하는 조건 하나씩을 말하고, 서로의 방식을 고칠 대상으로만 보지 않기로 해 보세요.' },
  love: { meaning: '일지의 관계와 일간의 연결, 매력을 상징하는 신호를 함께 읽습니다. 점수가 높아도 애정 표현 방식은 다를 수 있고, 낮아도 관계의 결말을 뜻하지 않습니다.', caution: '같은 안부도 한쪽에는 반가운 관심이지만 다른 쪽에는 답해야 하는 부담으로 남을 수 있습니다.', agreement: '원하는 표현을 구체적으로 부탁해 보세요. 연락 횟수 같은 한 가지 기준으로 마음 전체를 판단하기보다 서로 편한 방식을 정해 보세요.' },
  talk: { meaning: '월지 관계와 표현에 관한 십신 등을 바탕으로 대화의 흐름을 읽습니다. 실제 소통은 말의 내용뿐 아니라 대화하는 시점과 듣는 태도에 영향을 받습니다.', caution: '감정이 가라앉는 속도가 다르면 잠시 멈춘 사이가 상대에게는 회피로 느껴질 수 있습니다.', agreement: '사실, 내가 느낀 점, 원하는 부탁을 나눠 말해 보세요. 쉬었다 이어갈 때는 대화를 피하는 것으로 느껴지지 않도록 돌아올 시간을 함께 정하세요.' },
  money: { meaning: '서로에게 필요한 오행의 비중과 재물 관련 신호를 바탕으로 읽습니다. 실제 소득·자산·소비 습관을 측정한 결과는 아닙니다.', caution: '생활비를 똑같이 내더라도 각자에게 남는 여유가 다르면 오래 이어 가기 어렵습니다.', agreement: '공동 지출의 목적과 부담 방식을 함께 적고, 어느 정도의 지출부터 먼저 상의할지 정해 보세요. 기여를 돈 하나로만 비교하지 않는 것도 필요합니다.' },
  family: { meaning: '년지와 일지, 출생 시각이 있을 때는 시지의 관계를 함께 봅니다. 자녀에 관한 점수는 임신 가능성이나 가족의 미래를 예측하지 않습니다.', caution: '어느 집에 자주 가는지보다 준비와 뒷정리를 한쪽이 도맡을 때 서운함이 쌓이기 쉽습니다.', agreement: '가족과의 관계에서도 두 사람이 먼저 동의할 범위를 정해 보세요. 돌봄과 집안일은 잘하는 사람에게 계속 몰리기보다 가능한 시간과 부담을 기준으로 나눠 보세요.' },
};
