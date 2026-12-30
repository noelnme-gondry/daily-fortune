import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../src/engine/chart.js';
import { dow, DOW_K, parseISO } from '../src/engine/core.js';
import { editions, otherEditions } from '../src/content/editions.js';
import { situations } from '../src/content/edition-situations.js';
import { circumstances } from '../src/content/edition-circumstances.js';
import { boundaries, budgets, experiments, tradeoffs } from '../src/content/edition-choices.js';
import { dayPlans, habitPlans } from '../src/content/edition-day-plans.js';
import { socialTensions } from '../src/content/edition-handoff.js';
import { relationshipLimits } from '../src/content/edition-transition.js';
import { monthTransition, turningCase } from '../src/server/edition-guidance.js';
import { practice } from '../src/content/edition-guidance.js';
import { origin, dayEvidence } from '../src/domain/edition-evidence.js';
import { dayRoutes, issue, secondaryBasis, taskLedger } from '../src/domain/edition-actions.js';
import { workbooks } from '../src/content/edition-workbook.js';
import { editionPlan, monthDecision, monthNotes } from '../src/domain/editions.js';
import { careerBook, compareCandidate } from '../src/server/career-book.js';
import { editionBook, nextWindow } from '../src/server/edition-book.js';

const person = { name: '<겨울>', calendar: 'solar', y: 1993, m: 6, d: 7, time: null, gender: 'F' };
const chart = buildChart(person);
const start = { y: 2026, m: 12, d: 28 };

function assertUnique(html) {
  html = html.replace(/src="data:[^"]+"/g, "");
  const lines = [...html.matchAll(/<(p|blockquote)\b[^>]*>(.*?)<\/\1>/gs)]
    .flatMap(([, , text]) => text.replace(/<[^>]*>/g, '').trim().split(/(?<=[.!?])\s+/))
    .filter(line => /[.!?]/.test(line))
    .map(line => line.normalize('NFKC').replace(/\s+/g, '').replace(/\d[\d,]*/g, '#'));
  assert.ok(lines.length > 30);
  assert.deepEqual(lines.filter((line, i) => lines.indexOf(line) !== i), []);
  assert.doesNotMatch(html, /<겨울>|NaN|undefined|\{\d\}/);
  assert.match(html, /&lt;겨울&gt;/);
}

test('직장운의 다른 후보는 첫 추천과 같은 항목끼리 비교한다', () => {
  const { html, r } = careerBook(chart, person, start);
  assertUnique(html);
  assert.match(html, /첫 추천과 비교 · 1개월 뒤 · 옮기기 2점 높음 · 인정받기 7점 낮음/);
  assert.match(html, /실제로 한 주에 어디에서 며칠씩/);
  assert.doesNotMatch(html, /두 주를 달라고|달의 기운이 바뀝니다/);
  assert.equal(r.main.move, 77);
  assert.equal(r.main.rise, 76);
  assert.match(compareCandidate(r.main, { ...r.main, i: r.main.i - 1 }), /1개월 앞 · 옮기기 동점 · 인정받기 동점/);
});

test('두 달의 순서를 뒤집어도 먼저 할 일은 같고 공동 순위·한쪽 동점·엇갈림을 구별한다', () => {
  const spec = editions.money;
  const guidance = { ...workbooks.money, pair: spec.pair };
  const a = { task: '견적', label: '12월', scores: [65, 70], reading: '12월은 의견을 물어요. 또 검수일을 정해요.' };
  const b = { task: '정산', label: '1월', scores: [65, 72], reading: '1월은 의견을 물어요. 검수일을 정해요. 다만 입금은 따로 봐요.' };
  const rows = [a, b];
  const [, second] = monthNotes(spec, rows, a, b);
  assert.equal(second.text, '입금은 따로 봐요.');
  assert.match(second.summary, /기존 수입 65점\(1위\)/);
  assert.match(monthDecision(rows, a, b, guidance), /1월에 새 일감만 더 높고 기존 수입은 동점/);
  for (const [scores, expected] of [[[60, 71], guidance.split[0]], [[69, 60], guidance.split[1]], [[65, 70], guidance.equal]]) {
    b.scores = scores;
    assert.equal(monthDecision(rows, a, b, guidance), expected);
    assert.equal(monthDecision(rows, b, a, guidance), expected);
  }
});

