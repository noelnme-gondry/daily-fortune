import { tr } from '../i18n/runtime.js';

// 출생연도의 간지와 점수는 그대로 두고 생활 예시만 연령에 맞춘다.
export const nextStepEn = {
  비견: 'On a shared project, agree on which decisions each person can make on their own.',
  겁재: 'Before sharing expenses, agree who will cover each item and what happens if the plan changes.',
  식신: 'A skill you have practised for years may be just what a beginner wants to learn.',
  상관: 'When proposing a change, show the problem you ran into and how the new approach helps.',
  편재: 'An introduction through a new group may give you a chance to try a small collaboration.',
  정재: 'Review a recurring expense and see whether it still earns its place in your budget.',
  편관: 'For a demanding commitment, agree on a first milestone and when to ask for help.',
  정관: 'People who know your track record may ask you to take on a wider role.',
  편인: 'A new source may shed light on a question you have been carrying for a while.',
  정인: 'A second reader with experience can help you spot a condition you missed in a document.',
};

const youngEn = {
  비견: 'Sharing a task with a friend can reveal what you are ready to do on your own.',
  겁재: 'A close game may make it hard to wait your turn.',
  식신: 'A favourite game can help you discover a new skill.',
  상관: 'When you have an idea for a group activity, make room for a friend’s idea too.',
  편재: 'A new group might introduce you to a hobby you have never tried.',
  정재: 'Adding a little to a collection each week can make progress easier to see.',
  편관: 'A difficult assignment is a good reason to ask someone to show you the first step.',
  정관: 'Following through on a promise can help a friend feel they can count on you.',
  편인: 'A question about something you notice on a walk could lead you to a new favourite book.',
  정인: 'Talking through a new idea with a trusted adult may help it stick.',
};

const earlyYears = {
  비견: ['아이의 손짓을 따라 한 다음 아이가 다시 반응할 때까지 기다려 주세요.', 'Copy a gesture your child makes, then pause to give them a turn.'],
  겁재: ['차례를 기다리기 어려워하면 공을 한 번씩 주고받으며 짧게 시작하세요.', 'Try taking short turns rolling a ball back and forth.'],
  식신: ['아이가 좋아하는 소리를 함께 흉내 내며 어떤 리듬에 웃는지 살펴보세요.', 'Echo a favourite sound and notice which rhythms bring a smile.'],
  상관: ['장난감을 색다르게 가지고 놀 때는 아이의 방식을 먼저 지켜보세요.', 'Watch how your child uses a familiar toy in a new way.'],
  편재: ['낯선 모임에서는 익숙한 사람 곁에서 천천히 둘러볼 시간을 주세요.', 'At a new gathering, give your child time to look around beside a familiar face.'],
  정재: ['놀이를 마칠 때마다 같은 노래를 들려주면 다음 순서를 알아차리기 쉬워요.', 'A familiar song at the end of play can signal what comes next.'],
  편관: ['낯선 놀이가 어려워 보이면 첫 동작만 천천히 보여 주세요.', 'If a new game feels difficult, demonstrate just the first move.'],
  정관: ['외출 전 같은 순서로 준비하며 아이가 먼저 알아보는 물건을 살펴보세요.', 'Before going out, follow a familiar routine and watch what your child recognises first.'],
  편인: ['아이가 오래 바라보는 그림에 머물러 함께 이야기를 만들어 보세요.', 'Linger on a picture that holds your child’s attention and tell a story together.'],
  정인: ['산책길에 아이가 가리키는 것의 이름을 천천히 들려주세요.', 'On a walk, name the things that catch your child’s eye.'],
};

export function youngYearText(age, key, korean) {
  if (age < 6) return tr('보호자와 함께 읽는 놀이 예시입니다. ', 'For caregivers to try during play. ') + tr(...earlyYears[key]);
  const prompt = age < 13
    ? tr('가족과 오늘 가장 재미있었던 순간을 이야기해 보세요.', 'Tell someone at home about the best part of your day.')
    : tr('친구와 생각이 다를 때는 서로 원하는 걸 한 가지씩 말해 보세요.', 'When friends disagree, give each person a chance to say what matters to them.');
  return tr(korean, youngEn[key]) + ' ' + prompt;
}

