// 비중의 우열을 가릴 수 있을 때에만 둘째 성향까지 함께 읽는다.
import { natalChoices } from '../content/natal-choices.js';

const groups = ['비겁','식상','재성','관성','인성'];
const work = [
  ['여럿이 역할을 나누는 일','결과를 직접 만든 사람에게도 결정권이 있는지 살필 만합니다.','팀 성과에서 각자의 몫이 분명해야 오래 합이 맞습니다.','팀의 약속이 분명할수록 각자 맡은 일을 자율적으로 해내기 쉽습니다.','동료와 함께 경험을 쌓고 서로 가르치는 자리에 강점이 있습니다.'],
  ['혼자 만든 초안도 동료가 실제로 써 볼 때 개선할 곳이 잘 보입니다.','직접 만들고 설명하는 일','재료와 시간을 들인 만큼 누가 값을 치를지 짚을 때 솜씨가 수입으로 이어집니다.','완성 기준이 분명한 일이면 고쳐 가는 수고가 인정받기 쉽습니다.','익힌 내용을 다른 사람도 쓸 수 있게 풀어내는 능력이 장점입니다.'],
  ['혼자 매출을 올리는 자리보다 여러 사람의 거래를 잇는 일에서 기회를 찾기 쉽습니다.','기획한 물건이 팔리는 과정까지 직접 볼 때 다음 선택이 빨라집니다.','비용과 결과를 견주는 일','예산과 납기처럼 결과에 책임지는 일을 맡을 때 실속을 챙기는 힘이 드러납니다.','값을 정하기 전 비슷한 거래와 다른 점을 찾아내는 일이 잘 맞습니다.'],
  ['팀의 의견이 엇갈릴 때 각자 맡을 범위를 정해 주는 역할이 어울립니다.','현장에서 불편한 절차를 발견하고 실제 작업 방식까지 고칠 때 보람이 큽니다.','비용을 조정할 권한도 함께 있을 때 맡은 책임을 다하기 수월합니다.','기준을 정하고 책임지는 일','새 규정을 익혀 동료의 판단을 돕거나 사례로 남기는 일이 잘 맞습니다.'],
  ['혼자 공부한 내용을 동료의 경험과 대조할 때 미처 보지 못한 예외가 눈에 들어옵니다.','자료를 익히는 데서 그치지 않고 직접 시범을 보일 때 이해가 깊어집니다.','조사한 내용을 실제 구매나 계약 판단에 쓰는 일에서 강점을 보입니다.','여러 자료 중 책임 있는 결정에 필요한 근거를 가려내는 자리가 어울립니다.','자료를 해석하고 경험을 쌓는 일'],
];

// 한 성향이 다른 성향보다 분명히 앞설 때만 생활 예를 좁힌다.
// 일과 생활은 감당할 힘, 재물은 재성의 비중, 관계는 실제 일지 충을 본다.
export function natalPractice(profile,strong) {
  const {share,spouse,wealth}=profile;
  const i=share.indexOf(Math.max(...share));
  if (share.lastIndexOf(share[i])!==i) return null;
  const conflict=spouse.rels.some(r=>r.rel==='충');
  const reserves=wealth[0]==='strong' || wealth[0]==='balanced';
  return {
    work:natalChoices.work[i][Number(strong)],
    wealth:natalChoices.wealth[i][Number(reserves && !wealth.includes('jaeda'))],
    love:natalChoices.love[i][Number(!conflict)],
    rhythm:natalChoices.rhythm[i][Number(strong)],
  };
}

export function workReading(weights,fallback) {
  const [a,b,c] = weights.map((_,i)=>i).sort((i,j)=>weights[j]-weights[i]);
  if (weights[a]===weights[b]) {
    const tied = weights.flatMap((w,i)=>w===weights[a]?[work[i][i]]:[]);
    return tied.join(', ')+'에 같은 비중이 실립니다. 한 가지 역할로 적성을 좁히기는 어렵습니다.';
  }
  if (!weights[b] || weights[b]===weights[c]) return fallback;
  return groups[a]+'의 비중이 가장 크고 '+groups[b]+'도 뒤를 잇습니다. '+work[a][b];
}

export function elementReading(weak,strong) {
  return [weak+' 기운이 가장 적고 '+strong+' 기운이 가장 많습니다.',
    '오행은 전통적인 풀이의 기준이며, 이 차이로 건강 상태를 판단하지 않습니다.'];
}

