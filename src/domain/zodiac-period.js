import { READING_ACTIONS } from '../content/reading-actions.js';
import { ZODIAC_MONTH } from '../content/zodiac-outlook.js';
import { periodChoices } from './period-practice.js';

// Interleave the practices for each scene so adjacent slots see different
// situations. Only pair a practice with its own scene, never another topic.
// The same social theme may surface for several signs in a month.
// Keep the situation specific to the practice (reply vs request vs boundary).
const socialScenes = {
  request: ['부탁하기 망설였던 일에 의외로 반가운 답이 돌아올 수 있어요.', '누구에게 어디까지 부탁할지 정하는 데 시간이 걸릴 수 있어요.'],
  roles: ['혼자 할 땐 더디던 일도 여럿이 나누면 금방 끝나겠어요.', '다 같이 하기로 한 일이 어느새 내 몫이 되기 쉬워요.'],
  reply: ['오랜만에 건넨 짧은 안부가 긴 대화로 이어질 수 있어요.', '무심코 보낸 답장이 마음과 다르게 읽힐 수 있어요.'],
  credit: ['함께 애쓴 사람을 알아봐 주는 한마디에 사이가 가까워져요.', '애쓴 만큼 알아주지 않는다는 아쉬움이 남기 쉬워요.'],
  agreement: ['생각이 달랐던 사람과도 서로 양보할 지점을 찾을 수 있어요.', '같은 대화를 하고도 서로 다르게 기억하는 대목이 있을 수 있어요.'],
  boundary: ['서로 편한 거리를 솔직하게 얘기할 수 있는 달이에요.', '상대에게 맞추다 보면 정작 내 일정에 여유가 없어질 수 있어요.'],
};
// A second practice should answer a different decision within the same topic.
const decisions = {
  ...socialScenes,
  brief:['짧은 보고에서 다음 일을 맡아 달라는 제안이 올 수 있어요.','설명이 길어지면 정작 필요한 답을 놓치기 쉬워요.'],
  handoff:['맡은 일을 넘겨줄 때 서로의 강점이 드러나요.','사람이 바뀌는 사이에 끝내지 못한 일이 남기 쉬워요.'],
  draft:['초안에 붙은 질문에서 더 좋은 방향이 보여요.','처음부터 완성하려다 의견을 들을 기회를 놓칠 수 있어요.'],
  priority:['순서를 바꾼 것만으로도 밀린 일이 풀려요.','급한 부탁 때문에 중요한 일에 쓸 시간이 줄어들 수 있어요.'],
  record:['남겨 둔 기록이 실력을 보여 주는 자료가 돼요.','어디까지 해 뒀는지 다시 찾느라 시간을 쓸 수 있어요.'],
  scope:['맡고 싶은 일을 직접 고를 여지가 생겨요.','처음 얘기한 것보다 할 일이 늘기 쉬워요.'],
  recurring:['고정 지출을 줄일 기회가 보여요.','작은 금액이라 잊고 있던 비용이 쌓일 수 있어요.'],
  comparison:['비용이 비슷해도 더 오래 쓸 만한 쪽이 눈에 들어와요.','처음 보인 가격과 실제로 낼 돈이 다를 수 있어요.'],
  shared:['함께 쓰면 각자 부담이 줄어드는 일이 있어요.','함께 쓴 돈 때문에 서로의 기억이 엇갈릴 수 있어요.'],
  receipt:['정산이 마무리돼 다음 계획을 세우기 수월해요.','받을 돈과 먼저 내야 할 돈의 순서가 바뀔 수 있어요.'],
  budget:['큰 지출을 마친 뒤에도 여유가 조금 남겠어요.','여러 약속에 드는 돈이 한꺼번에 나갈 수 있어요.'],
  value:['시간을 들인 만큼 대가를 의논하기 좋아요.','당연히 해 주던 일에 생각보다 품이 많이 들어요.'],
  invitation:['먼저 꺼낸 약속에 반가운 대답이 돌아와요.','보고 싶은 마음에 일정을 서두르기 쉬워요.'],
  listening:['기다려 준 만큼 솔직한 마음을 들을 수 있어요.','답을 찾느라 상대가 속상했던 이유를 놓치기 쉬워요.'],
  promise:['작은 약속을 지킨 일이 믿음으로 이어져요.','가볍게 한 말을 한쪽만 약속으로 기억할 수 있어요.'],
  thanks:['평소 고마웠던 일을 꺼내니 어색함이 풀려요.','말하지 않아도 알 거라고 여긴 마음이 잘 전해지지 않아요.'],
  space:['각자 하고 싶은 일을 즐긴 뒤 이야깃거리가 늘어요.','혼자 쉬고 싶은 시간을 거절로 받아들이기 쉬워요.'],
  plans:['같이 해 보고 싶은 일이 하나 더 생겨요.','서로 기대한 데이트가 달라 조율이 필요해요.'],
  route:['다른 길을 택하니 돌아오는 길이 한결 편해져요.','길이 익숙해도 갈림길에서 잠깐 헤맬 수 있어요.'],
  booking:['취소된 자리를 운 좋게 잡을 수 있어요.','예약 변경에 예상보다 제약이 많을 수 있어요.'],
  buffer:['여유 있게 출발한 덕에 뜻밖의 곳에 들를 틈이 나요.','이동이 길어지면 다음 약속까지 빠듯해져요.'],
  meeting:['함께 움직일 사람이 생겨 길이 한결 가벼워요.','같은 장소도 출발하는 곳에 따라 다르게 찾기 쉬워요.'],
  packing:['챙기는 짐이 줄어 움직이기 편해요.','자주 쓰는 물건을 마지막 장소에 두고 오기 쉬워요.'],
  visit:['직접 둘러본 뒤 마음에 드는 곳이 생겨요.','도착하고 나서야 이용 시간이 달라진 걸 알 수 있어요.'],
  rest:['중간에 짧게 쉬어도 다시 집중하기 수월해요.','정신없이 움직이다 쉴 때를 놓치기 쉬워요.'],
  sleep:['잠들기 전 여유가 다음 날까지 이어져요.','늦은 일정 탓에 잠들 시간이 밀리기 쉬워요.'],
  meal:['식사에 시간을 들일 여유가 생겨요.','바쁜 시간과 끼니가 겹쳐 식사를 서두르기 쉬워요.'],
  pace:['익숙한 운동을 다시 시작하기 좋은 흐름이에요.','함께 움직이는 사람에게 맞추다 지치기 쉬워요.'],
  desk:['오래 머무는 자리를 손보면 몸이 한결 편해요.','한 자세로 오래 있다가 뒤늦게 피로를 느낄 수 있어요.'],
  unwind:['좋아하는 일에 빠지면 머릿속이 가벼워져요.','쉬는 동안에도 끝내지 못한 일이 생각날 수 있어요.'],
  question:['짚어 물어본 부분이 이해의 열쇠가 돼요.','무엇이 궁금한지 말로 정리하는 데 시간이 걸려요.'],
  practice:['익힌 방법을 낯선 문제에도 적용하기 좋아요.','답을 알고 나서야 풀이 과정이 떠오르기 쉬워요.'],
  review:['놓쳤던 실수의 공통점이 눈에 보여요.','비슷한 내용을 헷갈려 같은 곳에서 막힐 수 있어요.'],
  explain:['직접 설명하면서 개념 사이의 연결이 보여요.','이해한 것을 말로 옮기다 빈틈을 발견할 수 있어요.'],
  routine:['정해 둔 시간에 꾸준히 진도가 나가요.','처음 정한 분량이 갈수록 버거울 수 있어요.'],
  source:['찾아본 자료에서 필요한 근거가 보여요.','자료마다 설명이 달라 갈피를 잡기 어려워요.'],
};
const extra = {
  career:['밀린 답을 받으면 뒤로 미뤘던 일을 다시 시작할 수 있어요.','답을 기다리느라 다음 일까지 밀릴 수 있어요.','상대의 답 없이 진행할 수 있는 부분부터 표시해 두세요.'],
  money:['미리 세운 계획보다 적은 비용으로 마칠 수 있어요.','생각지 못한 곳에 돈이 들면 원래 계획을 줄여야 할 수 있어요.','먼저 낼 돈과 시기를 미뤄도 되는 돈을 나눠 보세요.'],
  love:['말이 없어도 편한 시간을 함께 보내기 좋아요.','답장이 늦을 때 혼자 이유를 짐작하기 쉬워요.','바쁜 시간에는 언제 다시 연락하면 좋을지 서로 정해 보세요.'],
  health:['끼니 사이에 여유가 생겨 천천히 움직이기 좋아요.','바로 다음 일정으로 넘어가면 피로가 오래갈 수 있어요.','식사 뒤에는 바로 일어나야 하는 일정 대신 쉴 틈을 남겨 두세요.'],
};
const editions = new Map();
function catalogue(key, favorable) {
  const name = key + Number(favorable);
  if (!editions.has(name)) {
    const groups = READING_ACTIONS[key].map(row => {
      let scene = row[favorable ? 3 : 4][0];
      if (key === 'money' && row[0] === 'receipt' && !favorable) {
        scene = '기다리던 정산이 늦어지면 쓸 돈의 순서도 달라질 수 있어요.';
      }
      if (key==='career' && row[0]==='brief' && !favorable)
        scene='설명할 내용이 많을수록 정작 필요한 답을 얻기까지 시간이 걸릴 수 있어요.';
      if (key==='social' && row[0]==='reply' && !favorable)
        scene='짧은 연락일수록 서로 질문의 뜻을 다르게 받아들이기 쉬워요.';
      return periodChoices(key + '-' + row[0]).map(([practice], i) => ({
        themes:row[1], scene: i % 2 ? decisions[row[0]][favorable ? 0 : 1] : scene, practice,
      }));
    });
    const rows = [];
    for (let i = 0; groups.some(g => g[i]); i++) {
      for (const group of groups) if (group[i]) rows.push(group[i]);
    }
    // A 12-sign comparison needs a distinct situation as well as a
    // different action. Keep each pair intact when interleaving topics.
    const unique=[], rest=[];
    const seen=new Set();
    for (const row of rows) {
      (seen.has(row.scene) ? rest : unique).push(row);
      seen.add(row.scene);
    }
    if (extra[key]) unique.push({scene:extra[key][favorable?0:1],practice:extra[key][2]});
    if (key==='health') {
      unique.push({themes:['duty'],scene:decisions.rest[favorable?0:1],practice:'평소 무리하기 쉬운 일정 뒤에는 약속을 비워 두고 쉴 시간을 먼저 잡아 보세요.'},
        {scene:decisions.sleep[favorable?0:1],practice:'잠들기 직전까지 하던 일 하나를 저녁 식사 전으로 옮겨 보세요.'},
        {scene:decisions.pace[favorable?0:1],practice:'함께 움직일 때 잠깐 쉬어 갈 지점을 미리 정해 보세요.'});
    }
    editions.set(name, [...unique,...rest]);
  }
  return editions.get(name);
}

