import { myodVoice } from './myod-daily.js';

// 기존 행동 원고의 의미를 보존하고 주간 기준으로 시점과 어미만 바꾼다.
const endings = Object.entries({
  '손을 드세요': '손을 들어 봐', '챙겨 드세요': '챙겨 먹어',
  하세요: '해 봐', 내세요: '내 봐', 잡으세요: '잡아 봐', 알리세요: '알려 줘',
  주세요: '줘', 보세요: '봐', 두세요: '둬', 세우세요: '세워 봐', 내리세요: '내려 봐',
  마세요: '마', 챙기세요: '챙겨', 사세요: '사 봐', 지키세요: '지켜', 미루세요: '미뤄 봐',
  쓰세요: '써 봐', 가세요: '가 봐', 삼으세요: '삼아 봐', 다녀오세요: '다녀와 봐',
  움직이세요: '움직여 봐', 줄이세요: '줄여 봐', 앞당기세요: '앞당겨 봐',
  다니세요: '다녀', 고르세요: '골라 봐', 마시세요: '마셔', 내려놓으세요: '내려놔',
  넣으세요: '넣어 봐', 주무세요: '자 봐', 쉬세요: '쉬어', 나누세요: '나눠 봐',
  맡기세요: '맡겨 봐', 채우세요: '채워 봐', 아끼세요: '아껴', 만드세요: '만들어 봐',
  다지세요: '다져 봐', 괜찮습니다: '괜찮아', 일입니다: '일이야',
});

function advice(action, rhythm) {
  if (action === '함께 일하는 사람에게 먼저 진행 상황을 공유하세요.') {
    const when = rhythm.kind !== 'steady' && rhythm.best.length === 1 ? rhythm.best[0].label + '요일엔' : '이번 주엔';
    return when + ' 동료에게 지금까지 해 놓은 일을 먼저 보여 줘. 아직 초안이라도 같이 보면 다음에 뭘 더 해 볼지 얘기하기 편하거든.';
  }
  const week = action.replaceAll('오늘은', '이번 주엔').replaceAll('오늘', '이번 주');
  const pair = endings.find(([suffix]) => week.endsWith(suffix + '.'));
  return pair ? week.slice(0, -pair[0].length - 1) + pair[1] + '.' : myodVoice(week);
}

const names = days => days.map(day => day.label + '요일').join('·');
function timing({ high, low, best, quiet, kind }, cat) {
  if (high === low) return `이번 주는 매일 ${high}점으로 같아.`;
  const trend = {
    rising: '금~일 평균이 월~수보다 높아.',
    falling: '월~수 평균이 금~일보다 높아.',
    mixed: '주초와 주말의 평균은 비슷해도 요일별로 차이가 있어.',
    steady: '요일별 점수 차이는 크지 않아.',
  };
  const top = names(best), bottom = names(quiet);
  if (cat === 'money' || cat === 'health') return `가장 낮은 날은 ${bottom}(${low}점), 가장 높은 날은 ${top}(${high}점)이야. ${trend[kind]}`;
  if (cat === 'love' || cat === 'social') return `${trend[kind]} 최고점은 ${top} ${high}점, 최저점은 ${bottom} ${low}점이야.`;
  return `${trend[kind]} ${top}은 ${high}점으로 가장 높고, ${bottom}은 ${low}점으로 가장 낮아.`;
}

export function myodWeekText({ conclusion, reason, action }, rhythm, cat) {
  const basis = reason
    ? reason.split(/(?<=[.!?])\s+/).map(myodVoice).join(' ')
    : '이번 주 점수를 한 가지 기운만으로 설명하긴 어려워.';
  return [conclusion.replace(/한 주입니다\.$/, '한 주야.'), basis, timing(rhythm, cat), advice(action, rhythm)].filter(Boolean).join(' ');
}