// 같은 달의 점수 흐름을 아이와 보호자가 함께 읽을 수 있는 장면에 연결한다.
const familyMonths = [
  ['하루를 시작할 때 함께 듣고 싶은 노래를 정해 보세요.', 'Pick a song together for the start of the day.'],
  ['익숙한 그림이나 사진에서 지난번에 못 본 표정을 함께 찾아보세요.', 'Look for an expression you missed in a familiar photo.'],
  ['새로운 곳에 갈 때는 누가 함께 갈지 미리 이야기해 보세요.', 'Before visiting a new place, talk about who will be there.'],
  ['산책길에 지난번과 달라진 색이나 소리를 함께 찾아보세요.', 'On a walk together, look for a colour or sound that has changed.'],
  ['놀이를 정할 때 한 번씩 번갈아 의견을 내 보세요.', 'Take turns choosing a game to play together.'],
  ['가족이 서로 도와준 순간을 떠올리고 고마움을 표현해 보세요.', 'Remember a time someone at home helped and find a way to say thanks.'],
  ['바깥 활동 사이에 조용히 쉴 곳을 함께 정해 두세요.', 'Choose a quiet spot for breaks between outdoor activities.'],
  ['함께 보낸 하루를 그림이나 사진 한 장으로 남겨 보세요.', 'Capture a day together in a drawing or a photo.'],
  ['자주 쓰는 물건 하나를 함께 찾기 쉬운 곳에 두세요.', 'Give a favourite item a regular spot everyone can find.'],
  ['이야기 속 인물의 표정을 보며 어떤 기분일지 함께 짐작해 보세요.', 'Look at a character’s expression and imagine how they feel.'],
  ['낯선 활동을 시작하기 전에 익숙한 놀이로 몸과 마음을 풀어 보세요.', 'Start with a familiar game before trying a new activity.'],
  ['올해 함께 웃었던 순간을 떠올리며 다시 해 보고 싶은 일을 정해 보세요.', 'Recall a moment that made you laugh together and choose something to try again.'],
];

// 같은 띠의 두 미성년 연생은 12년 차이가 난다. 청소년은 스스로 정할 수 있는 생활 장면으로 읽는다.
const teenMonths = [
  ['새해에 시도할 취미를 정하고 첫날 필요한 준비물을 적어 보세요.', 'Pick a hobby for the new year and list what you need for the first day.'],
  ['친구와 약속을 잡을 때 서로 편한 시간대를 먼저 물어보세요.', 'Ask a friend when they are free before suggesting a day to meet.'],
  ['새 모임에서 만난 사람에게 어떤 활동을 좋아하는지 물어보세요.', 'Ask someone new in your group what they enjoy doing.'],
  ['모둠 과제를 시작할 때 잘하는 일과 배워 보고 싶은 일을 하나씩 나눠 보세요.', 'For a group project, name one thing you can do and one you want to learn.'],
  ['가족과 하루를 보낼 계획이라면 직접 가 보고 싶은 곳을 제안해 보세요.', 'Suggest a place you would like to explore on a family day out.'],
  ['어려웠던 수업 내용을 친구와 서로 설명해 보세요.', 'Take turns explaining a tricky part of a lesson to a friend.'],
  ['약속이 몰린 날에는 혼자 쉴 시간도 일정에 남겨 두세요.', 'On a busy day with friends, leave some time to yourself.'],
  ['혼자 해 본 활동 중 재미있었던 것을 친구에게 소개해 보세요.', 'Show a friend an activity you enjoyed trying on your own.'],
  ['공부할 때 자꾸 신경 쓰이는 물건을 잠시 눈에 띄지 않는 곳에 두세요.', 'Move one distracting item out of sight while you study.'],
  ['친구의 짧은 답장이 마음에 걸린다면 무슨 뜻인지 차분히 물어보세요.', 'If a short message from a friend bothers you, ask what they meant.'],
  ['혼자 풀기 어려운 문제는 어디까지 해 봤는지 적고 선생님에게 질문해 보세요.', 'Show a teacher what you tried and point out where you got stuck.'],
  ['올해 처음 해낸 일 하나를 떠올리고 누가 도와줬는지 적어 보세요.', 'Recall something you managed for the first time this year and who helped you.'],
];

export function youngMonthText(month, band, age) {
  const opening = age >= 12 ? {
    low: tr('버겁게 느끼는 일이 있다면 한 번에 하나씩 해도 괜찮아요.', 'It is fine to tackle a difficult task one step at a time.'),
    mid: tr('평소와 조금 다른 방법으로 해결책을 찾아보세요.', 'Try a different approach to a familiar problem.'),
    good: tr('친구와 생각을 주고받으면 내 의견도 더 또렷해질 수 있어요.', 'A conversation with a friend can clarify your own ideas.'),
    high: tr('평소 궁금했던 일을 직접 해 볼 기회를 찾아보세요.', 'Look for a chance to try something you have been curious about.'),
  } : {
    low: tr('일정을 가볍게 잡고 편안함을 먼저 살펴주세요.', 'Keep plans light and make comfort a priority.'),
    mid: tr('익숙한 일과 안에서 작은 변화를 시도하기 좋아요.', 'Try a small change within a familiar routine.'),
    good: tr('가까운 사람과 함께할 때 즐거움이 커지기 쉬워요.', 'A shared activity can be especially rewarding.'),
    high: tr('새로운 관심사를 함께 넓혀 보기 좋은 흐름이에요.', 'It may be a good time to explore a new interest together.'),
  };
  const examples = age < 12 ? familyMonths : teenMonths;
  return opening[band] + ' ' + tr(...examples[month - 1]);
}
