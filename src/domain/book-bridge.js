// 토정비결의 원문 주제와 양력 월의 실제 강·약점을 대조한다.
// 열두 달의 괘 자체나 두 자료의 점수는 바꾸지 않는다.
export const topics = {
  '재물':'money', '손실':'money', '가정·인연':'love', '건강':'health',
  '말·다툼':'social', '도와주는 사람':'social', '일·성취':'career', '이동·여행':'move',
};

// 같은 주제를 가리켜도 두 풀이의 방향이 다르면 따로 읽는다.
const align = {
  career:['인정을 받을 기회입니다. 가장 공들인 일을 마무리해 보일 만합니다.','맡은 일의 끝이 늦어지기 쉽습니다. 다른 사람이 기다리는 일부터 매듭짓는 편이 낫습니다.','일할 기회가 늘어도 마무리할 여력이 관건입니다. 새 역할의 시작일을 조율해 보세요.'],
  money:['지난번 거래에서 밀린 대가를 받는 데 마음을 써 볼 때입니다.','생활비와 목돈이 함께 나가기 쉬우니 큰 지출의 시기를 나누는 편이 낫습니다.','돈이 들어오는 날과 필요한 날이 다를 수 있습니다. 먼저 쓸 돈부터 남겨 두세요.'],
  love:['둘이 바라던 일을 함께 시작하기 좋습니다. 오래 미룬 약속부터 잡아 보세요.','가까운 사이일수록 당연하게 여긴 일을 놓치기 쉽습니다. 가족 행사에서 서로 맡을 일을 살펴보세요.','보고 싶은 마음과 시간을 낼 형편이 어긋나기 쉽습니다. 멀리 떠나기보다 함께할 저녁을 비워 보세요.'],
  health:['쉬는 시간을 되찾기 좋습니다. 한동안 뜸했던 가벼운 취미를 이어갈 만합니다.','한 일이 끝나자마자 다음 일을 맡으면 쉴 틈이 줄어듭니다. 이동 뒤에는 여유를 두세요.','한가한 날에 미뤄 둔 집안일을 몰아서 하면 다시 바빠지기 쉽습니다.'],
  social:['중간에서 도와줄 인연이 따릅니다. 양쪽 사정을 아는 이에게 소개를 부탁해 볼 만합니다.','전해 들은 말을 덧붙이면 오해가 커지기 쉽습니다. 당사자가 맡겠다고 한 일만 전하세요.','사람을 만나는 일과 그 자리에서 약속을 정하는 일은 별개입니다. 부탁의 범위를 먼저 살피세요.'],
  move:['멀리 갈 일이 있다면 평소 보기 힘든 사람과의 약속도 잡아 보세요.','서로 먼 두 곳을 오가는 일정은 한쪽이 늦어지면 따라 밀리기 쉽습니다.','가고 싶은 곳이 늘어도 돌아오는 길이 부담이 되기 쉽습니다. 귀가편부터 살펴보세요.'],
};

export function sharedTopic(cats, themes, lunarTone, used) {
  for (const theme of themes) {
    const topic = theme.replace(/과 /,'·');
    const key = topics[topic];
    if (!key) continue;
    const field = cats.find(x=>x.key===key);
    if (!field || (field.score<60 && field.score>=50)) continue;
    const strong = field.score>=60;
    const warning = lunarTone==='low' || theme==='손실' || topic==='말·다툼';
    const same = strong ? lunarTone==='good' && !warning : warning;
    if (!same && lunarTone==='mid' && !warning) continue;
    const advice=align[key][same ? (strong?0:1) : 2];
    if (used.has(advice)) continue;
    used.add(advice);
    return '토정비결의 '+topic+' 대목을 양력 '+field.name+'('+field.score+'점)과 함께 보면 '+advice;
  }
  return '';
}
