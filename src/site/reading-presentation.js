import { editions } from '../content/editions.js';

// 질문과 견본은 각 권이 실제로 제공하는 비교와 실전 도구에 맞춘다.
export const stories = {
  bundle: {
    headline: ['내게 유독 좋은 달은', '언제일까?'],
    copy: '타고난 성향과 10년 대운, 일곱 분야별 좋은 날과 토정비결을 한 권에 담았어요.',
    badge: '4부 구성', action: '내 운세책 보기', sample: '직장운이 가장 좋은 달', image: 'cover',
  },
  career: {
    headline: ['이직할까,', '지금 회사에 남을까?'],
    detail: '지원하기 좋은 달과 지금 팀에서 성과를 인정받을 달을 비교해요. 새 직장에서 살펴볼 조건 세 가지도 짚어 봅니다.',
    detailEn: 'Compare when to apply elsewhere with when your work may get noticed in your current role. Review three conditions that matter in your next role.',
    copy: '옮기기 좋은 때와 지금 자리에서 인정받는 때를 나란히 보세요. 지원부터 면접, 연봉 협상, 퇴사 면담까지 단계별로 날짜를 짚어 드려요.',
    sample: '면접에서 물어볼 세 가지',
  },
  money: {
    headline: ['단가를 올릴까,', '부업을 시작할까?'],
    tab: '단가 협의',
    detail: '처음 견적에 없던 수정까지 맡았다면, 연락과 작업에 쓴 시간을 모두 더해 시간당 얼마가 남았는지 계산해 보세요.',
    detailEn: 'Count revisions and client calls as working time. The calculator shows what you keep per hour after direct costs.',
    copy: '기존 수입과 새 일감의 흐름을 비교해 보세요. 준비와 연락에 쓴 시간까지 넣으면 한 시간에 얼마가 남는지도 계산할 수 있어요.',
    sample: '단가를 다시 꺼내는 말',
  },
  study: {
    headline: ['한 번 더 복습할까,', '실전처럼 풀어 볼까?'],
    tab: '시험 준비',
    detail: '시험일을 기준으로 연습 일정을 거꾸로 짜요. 시험 준비 예문에는 틀린 문제를 다시 푸는 방법도 있어요.',
    detailEn: 'Work back from an exam or presentation date to plan four practice sessions. The sample shows how to revisit a missed question.',
    copy: '기초를 다질 달과 시험·발표에 힘을 실을 달을 나눠 봐요. 시험일을 넣으면 그날부터 거꾸로 짠 복습표가 나와요.',
    sample: '자꾸 틀리는 문제 다루기',
  },
  love: {
    headline: ['한 번 더 만나고 싶은데,', '내가 먼저 연락할까?'],
    tab: '첫 연락',
    detail: '처음 만난 뒤 연락이 뜸할 때와 오래 만난 사이에 약속이 어긋날 때, 서로에게 필요한 여유가 다릅니다.',
    detailEn: 'Explore how expectations around contact and plans can change as a relationship develops.',
    copy: '새로운 만남과 관계가 깊어지는 시기를 따로 읽어 보세요. 첫 만남 뒤의 연락과 오래 만난 사이의 약속을 어떻게 받아들이는지 짚어 봅니다.',
    sample: '첫 만남 뒤에 보낼 문자', image: 'cast/lute',
  },
  move: {
    headline: ['이 집에서 더 살까,', '회사 근처로 옮길까?'],
    tab: '집 비교',
    detail: '출근 일수를 넣으면 두 집의 월비용과 통근 시간이 얼마나 다른지 나와요. 첫 방문에서 놓치기 쉬운 점도 짚어 드려요.',
    detailEn: 'Enter how often you commute to compare two homes by monthly cost and time spent travelling.',
    copy: '이동운과 금전운이 함께 좋은 달을 찾아보세요. 두 집의 비용과 통근 시간을 넣으면 한 달에 얼마나 더 쓰고 몇 시간을 아낄지 보여 드려요.',
    sample: '두 집을 비교하는 기준', example: 2,
  },
  social: {
    headline: ['또 부탁을 받았다.', '어디까지 들어줄까?'],
    tab: '부탁 거절',
    detail: '급한 부탁을 받았을 때, 어디까지 맡기로 했는지에 따라 책임이 어떻게 달라지는지 살펴보세요.',
    detailEn: 'See where expectations can differ when asking for help, declining a request or resolving a misunderstanding.',
    copy: '대인운과 직장운을 함께 봅니다. 도움을 얻기 좋은 달과 일의 경계를 분명히 해야 할 달을 비교해 보세요.',
    sample: '관계를 지키며 거절하는 말', example: 1,
  },
  health: {
    headline: ['일정이 꽉 찬 달,', '언제 쉬어 갈까?'],
    tab: '회의 조율',
    detail: '쉬려고 비워 둔 오후에 회의가 잡혔나요? 주간 계획표에서 새로 생긴 일정을 빼고 얼마나 쉴 수 있는지 확인해요.',
    detailEn: 'See how much of your planned downtime is left after extra commitments. The guide covers scheduling only.',
    copy: '일이 몰리는 달과 몸을 돌볼 때를 나란히 살펴보세요. 이번 주 약속과 회의 사이에 내가 지킬 수 있는 휴식 시간을 계산해 봐요.',
    sample: '회의 사이에 틈 만들기',
  },
  compatibility: {
    headline: ['얘기는 잘 통하는데,', '왜 자꾸 서운할까?'],
    copy: '두 사람의 생일로 성격, 애정, 소통, 경제, 가정의 다섯 분야를 풀어요. 같은 상황을 서로 다르게 받아들이는 이유도 짚어 봅니다.',
    badge: '두 사람', action: '우리 궁합 보기', sample: '둘이 다르게 느끼는 순간', image: 'pair',
  },
};

export const portrait = id => stories[id].image || editions[id].image;

// 이 축소본은 2027년판 공개 예시의 1·3·19쪽이다. 판매 연도는 별도로 정한다.
export const bookSheets = {
  cover: '/myod/book-sheet-cover.webp?v=2',
  summary: '/myod/book-sheet-summary-2027.webp?v=2',
  calendar: '/myod/book-sheet-calendar-2027.webp?v=2',
};

export function cover(p, year, lazy = true) {
  if (p.id !== 'bundle') return `<img class="print-photo" src="/myod/${portrait(p.id)}.webp" width="480" height="480" alt="" ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'}>`;
  return `<div class="print-sheets" aria-hidden="true">
    <img src="${bookSheets.calendar}" width="480" height="679" alt="">
    <img src="${bookSheets.summary}" width="480" height="679" alt="">
    <div class="m-cover" data-edition="${year}">${year}</div>
  </div>`;
}
