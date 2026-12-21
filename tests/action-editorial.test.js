import test from 'node:test';
import assert from 'node:assert/strict';
import { scopedChoices, scopedTag } from '../src/content/grounded-practice.js';
import { editorial } from '../src/content/action-editorial.js';
import { goals } from '../src/content/interpretation-goals.js';
import { interpretation, constrain } from '../src/domain/interpretation.js';

test('모든 해석의 도입·장면·행동과 교열 원고의 실제 연결을 확인한다',()=>{
  for (const [field,sources] of Object.entries(goals)) {
    const groups=new Map();
    const collect=plan=>groups.set(plan.id,plan);
    for (const [kind,bank] of Object.entries(sources)) {
      for (const [signed,value] of Object.entries(bank)) {
        const key=signed.replace('-',''),sign=signed.startsWith('-')?-1:1;
        for (const i of [value].flat().keys()) {
          const plan=interpretation(field,key,sign,kind,i);
          collect(plan);
          if (kind==='impact') collect(interpretation(field,key,sign,kind,i,null,true));
          if (field==='move') {
            collect(constrain(field,plan,['정재',-1]));
            collect(constrain(field,plan,['정관',-1]));
          }
        }
      }
    }
    if (field==='health') {
      for (const stage of '장생 관대 건록 제왕 병 사 묘 절 양'.split(' ')) {
        collect(interpretation(field,'운성',1,'base',0,stage));
      }
    }
    for (const id of Object.keys(editorial[field])) assert.ok(groups.has(id),field+'/'+id);
    for (const [id,{title,rows}] of groups) {
      const where=field+'/'+id;
      assert.ok(title?.trim(),where);
      for (const key of ['scene','action']) {
        assert.equal(new Set(rows.map(row=>row[key])).size,rows.length,where+' '+key);
      }
      assert.ok(rows.some(row=>/(?:[봐줘둬]|니다|세요)\.$/.test(row.action) && !row.action.slice(0,-1).includes('.')),where);
      const edit=editorial[field][id];
      for (const row of rows) {
        assert.ok(row.headline.trim() && row.scene.trim() && row.action.trim(),where);
        if (row.subject) assert.equal(row.headline,row.subject+'해 봐.',where);
        for (const line of [row.headline,row.scene,row.action]) {
          assert.doesNotMatch(line,/undefined|null|\{U\}|하기해 봐/,where);
        }
        assert.doesNotMatch([title,row.subject,row.headline,row.scene,row.action].join(' '),
          /장\s*보기|장을 보러|장바구니|식사|식비|끼니|음식|한 끼|함께 먹|같이 먹|간식|메뉴|외식|식당|산책하기 좋은 길/,where);
        assert.doesNotMatch([title,row.subject,row.headline,row.scene,row.action].join(' '),
          /골라\s*(?:봐|보세요)|산책|휴대폰|알림을 (?:꺼|끄|걸|맞|설정)|한 줄씩 써|세 줄로|타이머를|한 블록 옆|함께 먹|장을 보러/,where);
        checkOperation(where,row);
        const replacement=edit?.replace?.[row.action];
        if (replacement) assert.deepEqual([row.headline,row.scene,row.action,row.subject],[...replacement.slice(0,3),replacement[3]],where);
      }
    }
  }
});

test('같은 근거의 세부 해석과 다른 분야의 공용 목적을 구별한다',()=>{
  const ids=(field,driver,sign,indices)=>indices.map(i=>interpretation(field,driver,sign,'case',i).id);
  assert.deepEqual(ids('health','편관',-1,[0,2,3]),['easeBody','bedtime','overpace']);
  assert.deepEqual(ids('study','문창',1,[0,1]),['outline','compare']);
  assert.equal(interpretation('career','편관',-1).id,'overload');
  assert.equal(interpretation('money','식신',1,'case',2).id,'teachFee');
  assert.equal(interpretation('social','정관',1).id,'politeness');
  assert.equal(interpretation('love','일지삼합',1,'impact',0,null,true).id,'planHelp');
  assert.equal(interpretation('move','역마',1,'case',1).id,'returnSpot');
  for (const field of ['study','health','love','social']) {
    const plan=interpretation(field,'역마',1);
    for (const row of plan.rows) assert.doesNotMatch(row.action,/교환 조건|기본 요금|가격|품목|할인/);
  }
});

test('행동 주체와 시점을 분리하고 기간 끝에서도 실행할 수 있는 원고를 쓴다',()=>{
  const guess=interpretation('love','편인',-1);
  const joke=interpretation('love','일지형',-1,'impact');
  const tone=interpretation('love','일지형',-1,'impact',0,null,true);
  assert.deepEqual([guess.id,joke.id,tone.id],['assumption','joke','myWords']);
  for (const row of guess.rows) assert.doesNotMatch(row.action,/네 말이 어떻게 들렸/);
  for (const row of joke.rows) assert.match(row.action,/농담/);
  for (const row of interpretation('money','겁재',-1).rows) {
    assert.doesNotMatch(row.action,/오늘|이번 주|이번 달/);
  }
  assert.equal(interpretation('money','식신',1,'case',1).id,'productPrice');
  assert.equal(interpretation('career','정관',1,'case',2).id,'improvementResult');
  assert.equal(interpretation('love','도화',1,'case',1).id,'preference');
});