test('여섯 분야의 상황과 일정은 원국과 후보일의 근거를 따르고 주말에도 날짜와 행동이 맞는다', () => {
  assert.deepEqual(Object.keys(workbooks).sort(), [...otherEditions].sort());
  const examples = {
    money: ['30,000원', '18,750원'],
    study: ['2027-01-25', '2027-01-04', '2027-01-24'],
    move: ['70,000원 늘어요', '600분 줄어요'],
    health: ['15분 더 잡혔어요'],
    social: ['다음 연락을 누가'],
    love: ['부담 없이 묻고 싶은'],
  };
  const tested = new Set();
  for (const id of otherEditions) {
    const spec = editions[id];
    const notes = workbooks[id];
    for (const version of notes.scenarios) {
      assert.equal(version.length, spec.cases.length);
      for (const row of version) assert.ok(row.length === 3 && row.every(s => s.trim()));
    }
    for (const date of [start, { ...start, d: 31 }]) {
      const { html } = editionBook(id, chart, person, date);
      const { months, steps } = editionPlan(id, chart, date);
      const [left, right] = months[0].scores;
      const side = Math.abs(left - right) < 5 ? 2 : left > right ? 0 : 1;
      assertUnique(html);
      assert.equal(html.split('<article data-case>').length - 1, spec.cases.length);
      assert.ok(html.includes(notes.choice[side]));
      for (const [index] of spec.cases.entries()) {
        const [a,b] = months[index].scores;
        const topic = Math.abs(a-b)<5 ? 2 : a>b ? 0 : 1;
        const expected = [...(id==='love' ? Object.values(relationshipLimits).map(group=>group[index]) : []),
          monthTransition(id,months[index],months[index+1],index)?.row,
          turningCase(id,months[index],months[index+1],index)?.row,
          ...(id==='social'?Object.values(socialTensions).map(group=>group[index]):[]),
          circumstances[id].competing[index], circumstances[id].support[index],
          situations[id].work[index], situations[id].people[index], boundaries[id][index],
          index ? budgets[id][index-1] : tradeoffs[id], notes.scenarios[topic]?.[index],
          [...spec.cases[index].slice(1),notes.followUp[index]]].filter(Boolean);
        const card = html.split('<article data-case>')[index+1].split('</article>')[0];
        assert.ok(card.includes(months[index].label));
        assert.ok(expected.some(row=>row.every(part=>card.includes(part))), id+' '+card);
      }
      assert.ok(html.includes('data-decision='));
      if (date === start) for (const text of examples[id]) assert.ok(html.includes(text), id + ' ' + text);
      for (const [index, { picks }] of steps.entries()) {
        const first = dow(parseISO(picks[0].date));
        const mode = first === 0 || first === 6 ? 'weekend' : 'outcomes';
        tested.add(mode);
        const [driver] = dayEvidence(chart,parseISO(picks[0].date),steps[index].key);
        const eligible = [...Object.values(practice[id]),...Object.values(experiments[id]),...Object.values(dayPlans[id]),...Object.values(habitPlans[id]),notes.outcomes];
        if (mode === 'weekend') eligible.push(notes.weekend);
        const card = html.split('id="days"')[1].split('<article>')[index+1].split('</article>')[0];
        assert.ok(card.includes(origin(chart,driver,'일진')));
        assert.ok(eligible.some(bank=>card.includes(bank[index])),card);
        for (const p of picks) assert.ok(html.includes(p.date + ' (' + DOW_K[dow(parseISO(p.date))] + ')'));
      }
    }
  }
  assert.equal(tested.size, 2);
});

