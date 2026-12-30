import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../src/engine/chart.js';
import { addDays, parseISO } from '../src/engine/core.js';
import { findings } from '../src/content/edition-findings.js';
import { editionIds, otherEditions } from '../src/content/editions.js';
import { dayEvidence, monthEvidence, origin, theme } from '../src/domain/edition-evidence.js';
import { taskLedger } from '../src/domain/edition-actions.js';
import { interpret } from '../src/domain/edition-interpretation.js';
import { monthGuide } from '../src/server/edition-guidance.js';
import { editionPlan } from '../src/domain/editions.js';
import { editionBook, nextWindow, jointPriority } from '../src/server/edition-book.js';
import { careerBook, careerDeep, employmentTerm, interviewQuestions } from '../src/server/career-book.js';

const today = {y:2026,m:12,d:28};
const sample = {calendar:'solar',gender:'F',y:1993,m:6,d:7,time:null};
const chart = buildChart(sample);

test('해석은 실제 가감 근거를 구분하고 반대 신호가 약하면 엇갈림을 만들어 내지 않는다',()=>{
  for (const id of editionIds) {
    const m = id==='career' ? careerDeep(chart,today).main : editionPlan(id,chart,today).months[0];
    const [first] = monthEvidence(id,chart,m)[0];
    const key = theme(first.key)==='learn' ? '정재' : '정인';
    const counter = {...first,key,value:-first.value/2};
    const both = interpret(id,chart,first,[first,counter],new Set());
    assert.ok(both.basis.includes(origin(chart,first)) && both.basis.includes(origin(chart,counter)));
    assert.ok(both.reason.includes('지만 '));
    const weak = interpret(id,chart,first,[first,{...counter,value:-first.value/4}],new Set());
    assert.equal(weak.reason,findings[id][theme(first.key)][Number(first.value<0)]+'.');
    assert.equal(interpret(id,chart,first,[first,counter],new Set(both.keys)),null);
  }
});

test('두 후보일에 각자 일진과 서로 다른 실천 과제를 연결한다',()=>{
  for (const id of otherEditions) {
    const {html} = editionBook(id,chart,sample,today);
    const {steps} = editionPlan(id,chart,today);
    const cards = html.split('id="days"')[1].split('<article>').slice(1);
    const tasks = new Set();
    for (const [i,step] of steps.entries()) {
      const cells = cards[i].split('ed-choices">')[1].split('<div>').slice(1);
      assert.equal(cells.length,2);
      for (const [j,pick] of step.picks.entries()) {
        const [factor] = dayEvidence(chart,parseISO(pick.date),step.key);
        assert.ok(cells[j].includes(pick.date) && cells[j].includes(origin(chart,factor,'일진')));
        tasks.add(cells[j].match(/<p>([^<]+)<\/p>/)[1]);
      }
    }
    assert.equal(tasks.size,8,id);
  }
});

test('두 항목이 따로 오르거나 연속으로 기준을 지킬 때 첫 동시 충족 시기를 바꾸지 않는다',()=>{
  const rows = [[70,66],[70,60],[74,71],[70,66]].map((scores,i)=>({scores,label:i+1+'월'}));
  assert.match(nextWindow({pair:['시험','발표']},rows,rows[0]),/시험은 2월.*발표.*3월이 첫 기회/);
  rows[1].scores[1]=66;
  assert.match(nextWindow({pair:['시험','발표']},rows,rows[0]),/2월부터 두 달 연속/);
});

test('같은 용신이어도 이직과 평가 근거가 다르면 면접 질문이 갈린다',()=>{
  const byNeed = new Map();
  for (let i=0;i<16;i++) {
    const r = careerDeep(buildChart({...sample,...addDays(sample,137*i)}),today);
    const questions = interviewQuestions(r);
    assert.equal(new Set(questions).size,3);
    if (!byNeed.has(r.yong)) byNeed.set(r.yong,new Set());
    byNeed.get(r.yong).add(questions.slice(1).join(' '));
  }
  assert.ok([...byNeed.values()].some(answers=>answers.size>=2));
});

test('직장운은 월별 점수가 같은 두 사주의 장기 근무 조건을 해당 연도의 대운에서 구분한다',()=>{
  const read = person => {
    const c = buildChart(person);
    const {html,r} = careerBook(c,person,today);
    const term = employmentTerm(c,r.picks[1].start.y);
    assert.match(term.label,/연간 옮기기.*대운/);
    assert.ok(html.includes(term.label) && html.includes(term.action));
    return {main:[r.main.i,r.main.move,r.main.rise],action:term.action};
  };
  const a = read({...sample,y:1965,m:4,d:19,gender:'M',time:'03:10'});
  const b = read({...sample,y:1977,m:4,d:16});
  assert.deepEqual(a.main,b.main);
  assert.notEqual(a.action,b.action);
});