test('도와주는 사람과 소개자, 재검토와 업무 재개를 섞지 않는다',()=>{
  assert.equal(interpretation('love','일지삼합',1).id,'relationalHelp');
  assert.equal(interpretation('love','일지삼합',1,'impact').id,'intro');
  assert.equal(interpretation('love','일지형',-1,'case',0).id,'kindIntent');
  assert.equal(interpretation('career','월지충',-1,'case',0).id,'orderShift');
  assert.equal(interpretation('career','월지충',-1,'case',1).id,'recheck');
  assert.equal(interpretation('career','월지충',-1,'alt').id,'recheck');
  assert.equal(interpretation('career','정관',1,'case',3).id,'coordination');
});

// Independent editorial constraints. Check even the last unused candidate,
// including cases where a valid goal ID is paired with another goal's copy.
const operations={
  'career/promise':[/날짜|기한|언제까지/],
  'move/farReady':[/먼|왕복|오래 이동|멀리/],
  'move/returnSpot':[/출구.*다음 방문|장소.*저장|이름.*정류장|다시.*운영 시간|들어가는 길/],
  'career/combineWork':[/초안|자료|작업|합친/,/채워|합쳐|붙이고|대조/],
  'career/hearFirst':[/윗사람/,/물어|듣고|들은|질문/],
  'money/bill':[/금액|잔액|비용/,/떼고|빼고|더해|확인|미뤄/],
  'money/reschedule':[/바꿀|바뀔|옮길|변경/,/무료|금액|돌려받|비용/],
  'move/scheduleGap':[/일정|시간|시각/,/출발|들를|다녀올|왕복/],
  'move/officialTrip':[/기관|접수|업무|부서|서류|담당자|방문 안내/],
};
function checkOperation(where,{headline,action}) {
  const required=[...(operations[where]??[])];
  if (headline.includes('다음 입금 전')) required.push(/입금 전/);
  if (headline.includes('혼자 쉴 시간')) required.push(/혼자/);
  if (headline.includes('발상을 기록')) required.push(/떠오|생각|싶어진|아이디어/);
  if (headline.includes('새로 만난 사람의 업무')) required.push(/업무|맡고 있는 일/);
  for (const pattern of required) assert.match(action,pattern,where+' '+headline+' '+action);
}

test('제목과 목적 코드를 두고 행동만 바꾸면 불일치를 검출한다',()=>{
  for (const [where,headline,action] of [
    ['career/combineWork','작업을 합쳐 봐.','작업을 둘로 나눠 맡아 봐.'],
    ['money/bill','다음 입금 전까지 쓸 돈을 계산해 봐.','납부일의 잔액을 확인해 봐.'],
    ['move/inspiration','새로운 풍경에서 얻은 발상을 기록해 봐.','낯선 장소의 특징을 적어 봐.'],
    ['health/mentalRest','혼자 쉴 시간을 확보해 봐.','어깨에 힘을 빼 봐.'],
  ]) assert.throws(()=>checkOperation(where,{headline,action}),assert.AssertionError);
});

test('편관 업무 부담의 모든 후보가 일하는 중 쉴 틈을 남긴다',()=>{
  const rows=scopedChoices('workload');
  assert.ok(rows.some(s=>/마칠 시각.*쉬/.test(s)));
  for (const line of rows) {
    assert.match(line,/쉴|쉬|휴식/);
    assert.doesNotMatch(line,/수면|잠을|퇴근/);
    assert.notEqual(scopedTag(line).scene,'수면');
  }
});

// 직접 판독한 원고의 연결 범위. 보조 해석·운성 분기는 위 검사에서 따로 순회한다.
test('전수 검토한 일곱 분야의 기본·세부 해석 후보가 빠지지 않는다',()=>{
  const counts={};
  for (const [field,sources] of Object.entries(goals)) {
    const plans=new Map();
    for (const [kind,entries] of Object.entries(sources)) {
      for (const [signed,ids] of Object.entries(entries)) {
        for (const [index,id] of [ids].flat().entries()) {
          if (!id || plans.has(id)) continue;
          const plan=interpretation(field,signed.replace(/^-/u,''),signed.startsWith('-')?-1:1,kind,index);
          assert.equal(plan.id,id);
          plans.set(id,plan);
        }
      }
    }
    counts[field]=[...plans.values()].reduce((n,p)=>n+p.rows.length,0);
  }
  assert.deepEqual(counts,{career:184,money:162,love:207,move:188,health:161,social:216,study:176});
});

test('같은 근거라도 정산·관계·과제 평가의 대상이 뒤섞이지 않는다',()=>{
  const money=interpretation('money','일지원진',1);
  const study=interpretation('study','일지원진',1);
  const love=interpretation('love','일지원진',1);
  for (const plan of [money,study,love]) assert.equal(plan.id,'reconsider');
  for (const row of money.rows) {
    assert.match(row.scene,/금액/);
    assert.match(row.action,/지급일.*입금일/);
  }
  for (const row of study.rows) {
    assert.match(row.scene,/과제/);
    assert.match(row.action,/근거.*보완/);
  }
  for (const row of love.rows) assert.match(row.action,/행동.*사정/);
  for (const row of interpretation('money','화개',1).rows) {
    assert.match(row.scene,/비용|요금/);
    assert.match(row.action,/단가|청구액/);
    assert.doesNotMatch(row.scene,/활동량|몸이/);
  }
  for (const field of ['career','money','love','move','social']) {
    const plan=interpretation(field,'화개',-1);
    assert.equal(plan.id,'quiet');
    assert.ok(editorial[field].quiet.rows);
  }
});
