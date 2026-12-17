import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyPurpose} from '../src/domain/daily-purpose.js';
import {resolveDailyResponse} from '../src/domain/myod-daily.js';
import {repeatedOpening} from '../src/domain/reading-openings.js';

const situations=[
  ['career','윗사람에게 좋은 평가를 받고, 동료와 갈등이 생기기 쉬워.','credit'],
  ['career','업무를 나누며 마찰이 생기지만, 좋은 평가도 받아.','conflict'],
  ['move','평소보다 멀리 나갈 일이 생기고, 교통비가 걱정돼.','distanceTrip'],
  ['health','예민해져 신경이 지치기 쉽지만, 몸이 가벼워질 수도 있어.','mentalRest'],
  ['love','한결같이 건네는 안부에서 진심을 느끼기 쉬워.','keepInTouch'],
  ['social','말이 옮겨지면 뒷말이 생길 수 있어.','rumor'],
  ['study','시험에서 배운 내용을 잘 떠올릴 수 있어.','exam'],
  ['money','일한 대가를 정할 때 돈 흐름이 순해져.','fee'],
];
for (const [key,reason,id] of situations) {
  test('purpose precedes exposure · '+key+' '+reason,()=>{
    const plan=dailyPurpose(key,reason);
    assert.ok(plan);
    if (id) assert.equal(plan.id,id);
    const neighbors=[];
    for (let n=0;n<=plan.rows.length;n++) {
      const selection={link:'no-rule'};
      const row=resolveDailyResponse({key,band:'mid',cycle:100,evidence:[]},neighbors,[],selection,reason);
      assert.equal(selection.purpose,plan.id);
      assert.ok(plan.rows.some(r=>r.id===row.id));
      if (n<new Set(plan.rows.map(r=>r.action)).size) assert.ok(!neighbors.some(x=>x.example.action===row.action));
      else assert.ok(selection.response.reused);
      neighbors.unshift({example:row,cycle:90+n});
    }
  });
}
test('a repeated opening preserves the specific direction and element',()=>{
  const line='내게 버거운 물(水) 기운이 들어와 집중이 흐려져.';
  assert.equal(repeatedOpening(line,()=>false),line);
  assert.match(repeatedOpening(line,()=>true),/물\(水\).*부담.*집중이 흐려져/);
});
test('keep the speaker and the conditions of a first meeting distinct',()=>{
  assert.equal(dailyPurpose('love','농담으로 넘긴 한마디가 상대에겐 서운하게 들리기 쉬워.').id,'myWords');
  assert.notEqual(dailyPurpose('social','예의 바른 모습이 신뢰를 얻고, 도움을 받을 수 있어.')?.id,'firstCourtesy');
  assert.equal(dailyPurpose('social','처음 만난 자리에서 예의를 지키면 믿음을 줘.').id,'firstCourtesy');
});