test('같은 조언을 다른 말로 쓴 원고는 다음 후보에서 제외하고 사람마다 기록을 새로 만든다', () => {
  const pairs = {
    career:['수습 평가에서 탈락하는 기준', '수습 평가를 통과하려면'],
    money:['전화와 재작업에 쓴 시간','통화 시간을 기록에서 찾아 더하세요.'],
    love:['주말에 혼자 쉬고 싶은 시간을 물으세요.', '주말에 각자 쉬고 싶은지 생각해 보세요.'],
    social:['각자 할 일을 자기 말로 해 보세요.','맡기로 한 부분을 자기 말로 들려주세요.'],
    study:['두 개념의 결정적인 차이를 적으세요.','두 개념을 가르는 반례를 찾으세요.'],
    move:['교통비도 포함하세요.', '월세·관리비·교통비를 합쳐 보세요.'],
    health:['회의를 글로 대체해요.', '글로 공유해도 되는 회의부터 물어보세요.'],
  };
  for (const [id,[a,b]] of Object.entries(pairs)) {
    const used = taskLedger(id);
    used.add(a);
    assert.equal(used.has(b),true,id);
    assert.equal(used.has('새로운 역할의 범위를 물어보세요.'),false);
    assert.equal(taskLedger(id).has(b),false,id);
  }
  const used = taskLedger('career');
  used.add('다른 지점에서 받은 요청도 우리 팀의 실적으로 남는지 확인하세요.');
  assert.equal(used.has('여러 팀이 함께 딴 계약의 실적이 어느 팀에 잡히는지 확인하세요.'),true);
});

test('첫 일진이 같아도 반대 근거나 다른 날의 근거가 달라지면 과제를 구분한다', () => {
  const make = (key,value)=>({key,value});
  const strong = make('정인',2);
  const first = issue('study',[strong],70);
  const next = issue('study',[make('식신',1)],70);
  const mixed = issue('study',[strong,make('편관',-1.5)],70);
  assert.equal(dayRoutes(first,first)[0],'repeat');
  assert.equal(dayRoutes(mixed,next)[0],'limit');
  assert.equal(dayRoutes(first,next)[0],'check');
  assert.equal(secondaryBasis({groupW:[5,5,4,3,2]}),null);
  assert.equal(secondaryBasis({groupW:[5,4,4,3,2]}),null);
  assert.equal(secondaryBasis({groupW:[3,1,4,2,5]}).label,'재성');
});

test('같은 일주에서 원국의 두 번째 성향이 다르면 직장운 면담·보류 조건도 갈린다', () => {
  const make = (y,m,d,gender,time) => {
    const p = {calendar:'solar',y,m,d,gender,time};
    const c = buildChart(p);
    const book = careerBook(c,p,start);
    const tasks = Array.from(book.html.matchAll(/<p class="d-do"><b>[^<]+<\/b> (.*?)<\/p>/g),m=>m[1]).sort();
    assert.ok(tasks.length >= 5);
    return { c, tasks, book };
  };
  const a = make(1984,4,2,'F','07:10');
  const b = make(1996,3,30,'M','21:10');
  assert.deepEqual(a.c.pillars.day,b.c.pillars.day);
  assert.equal(a.book.r.g,b.book.r.g);
  assert.notEqual(secondaryBasis(a.c).index,secondaryBasis(b.c).index);
  assert.notDeepEqual(a.tasks,b.tasks);
  for (const {c,book} of [a,b]) assert.ok(book.html.includes('두 번째로 큰 '+secondaryBasis(c).label));
});

test('두 항목의 후속 달은 첫 동시 충족, 분리, 한쪽만 충족, 표의 끝을 구별한다', () => {
  const spec = editions.money;
  const rows = [[61,62],[59,63],[70,50],[61,62]].map((scores,i)=>({scores,label:(i+1)+'월'}));
  assert.match(nextWindow(spec,rows,rows[0]),/기존 수입과 새 일감이 모두 이달 점수 이상인 다음 기회는 4월/);
  assert.match(nextWindow(spec,rows.slice(0,3),rows[0]),/기존 수입 3월, 새 일감 2월/);
  assert.match(nextWindow(spec,rows.slice(0,2),rows[0]),/새 일감은 2월/);
  assert.equal(nextWindow(spec,rows,rows.at(-1)),'');
});