test('인성이 가장 커도 보완할 조건이 다르면 비교하는 근무 환경과 부담이 바뀐다', () => {
  const read = person => careerBook(buildChart(person), person, today);
  const paid = read({...sample, y:1984, m:4, d:2, time:'07:10'});
  const peer = read({...sample, y:1962, m:1, d:26, gender:'M', noTime:true});
  assert.equal(paid.r.g, 4);
  assert.equal(peer.r.g, 4);
  assert.notEqual(paid.r.yong, peer.r.yong);
  assert.match(paid.html, /전문 자격을 따면 단가가 높은 의뢰.*교육비는 본인이 내고/);
  assert.match(peer.html, /어려운 사례를 동료들과.*의견을 구할 동료 없이/);
  assert.doesNotMatch(peer.html, /전문 자격을 따면 단가가 높은 의뢰/);
  assert.match(paid.html, /자격을 딴 뒤 처음 맡은 의뢰의 단가/);
  assert.match(peer.html, /처음 보는 사례가 들어오면 동료 중/);
  assert.match(paid.html, /역마 도움 · 인정받기 · [^<]+편재[^<]+도움<\/small><p>낯선 시장에서 판로/);
});

test('첫 최고점이 같은 달이어도 두 지표의 다른 후보를 각각 비교한다', () => {
  const peak = { scores:[80,90] };
  const runners = (a,b)=>[{scores:[a,40]},{scores:[42,b]}];
  assert.equal(jointPriority(peak, runners(75,86)), 0);
  assert.equal(jointPriority(peak, runners(76,85)), 1);
  assert.equal(jointPriority(peak, runners(80,90)), 2);
  assert.equal(jointPriority(peak, runners(75,85)), null);
});

test('동료에게 넘긴 일에서 절약한 시간을 두 번 계산하게 하지 않는다', () => {
  const used = taskLedger('health');
  used.add('부족한 시간을 누군가 대신 맡을 수 있는 일에서 찾아보세요. 넘겨주는 데 걸릴 시간도 함께 세세요.');
  assert.ok(used.has('누군가 도와준 덕분에 줄어든 시간을 세어 보세요.'));
  assert.ok(!used.has('다른 사람이 정한 일정 중 바꿀 수 있는 약속을 물어보세요.'));
});

test('다른 후보일의 과제가 점검 한 가지로 고정되지 않고 해당 인물의 일진과 원국을 따른다', () => {
  const alternate = p => {
    const person = {...sample,...p};
    const {html} = editionBook('money',buildChart(person),person,today);
    const week = html.split('id="days"')[1].split('</article>')[0];
    return week.split('다른 날 · ')[1];
  };
  assert.match(alternate({y:1995,m:2,d:4,time:'15:10'}), /표현과 결과물에 정인·상관의 도움이 겹침<\/small><p>자료를 만드는 시간과 사용법을 알려 주는 시간을 따로 재 보세요/);
  assert.match(alternate({y:2001,m:5,d:4,time:'21:10',gender:'M'}), /자료와 이해 활용<\/small><p>일정표에 없는 통화 시간/);
});

test('같은 12월에 정인이 기초 쌓기에 가장 크게 기여해도 차순위에 따라 실제 연습이 달라진다', () => {
  const read = y => {
    const c = buildChart({...sample,y});
    const month = editionPlan('study',c,today).months[0];
    const [driver] = monthEvidence('study',c,month)[0];
    assert.equal(driver.key,'정인');
    assert.ok(driver.value > 0);
    return monthGuide('study',c,month,0);
  };
  const peer = read(1975), score = read(1988);
  assert.match(peer.label,/두 번째 성향 비겁/);
  assert.match(peer.action,/친구와 각자/);
  assert.match(score.label,/두 번째 성향 재성/);
  assert.match(score.action,/부분 점수/);
  const tied = {...chart,groupW:[5,4,4,2,1]};
  const month = editionPlan('study',tied,today).months.find(m=>monthEvidence('study',tied,m)[0][0].key==='정인');
  assert.ok(month);
  assert.doesNotMatch(monthGuide('study',tied,month,0).label,/두 번째 성향/);
});
