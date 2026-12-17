import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {goals} from '../src/content/interpretation-goals.js';
import {decisionsFor} from '../src/content/driver-decisions.js';
import {interpretation,constrain} from '../src/domain/interpretation.js';
import {myodDailyReadings} from '../src/domain/myod-daily.js';
import {myodWeekText} from '../src/domain/myod-week.js';
import * as E from '../src/engine/index.js';

test('every authored source resolves before rendering and unknown sources fail closed',()=>{
  for (const [field,sources] of Object.entries(goals)) {
    for (const [source,entries] of Object.entries(sources)) {
      for (const [key,value] of Object.entries(entries)) {
        const driver=key.replace('-',''),sign=key.startsWith('-')?-1:1;
        const ids=Array.isArray(value)?value:[value];
        if (source==='case') assert.equal(ids.length,decisionsFor(field,driver,sign).length);
        for (const [index,id] of ids.entries()) {
          const plan=interpretation(field,driver,sign,source,index);
          assert.equal(plan.id,id);
          assert.ok(plan.rows.length);
          for (const row of plan.rows) assert.ok(row.headline && row.scene && row.action);
        }
      }
    }
  }
  assert.throws(()=>interpretation('move','unknown',1),/Missing interpretation/);
  assert.throws(()=>interpretation('move','역마',1,'case',100),/Missing interpretation/);
});

test('meaning is attached to the effect variant, including a supporting lead and a cost constraint',()=>{
  assert.equal(interpretation('move','편재',1,'case',1).id,'bundle');
  assert.equal(interpretation('move','편재',1,'impact').id,'distanceTrip');
  assert.equal(interpretation('move','편재',1,'impact',0,null,true).id,'radius');
  const trip=interpretation('move','역마',1,'base');
  assert.equal(constrain('move',trip,['정재',-1]).id,'outingBudget');
  assert.equal(constrain('move',trip,['정재',1]),trip);
  assert.equal(interpretation('money','일지파',-1).id,'reschedule');
  assert.equal(interpretation('money','겁재',-1,'case',0).id,'delay');
});

test('FOR-035 four unrelated actions cannot return through actual publication',()=>{
  for (const [i,purpose,wrong] of [[2,'honest',/취향을 물어/],[43,'reschedule',/입금/],
    [115,'visit',/한 곳 더|추가할|새로 들를/],[132,'apply',/몇 분|시간 배분/]]) {
    const b=createHash('sha256').update('for035:new:'+i).digest();
    const c=E.buildChart({calendar:'solar',y:1958+b[0]%48,m:1+b[1]%12,d:1+b[2]%28,gender:i%2?'M':'F',
      timeMode:'exact',noTime:i%4===0,time:i%4===0?null:['14:21','22:03','00:01'][i%3]});
    const rows=[];
    myodDailyReadings(c,E.day(c,E.addDays({y:2047,m:1,d:1},b[3]+i*7)),'today',x=>rows.push(x));
    const row=rows[i%7];
    assert.equal(row.selection.purpose,purpose);
    assert.doesNotMatch(row.action,wrong);
  }
});

test('all seven areas carry a goal through the Korean weekly and monthly renderers',()=>{
  const c=E.buildChart({y:1996,m:7,d:12,gender:'F',calendar:'solar',noTime:true,timeMode:'exact',time:null});
  for (let m=1;m<=12;m++) {
    const rows=[],trace=row=>rows.push(row);
    E.week(c,{y:2034,m,d:2},{formatWeek:myodWeekText,trace});
    E.month(c,2034,m,{trace});
    assert.equal(rows.length,14);
    for (const row of rows) {
      assert.ok(row.selection.purpose);
      if (row.main) assert.equal(row.selection.intent.id,row.selection.purpose);
      if (row.manuscript.via==='purpose') assert.equal(row.manuscript.purpose,row.selection.purpose);
      assert.ok(row.text.includes(row.action));
      assert.doesNotMatch(row.text,/건본인의|면역력이 떨어지기/);
    }
  }
});