// 재성의 양으로 재산을 단정하지 않는다. 재성 외에 두드러진 십성이 무엇인지 따로 본다.
const moneyHabits = {
  0:['같이 시작하면 참여하는 사람이 늘수록 누가 얼마를 부담할지 흐려지기 쉽습니다. 공동 비용과 각자 원하는 지출을 가려 두세요.',
    '사람을 모으는 힘이 거래로 이어지기 쉽습니다. 거래 상대를 잇는 몫을 일한 시간과 따로 쳐 주는 일이 어울립니다.'],
  1:['만드는 데 마음이 가면 손이 많이 가는 대목을 대수롭지 않게 여깁니다. 한 번 더 손볼 때 드는 품까지 적어 두세요.',
    '솜씨를 펼치고 대가를 받는 과정이 가까이 있습니다. 맡은 일 가운데 다시 찾는 사람이 많은 것을 주된 일감으로 삼을 만합니다.'],
  3:['책임을 먼저 받아들이는 편이라면 남의 사정을 수습하는 데 내 돈이 드는 일부터 경계할 필요가 있습니다.',
    '맡은 일을 마쳤을 때 대가가 분명할수록 의욕이 납니다. 큰 일은 마친 부분부터 정산할 수 있게 나누는 편이 알맞습니다.'],
  4:['공부에 들이는 돈은 당장 쓰지 않을 자료까지 사는 데서 커지기 쉽습니다. 앞서 마련한 것부터 끝까지 써 보세요.',
    '자료를 비교해 값을 매기는 데 강점이 있습니다. 비싸게 샀어도 오래 쓰는 물건과 자주 바꾸는 물건의 한 해 비용을 견주어 보세요.'],
};
export function wealthReading(profile,practice) {
  const [kind,...conditions]=profile.wealth;
  const start={none:'재성의 자취가 옅습니다.',weak:'재성의 비중이 작은 편입니다.',
    balanced:'재성은 한쪽으로 치우치지 않은 편입니다.',strong:'재성에 무게가 실려 있습니다.'}[kind];
  const other=profile.share.map((score,i)=>({score,i})).filter(row=>row.i!==2).sort((a,b)=>b.score-a.score);
  const [{i,score}]=other;
  const partner=score>other[1].score ? groups[i]+'의 비중이 재성을 뺀 네 성향 중 가장 큽니다. '+
    (practice ?? moneyHabits[i][Number(kind==='strong'||kind==='balanced')]) : '재성을 제외한 성향들이 공동으로 앞서므로 돈을 다루는 방식을 하나로 좁히기 어렵습니다.';
  const care=conditions.includes('jaeda') ? '재다신약으로 봅니다. 자금이 커져도 혼자 관리할 수 있는 범위를 넘기면 정산부터 밀리기 쉽습니다.'
    : conditions.includes('gunjeop') ? '비겁에 비해 재성이 약한 군겁쟁재입니다. 여럿이 이룬 성과라면 분배 기준을 처음부터 밝혀 두세요.'
      : conditions.includes('sikjae') && i!==1 ? '식상생재의 흐름도 있습니다. 손에 익은 솜씨로 첫 주문을 받는다면, 한 번에 마칠 분량과 받을 값을 미리 정해 두세요.' : '';
  return [start+' '+partner,care,score===other[1].score && practice].filter(Boolean);
}

const partnership = {
  year:['서로의 집안 관습이 다를수록 명절을 어디서 어떻게 보낼지 먼저 맞춰 두는 편이 좋습니다.',
    '오래된 인연을 함께 만나는 일이 가까워질 계기가 됩니다. 두 사람이 낯익은 곳을 번갈아 찾아보세요.'],
  month:['바쁜 시기에 일과 두 사람의 약속이 맞물리기 쉽습니다. 평일에도 함께 지킬 짧은 시간을 두세요.',
    '서로의 일과를 알수록 마음을 헤아리기 수월합니다. 하루 중 연락을 반기는 때부터 살펴보세요.'],
  hour:['앞날을 그리는 방식이 다르면 같은 약속을 달리 받아들일 수 있습니다. 지금 정할 일과 나중에 정할 일을 나누세요.',
    '둘이 함께한 일이 오래가는 편입니다. 평일에 쉬는 시간이 겹친다면 그때 함께 산책하는 것도 좋습니다.'],
};
export function partnershipReading(relations) {
  return relations.filter(({rel,pos})=>['합','충'].includes(rel)&&partnership[pos])
    .map(({rel,pos})=>'일지와 '+({year:'연지',month:'월지',hour:'시지'})[pos]+'의 '+rel+'입니다. '+partnership[pos][Number(rel==='합')]);
}
