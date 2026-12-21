import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChart, day, addDays} from '../src/engine/index.js';
import {myodDailyReadings} from '../src/domain/myod-daily.js';

// Cases from the prior independent review. Match the action and its
// evidence, not a fixed sentence, date-specific branch, or internal ID.
const inputs=[
  [1963,11,7,'F',null,8,31,'career','겁재',/맡은 부분.*동료/],
  [1972,6,14,'F','00:01',1,20,'love','오행',/같이|부탁/],
  [1985,1,7,'M','14:21',2,14,'move','귀인',/다녀온 사람.*경로/],
  [1999,9,10,'F',null,9,24,'health','비견',/기운.*나누면.*여유/],
  [1964,7,5,'M','22:03',5,10,'career','정관',/함께 일한.*역할/],
  [2003,11,6,'F',null,7,24,'money','편관',/내야 할 금액.*지급일/],
  [1987,10,24,'M','14:21',5,24,'love','도화',/단답.*궁금/],
  [1970,1,13,'F','00:01',5,1,'career','편관',/문제.*바꿔서/],
  [1993,5,24,'F',null,7,27,'love','오행',/쉬고.*다시 얘기/],
  [1992,2,7,'M','22:03',4,18,'social','정관',/어떤 말.*감사/],
];
for (const [y,m,d,gender,time,month,date,field,driver,expected] of inputs) {
  test('일간 근거에 맞는 행동 · '+field+' '+driver+' '+month+'/'+date,()=>{
    const chart=buildChart({calendar:'solar',timeMode:'exact',y,m,d,gender,time,noTime:!time});
    const at={y:2031,m:month,d:date};
    const rows=[];
    const visible=myodDailyReadings(chart,day(chart,at),'today',r=>rows.push(r));
    const i=rows.findIndex(r=>r.cat===field);
    assert.equal(rows[i].main[0],driver);
    assert.match(visible[i].action,expected);
    assert.equal(rows[i].action,visible[i].action);
    assert.ok(rows[i].text.endsWith(visible[i].action));
    assert.equal(rows[i].manuscript.id,field+'-'+visible[i].id);
    for (let delta=1;delta<=14;delta++) {
      const prev=addDays(at,-delta);
      const earlier=myodDailyReadings(chart,day(chart,prev))[i];
      assert.notEqual(earlier.action,visible[i].action);
    }
  });
}
