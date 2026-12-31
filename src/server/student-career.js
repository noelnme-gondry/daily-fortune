import { studentEdition } from '../content/student-editions.js';
import { LABEL, STEPS } from '../content/career.js';
import { editionJudgment } from '../domain/edition-judgment.js';
import { natalBasis } from '../domain/edition-evidence.js';
import { label } from '../domain/career-score.js';
import { isoDate, pillarLabel, dow, DOW_K } from '../engine/core.js';
import { hourNotes } from '../engine/hour-check.js';
import { esc } from '../site/util.js';
import { studentTip, studentDay } from './student-guidance.js';

const checks = [
  ['같이할 친구는 몇 명인가요?', '처음 온 사람은 누구와 짝이 되나요?', '빠진 친구의 일은 어떻게 나누나요?'],
  ['직접 만들 수 있는 건 무엇인가요?', '내 방법으로 해 봐도 되나요?', '만든 것을 친구들 앞에서 보여 줄 수 있나요?'],
  ['준비물은 어디에서 구하나요?', '따로 드는 돈이 있나요?', '함께 쓸 수 있는 도구가 있나요?'],
  ['모임이 있는 날과 시각은 언제인가요?', '각자 맡을 일은 어떻게 정하나요?', '못 가는 날에는 누구에게 알려야 하나요?'],
  ['처음에 무엇부터 배우나요?', '어려울 때 누구에게 물어보면 되나요?', '연습할 시간은 얼마나 있나요?'],
];

const actions = [
  ['참여하고 싶은 이유를 한 문장으로 써 보세요.', '신청하는 날과 처음 모이는 날을 구분해 적으세요.'],
  ['궁금했던 점을 선생님에게 직접 물어보세요.', '먼저 참여한 친구에게 가장 재미있었던 일을 물어보세요.'],
  ['일주일에 몇 번 참여할 수 있을지 가족과 의논하세요.', '준비물 중 빌려 쓸 수 있는 물건부터 찾아보세요.'],
  ['기존 모둠에서 끝내야 할 일을 정리하세요.', '다음 친구가 이어서 할 수 있게 준비한 것을 보여 주세요.'],
];

export function studentCareerSample(chart, r) {
  const spec = studentEdition('career');
  return { spec, tip: studentTip('career', spec, chart, r.main, 0), questions: checks[r.yong] };
}

