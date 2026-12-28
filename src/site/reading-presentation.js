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
    copy: '옮기기 좋은 때와 지금 자리에서 인정받는 때를 나란히 보세요. 지원부터 면접, 연봉 협상, 퇴사 면담까지 단계별로 날짜를 짚어 드려요.',
    sample: '면접에서 물어볼 세 가지',
  },
  money: {
    headline: ['단가를 올릴까,', '부업을 시작할까?'],
    copy: '기존 수입과 새 일감의 흐름을 비교해 보세요. 준비와 연락에 쓴 시간까지 넣으면 한 시간에 얼마가 남는지도 계산할 수 있어요.',
    sample: '단가를 다시 꺼내는 말',
  },
  study: {
    headline: ['한 번 더 복습할까,', '실전처럼 풀어 볼까?'],
    copy: '기초를 다질 달과 시험·발표에 힘을 실을 달을 나눠 봐요. 시험일을 넣으면 그날부터 거꾸로 짠 복습표가 나와요.',
    sample: '자꾸 틀리는 문제 다루기',
  },
  love: {
    headline: ['한 번 더 만나고 싶은데,', '내가 먼저 연락할까?'],
    copy: '새로운 만남과 관계가 깊어지는 시기를 따로 읽어 보세요. 첫 만남 직후부터 사귀는 사이까지, 지금 건넬 만한 첫마디도 골라 보세요.',
    sample: '첫 만남 뒤에 보낼 문자', image: 'cast/lute',
  },
  move: {
    headline: ['이 집에서 더 살까,', '회사 근처로 옮길까?'],
    copy: '이동운과 금전운이 함께 좋은 달을 찾아보세요. 두 집의 비용과 통근 시간을 넣으면 한 달에 얼마나 더 쓰고 몇 시간을 아낄지 보여 드려요.',
    sample: '두 집을 비교하는 기준', example: 2,
  },
  social: {
    headline: ['또 부탁을 받았다.', '어디까지 들어줄까?'],
    copy: '대인운과 직장운을 함께 읽고 대화할 때를 골라 보세요. 도움을 청할 때, 거절할 때, 오해를 풀 때 써 볼 문장도 준비했어요.',
    sample: '관계를 지키며 거절하는 말', example: 1,
  },
  health: {
    headline: ['일정이 꽉 찬 달,', '언제 쉬어 갈까?'],
    copy: '일이 몰리는 달과 몸을 돌볼 때를 나란히 살펴보세요. 이번 주 약속과 회의 사이에 내가 지킬 수 있는 휴식 시간을 계산해 봐요.',
    sample: '회의 사이에 틈 만들기',
  },
  compatibility: {
    headline: ['얘기는 잘 통하는데,', '왜 자꾸 서운할까?'],
    copy: '두 사람의 생일로 성격, 애정, 소통, 경제, 가정의 다섯 분야를 풀어요. 서로 다르게 느끼는 순간과 그럴 때 꺼낼 질문을 만나 보세요.',
    badge: '두 사람', action: '우리 궁합 보기', sample: '둘이 다르게 느끼는 순간', image: 'pair',
  },
};

export const portrait = id => stories[id].image || editions[id].image;

// 이 축소본은 2027년판 공개 예시의 1·3·19쪽이다. 판매 연도는 별도로 정한다.
export const bookSheets = {
  cover: '/myod/book-sheet-cover.webp',
  summary: '/myod/book-sheet-summary-2027.webp',
  calendar: '/myod/book-sheet-calendar-2027.webp',
};

export function cover(p, year, lazy = true) {
  if (p.id !== 'bundle') return `<img class="print-photo" src="/myod/${portrait(p.id)}.webp" width="480" height="480" alt="" ${lazy ? 'loading="lazy"' : 'fetchpriority="high"'}>`;
  return `<div class="print-sheets" aria-hidden="true">
    <img src="${bookSheets.calendar}" width="480" height="679" alt="">
    <img src="${bookSheets.summary}" width="480" height="679" alt="">
    <div class="m-cover" data-edition="${year}">${year}</div>
  </div>`;
}
