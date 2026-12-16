import test from 'node:test';
import assert from 'node:assert/strict';
import { sentences, overlap, sharedFragment, calendarOnly } from '../scripts/reading-overlap.mjs';

test('요일과 날짜만 바뀐 문장은 별도 집계하고 반대 판단을 합치지 않는다',()=>{
  const a=sentences('토요일에 특히 역마 덕분에 움직이기 좋아. 3~7일은 여유가 있어.');
  assert.ok(calendarOnly(sentences('화요일에 특히 역마 덕분에 움직이기 좋아.'),a));
  assert.ok(calendarOnly(sentences('5~9일은 여유가 있어.'),a));
  assert.ok(!calendarOnly(a,a));
  assert.ok(!calendarOnly(sentences('5~9일은 여유가 없어.'),a));
});

test('부분 복사와 의미 반복을 분리하고 반대 의미는 보존한다', () => {
  const scan = (a,b) => overlap(sentences(a), sentences(b));
  const original = sentences('식신(재능)의 기운이 들어와 재능과 기술이 수입으로 이어질 수 있어.');
  const combined = sentences('돈이 나가기 쉽지만, 식신(재능) 덕분에 재능과 기술이 수입으로 이어질 수 있어.');
  assert.equal(overlap(combined,original).exact,false);
  assert.ok(sharedFragment(combined,original));
  assert.equal(scan('첫 문장. 지출이 커져.', '다른 얘기야. 지출이 커져!').exact,true);
  assert.deepEqual(scan('혼자만의 시간으로 기운을 채워 봐.', '혼자 쉬는 시간도 챙겨.'),{exact:false,intent:true});
  assert.equal(scan('편관(압박)의 영향으로 일이 늘어.', '편관(압박) 기운이 깃들어 일이 늘어.').intent,true);
  assert.equal(scan('3월엔 돈을 빌려 줘.', '4월엔 돈을 빌려 줘.').intent,true);
  assert.equal(scan('돈을 빌려 줘.', '돈을 빌려 주지 마.').intent,false);
});
