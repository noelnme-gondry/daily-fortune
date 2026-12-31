import { DAY_MASTER } from '../content/book-text.js';

// In natalProfile.share order: 비겁, 식상, 재성, 관성, 인성.
// Read the day stem through a situation in which the leading group shows up.
const scenes = [
  '동료들 사이에서 의견이 갈릴 때', '새로운 생각을 다른 사람에게 보여 줄 때',
  '한정된 시간과 돈으로 성과를 내야 할 때', '누군가 책임지고 결정을 내려야 할 때',
  '낯선 내용을 배워야 할 때',
];
const nature = [
  '먼저 방향을 정하고 맨 앞에서 길을 여는 편입니다',
  '주변 반응에 맞춰 방법을 바꿔 가면서도 처음 마음먹은 일은 끝까지 해냅니다',
  '마음에 든 점을 바로 표현해 주변 사람까지 들뜨게 합니다',
  '남들이 지나친 작은 부분에 오래 마음을 쏟습니다',
  '쉽게 흔들리지 않고 처음 약속한 일을 묵묵히 이어 갑니다',
  '당장 손볼 수 있는 작은 일부터 꼼꼼히 챙깁니다',
  '옳다고 판단한 쪽을 분명하게 밝히고 어려운 순간에도 그 결정을 지킵니다',
  '작은 차이까지 가려내고 스스로 세운 기준에 맞을 때까지 다듬습니다',
  '여러 사람의 이야기를 두루 듣고 막힌 곳을 돌아갈 길을 찾아냅니다',
  '사람들의 표정과 말투를 읽고 조용히 해결의 실마리를 건넵니다',
];
const style = [
  '스스로 방향을 정하는 힘에', '생각을 밖으로 꺼내 보이는 힘에', '실속을 따지는 감각에',
  '맡은 일을 끝까지 책임지는 마음에', '배경을 깊이 이해하려는 마음에',
];
const complement = [
  '자기 주관도 뚜렷해서', '표현력까지 더해져', '결과를 내다보는 눈도 있어서',
  '약속과 기준을 중시하는 성향이 더해져', '차분히 자료를 살피는 습관이 더해져',
];
const example = [
  '남들이 망설이던 일을 시작할 때 자연스레 앞장서게 됩니다',
  '함께하는 사람마다 잘하는 일을 찾아 연결해 줍니다',
  '혼자만 알고 있던 좋은 기회를 여럿과 나누곤 합니다',
  '한 사람에게 꼭 필요한 도움을 제때 건네는 데 강합니다',
  '오랫동안 같은 일을 믿고 부탁하는 사람이 생깁니다',
  '겉으로는 잘 보이지 않던 불편을 찾아 하나씩 고쳐 갑니다',
  '급한 일일수록 무엇부터 정리할지 빠르게 짚어 냅니다',
  '마지막에 한 번 더 손을 대서 일의 완성도를 끌어올립니다',
  '처음엔 따로 보이던 정보에서 공통점을 잘 찾아냅니다',
  '다른 사람이 꺼내기 망설이던 얘기도 편하게 듣는 편입니다',
];
const watch = [
  '이미 정한 방향을 바꾸기가 어렵다면', '사람마다 원하는 게 달라 조율이 길어진다면',
  '마음이 앞서 상대가 따라오기 바쁘다면', '한 가지에 빠져 주변이 잘 보이지 않는다면',
  '오래 지켜 온 방식이 더는 통하지 않는다면', '작은 일까지 챙기느라 정작 큰일이 밀린다면',
  '결론을 너무 빨리 내린 것 같다면', '조금만 더 고치고 싶어 마무리가 늦어진다면',
  '가능성이 너무 많아 한쪽을 고르기 어렵다면', '다른 사람의 마음을 살피다 내 뜻을 놓쳤다면',
];
const balance = [
  '작게 시험해 볼 수 있는 다른 방법을 하나 찾아보세요',
  '지금 가장 중요하다고 느끼는 점부터 소리 내어 말해 보세요',
  '당장 지켜야 할 일과 잠시 미뤄도 될 일을 나눠 보세요',
  '이번에 꼭 충족해야 할 조건을 한 가지만 남겨 보세요',
  '잠시 자리를 떠났다가 처음 이 일을 시작한 이유를 떠올려 보세요',
];

export function natalPortrait(profile, student = false) {
  const { dm, share, roles } = profile;
  const [first, next] = share.map((_,i)=>i).sort((a,b)=>share[b]-share[a]);
  const shared = DAY_MASTER[dm].core.split('. ')[0]+'.';
  // A tie supplies no grounds for privileging one group. A group below
  // the even five-way share is not treated as a second dominant trait.
  if (Math.abs(share[first]-share[next])<1e-8) return DAY_MASTER[dm].core;
  const opening = (student && first === 0 ? '친구들 사이에서 의견이 갈릴 때' : scenes[first])+' '+nature[dm]+'.';
  const detail = share[next]>=1/share.length ? style[first]+' '+complement[next]+' '+example[dm]+'.'
    : example[dm]+'.';
  return shared+' '+opening+' '+detail+' '+watch[dm]+' '+balance[roles.yong]+'.';
}