// 직장운의 기존 24절기·평일 후보·6년 점수를 그대로 쓰되, 선택 장면은 학교 활동에서 고른다.
export function studentCareer(chart, person, today, r, portrait, stage) {
  const { spec, tip, questions } = studentCareerSample(chart, r);
  const judgment = editionJudgment('career', chart, r.months[0], spec);
  const range = m => isoDate(m.start) + ' ~ ' + isoDate(m.end);
  const page = (id, no, title, body) => `<section class="d-page" id="${id}"><header class="d-head"><b>${no}</b><h2>${title}</h2></header>${body}</section>`;
  const card = (m, axis, i, name) => {
    const hint = studentTip('career', spec, chart, m, axis);
    const extra = i === 0 ? hint.action : axis === 0
      ? '먼저 고른 활동과 같은 날 모이지 않는지 알아보세요.' : '해 온 일 중 더 익히고 싶은 것을 하나 골라 보세요.';
    return `<article class="d-month is-${LABEL[m.label].tone}"><header><small>${name}</small><h4>${range(m)}</h4><em>${LABEL[m.label].name}</em></header>
      <small>새 활동 ${m.move}점 · 인정받기 ${m.rise}점</small><small class="d-basis">${esc(hint.label)}</small>
      <p>${esc(hint.reason)} ${esc(extra)}</p></article>`;
  };
  const body = `<main class="fortune-book d-book" data-book-version="career-1" data-student>
    <nav class="book-jump book-nav"><a href="#answer">이번 절기</a><a href="#me">물어볼 것</a><a href="#map">24개월</a><a href="#days">날짜</a></nav>
    <header class="book-cover d-cover"><div class="book-cover-frame"><p class="book-brand"><img class="ed-career-bird" src="${portrait}" alt="">M.Y.O.D</p>
      <p class="book-cover-kicker">직장운 강화판 · 학생의 진로와 활동</p><h1>${esc(person.name || '나')}의 활동</h1>
      <p>${spec.title}</p><p class="book-cover-date">${chart.birth.y}.${chart.birth.m}.${chart.birth.d} · ${esc(chart.timeLabel)} · ${isoDate(today)} 기준</p></div></header>
    ${page('answer', 1, spec.title, `<div class="d-answer"><small>이번 절기 · ${range(r.months[0])}</small>
      <strong>새 활동 ${r.months[0].move}점 · 인정받기 ${r.months[0].rise}점</strong>
      ${judgment ? '<p>지금 절기에 '+esc(judgment.text)+'</p><p>'+esc(spec.advice[judgment.axis][Number(judgment.burden || [r.months[0].move,r.months[0].rise][judgment.axis]<60)])+'</p>' : ''}</div>
      ${stage}<h3>새 활동을 알아볼 첫 후보 · ${range(r.main)}</h3><small class="d-basis">${esc(tip.label)}</small><p>${esc(tip.reason)}</p><p>${esc(tip.action)}</p>
      <p class="d-note">새 활동은 직장운의 옮기기 점수를 학교나 모임에서 새 역할을 찾는 상황에 맞춰 읽어요. 인정받기는 지금 하는 일을 보여 주는 흐름이에요. 새 활동 65%, 인정받기 35%로 비교하고 준비할 시간과 가까운 1년을 먼저 살펴요.</p>`)}
    ${page('me', 2, spec.tool, `<p>${esc(natalBasis(chart).label)}</p><p>용신을 참고해 고른 질문을 선생님이나 함께할 친구와 나눠 보세요.</p>
      <ol class="d-ask">${questions.map(q=>'<li>'+q+'</li>').join('')}</ol>
      <h3>처음 활동을 고를 때</h3><p>동아리 두 곳의 모임 날이 같다면 한 번씩 체험할 수 있는지 물어보세요. 학교 수업과 쉬는 시간을 지킬 수 있는지 함께 살펴요.</p>
      ${hourNotes(chart).map(line=>'<small>'+esc(line)+'</small>').join('')}`)}
    ${page('map', 3, '이번 절기부터 24개월', `<div class="d-map">${r.months.map(m=>`<div class="is-${LABEL[m.label].tone}${m===r.main?' is-main':''}"><small>${range(m)}</small><b>${LABEL[m.label].name}</b><em>새 활동 <strong>${m.move}</strong></em><em>인정 <strong>${m.rise}</strong></em></div>`).join('')}</div>`)}
    ${page('good', 4, '새로 시작할 때', r.picks.map((m,i)=>card(m,0,i,i?'다른 후보':'첫 후보')).join(''))}
    ${page('stay', 5, '하던 활동을 이어 갈 때', r.stay.map((m,i)=>card(m,1,i,'지금 자리에서 해 볼 때')).join('') + r.avoid.map((m,i)=>card(m,0,i,'잠시 결정을 미룰 때')).join('') || '<p>따로 고른 기간이 없어요. 맡은 활동을 마치는 날을 먼저 확인하세요.</p>')}
    ${page('days', 6, '네 단계의 평일 후보', `<p>학교에서 안내한 신청 기간과 실제 모임 날짜가 우선이에요. 각 단계에서 주말과 주요 공휴일을 빼고 점수가 높은 사흘을 골랐어요.</p>
      <div class="d-steps">${Object.entries(STEPS).map(([k,q],i)=>{
        const rows = r.days[k], hint = studentDay(chart,rows[0].d,q,actions[i][0]);
        return `<div><h3>${spec.stages[i][0]}</h3><small class="d-basis">첫 후보 · ${esc(hint.label)}</small><p>${hint.action}</p>
          <ol>${rows.map(({d,score})=>`<li>${isoDate(d)} (${DOW_K[dow(d)]}) · ${score}점</li>`).join('')}</ol><p>다른 날에는 ${actions[i][1]}</p></div>`;
      }).join('')}</div>`)}
    ${page('years', 7, '여섯 해를 나란히 보면', `<table class="d-years"><thead><tr><th>해</th><th>새 활동</th><th>인정받기</th><th>흐름</th></tr></thead><tbody>
      ${r.years.map(y=>`<tr><th>${y.y}년</th><td>${y.move}</td><td>${y.rise}</td><td>${LABEL[label(y.move,y.rise)].name.replace('달','해')}</td></tr>`).join('')}</tbody></table>
      ${[r.cur,r.next].filter(d=>d && d.startYear <= r.years.at(-1).y).map(d=>`<p>${d.startYear}~${d.startYear+9}년은 ${pillarLabel(d)} 대운입니다.</p>`).join('')}
      <p class="d-note">점수는 전통 해석의 비교값이에요. 진로나 활동을 결정할 때는 내가 좋아하는 일과 주변 어른의 조언을 함께 살펴보세요.</p>`)}
  </main>`;
  return { body, verdict: tip.reason + ' ' + tip.action };
}
