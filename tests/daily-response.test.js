import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine/index.js';
import * as daily from '../src/domain/myod-daily.js';

function response(key,id,value,history=[]) {
  const selection={};
  const neighbors=history.map((example,i)=>({example,cycle:99-i}));
  const row=daily.resolveDailyResponse({key,band:'good',cycle:100,evidence:[{id,value}]},
    neighbors,[],selection);
  return {row,selection};
}

test('a driver grants responses only in the permitted direction and field',()=>{
  const exam=response('study','정관',1);
  assert.equal(exam.selection.source,'+정관');
  assert.equal(response('study','정관',-1).selection.via,'bounded');
  assert.equal(response('move','정관',-1).selection.source,'-정관');
  assert.equal(response('study','정관',0).selection.via,'bounded');
  const next=response('study','정관',1,[{id:'other',action:exam.row.action}]);
  assert.notEqual(next.row.action,exam.row.action);
});

test('unknown drivers never license a draft, even when neutral responses run out',()=>{
  for (const field of E.CATS) {
    const shown=[];
    for (let i=0;i<100;i++) {
      const {row,selection}=response(field,'unknown',1,shown);
      assert.equal(selection.via,'bounded');
      assert.equal(selection.source,null);
      assert.ok(row.scene && row.action && row.headline);
      if (selection.response.reused) {
        assert.equal(row.id,shown.at(-1).id);
        break;
      }
      assert.ok(!shown.some(x=>x.action===row.action));
      shown.unshift(row);
    }
    assert.ok(shown.length>0 && shown.length<100);
  }
});

test('daily output keeps the actual task when links are absent or exhausted',()=>{
  for (const [y,m,d,time,date,field,source,task] of [
    [1972,2,6,'00:01',{y:2031,m:7,d:27},'money','+상관',/대가|금액|비용|가격/],
    [1969,7,24,'00:01',{y:2032,m:2,d:18},'study','+정관',/배점|시험|채점/],
    [1986,3,4,'22:03',{y:2031,m:9,d:26},'health','+식신',/한숨 돌리면.*힘/],
  ]) {
    const c=E.buildChart({calendar:'solar',y,m,d,gender:'M',timeMode:'exact',noTime:false,time});
    const trace=[];
    daily.myodDailyReadings(c,E.day(c,date),'today',t=>trace.push(t));
    const result=trace.find(t=>t.cat===field);
    assert.match(result.action,task);
    assert.equal(result.selection.source,source);
    assert.ok(result.text.includes(result.action));
  }
});

test('reserve checks require a displayed subject and respect actual exposure',()=>{
  const input={key:'move',band:'mid',cycle:100,evidence:[{id:'정재',value:-1}]};
  const history=[];
  for (let i=0;i<20;i++) {
    const selection={};
    const row=daily.resolveDailyResponse(input,history,[],selection,'비용 걱정에 움직임이 위축돼.');
    if (selection.via==='reserve') {
      assert.equal(selection.response.exhausted,true);
      assert.match(row.action,/요금/);
      history.push({cycle:99-i,example:row});
      const next={};
      daily.resolveDailyResponse(input,history,[],next,'비용 걱정에 움직임이 위축돼.');
      assert.equal(next.via,'bounded');
      return;
    }
    history.push({cycle:99-i,example:row});
  }
  assert.fail('reserve was not exercised');
});

for (const [field,y,m,d,date,expected,unrelated] of [
  ['social',1999,11,5,{y:2036,m:9,d:7},/안부|연락/,/다음 사람/],
  ['love',1973,5,7,{y:2037,m:5,d:21},/안부|근황/,/고마운|배려/],
  ['love',1995,9,2,E.addDays({y:2039,m:1,d:1},56),/비꼬|서운|말다툼|상처/,/기대하던 일/],
  ['health',1995,9,2,E.addDays({y:2039,m:1,d:1},236),/쉬는|쉬어|눈을 감/,/자세/],
]) {
  test('exhausted link keeps the displayed task: '+field+' '+date.y+'-'+date.m,()=>{
    const noTime=y===1995;
    const c=E.buildChart({calendar:'solar',y,m,d,gender:noTime?'F':'M',timeMode:'exact',
      noTime,time:noTime?null:'00:01'});
    const trace=[];
    daily.myodDailyReadings(c,E.day(c,date),'today',t=>trace.push(t));
    const {scene,action,selection}=trace.find(t=>t.cat===field);
    assert.match(scene+' '+action,expected);
    assert.doesNotMatch(scene+' '+action,unrelated);
    assert.ok(selection.task);
  });
}

test('the first concrete task takes priority over a secondary subject',()=>{
  const run=reason=>{
    const selection={link:'exhausted'};
    const row=daily.resolveDailyResponse({key:'study',band:'mid',cycle:100,evidence:[]},
      [],[],selection,reason);
    return row.action;
  };
  assert.match(run('집중이 흩어지고 암기하기 어려워.'),/읽던/);
  assert.match(run('암기에 매달리다 집중이 흩어져.'),/외운/);
});

test('a busy social fortnight keeps introductions and commitments distinct',()=>{
  const c=E.buildChart({y:1993,m:12,d:20,gender:'M',calendar:'solar',timeMode:'exact',noTime:false,time:'01:10'});
  const history=[];
  for (let i=290;i<=305;i++) {
    const rows=[];
    daily.myodDailyReadings(c,E.day(c,E.addDays({y:2026,m:1,d:1},i)),'today',t=>rows.push(t));
    const row=rows.find(t=>t.cat==='social');
    if (i>=304) {
      assert.ok(!history.slice(-14).some(x=>x.action===row.action || x.scene===row.scene));
      assert.match(row.text.split('. ').slice(-2).join(' '),i===304?/소개|관심|일로/:/약속|기한/);
    }
    history.push(row);
  }
});