// Allocate the whole comparison set before returning any one reading.
// Only the two uniqueness ledgers, never a sign/month number, break ties.
export function monthStory(key,label,score,{relation,element,cohort},earlier,peers) {
  const rows=catalogue(key,score>=60);
  const weight=({themes=[]})=>Number(themes.includes(relation))*4+
    Number(themes.includes(cohort))*2+Number(themes.includes(element));
  let best=-1,chosen;
  for (const row of rows) {
    const text=label+' · '+row.scene+' '+row.practice;
    if (earlier.has(text) || peers.has(text)) continue;
    if (peers.has(row.scene) || peers.has(row.practice)) continue;
    const value=weight(row);
    if (value>best) { best=value; chosen=text; }
  }
  const text=chosen ?? ZODIAC_MONTH[key][score>=60?0:1];
  earlier.add(text);
  peers.add(text);
  if (chosen) {
    const row=rows.find(r=>label+' · '+r.scene+' '+r.practice===text);
    peers.add(row.scene);
    peers.add(row.practice);
  }
  return text;
}

// The caller owns one ledger per comparison set. Filter duplicates
// before choosing the closest relation. No year, sign or cohort ordinal.
export function periodTip(key,score,basis,withScene=false,used=new Set()) {
  const rows=catalogue(key,score>=60);
  const fit=({themes=[]})=>Number(themes.includes(basis.relation))*4+
    Number(themes.includes(basis.cohort))*2+Number(themes.includes(basis.element));
  const text=r=>withScene?r.scene+' '+r.practice:r.practice;
  const available=rows.filter(row=>!used.has(text(row)));
  const fresh=available.filter(row=>!used.has(row.scene) && !used.has(row.practice));
  const choice=(fresh.length?fresh:available).sort((a,b)=>fit(b)-fit(a))[0];
  if (!choice) throw Error('No eligible annual example: '+key);
  used.add(text(choice));
  if (withScene) { used.add(choice.scene);used.add(choice.practice); }
  return text(choice);
}
