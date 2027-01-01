import { todayKST } from '../engine/core.js';
import { friendInvitation, nextMonthFile } from '../domain/month-invitation.js';
import { popupPreview } from '../domain/book-popup.js';
import { track } from './analytics.js';
import { observeVisible } from './view-tracking.js';

function button(text, click) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'sbtn';
  el.textContent = text;
  el.addEventListener('click', click);
  return el;
}

function calendarButton() {
  return button('다음 달 1일에 무료 비교하기 · 달력 파일', () => {
    const file = new Blob([nextMonthFile(location.origin, todayKST())], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.download = 'myod-next-month.ics';
    link.href = URL.createObjectURL(file);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    track('calendar_file_click');
  });
}

function invite(after) {
  if (after.querySelector('[data-friend-invitation]')) return;
  const panel = document.createElement('div');
  panel.dataset.friendInvitation = '';
  const message = document.createElement('p');
  message.className = 'hint';
  message.setAttribute('role', 'status');
  message.textContent = '친구가 직접 생일을 입력하는 무료 운세 주소만 복사해요. 내 결과와 주문 정보는 포함되지 않아요.';
  const copy = button('친구에게 무료 신년운세 주소 보내기 · 복사', async () => {
    const url = friendInvitation(location.origin, todayKST().y);
    try {
      await navigator.clipboard.writeText(url);
      message.textContent = '무료 운세 주소를 복사했어요. 원하는 대화창에 붙여 넣으세요.';
      track('friend_invite_copy');
    } catch {
      const field = document.createElement('input');
      field.readOnly = true;
      field.setAttribute('aria-label', '무료 운세 주소');
      field.value = url;
      message.replaceChildren('주소를 길게 눌러 복사하세요. ', field);
      field.select();
    }
  });
  panel.append(message, copy, ' ', calendarButton());
  after.append(panel);
}

function watchSurvey(sample) {
  // 표본은 탭 단위로 고정한다. 결제 버튼·뒤로 가기·시스템 종료를 가로채지 않는다.
  const key = 'myod:sample-survey';
  if (!window.gtag || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  try {
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, Math.random() < 0.2 ? 'show' : 'skip');
    if (sessionStorage.getItem(key) !== 'show') return;
  } catch { return; }
  const choices = [
    ['contents', '수록 내용'], ['price', '최종 가격'], ['privacy', '정보 보관'],
    ['payment', '결제수단'], ['later', '나중에 보기'],
    ['gift', '받는 분이 직접 등록하는 선물권이 있으면 좋겠어요'],
    ['upgrade', '구매 후에 강화판을 추가하고 싶어요'],
  ];
  const panel = document.createElement('details');
  panel.className = 'box card';
  panel.dataset.sampleFeedback = '';
  const title = document.createElement('summary');
  title.textContent = '더 확인하고 싶은 게 있나요? · 선택 설문';
  const note = document.createElement('p');
  note.className = 'hint';
  note.textContent = '한 가지를 누르면 선택 항목만 통계로 전송해요. 선물권과 구매 후 추가는 수요 조사 중이에요.';
  panel.append(title, note);
  let done = false;
  function finish(reason) {
    if (done) return;
    done = true;
    try { sessionStorage.setItem(key, 'done'); } catch { /* 이번 화면에서만 숨김 */ }
    if (reason) {
      track('sample_feedback', { reason });
      const thanks = document.createElement('p');
      thanks.setAttribute('role', 'status');
      thanks.textContent = '의견을 보내 주셔서 감사합니다.';
      panel.replaceWith(thanks);
    } else panel.remove();
  }
  for (const [id, text] of choices) panel.append(button(text, () => finish(id)), ' ');
  panel.append(button('닫기', () => finish(null)));
  sample.append(panel);
  observeVisible(title, () => {
    try { sessionStorage.setItem(key, 'shown'); } catch { /* 저장 제한 */ }
    track('sample_survey_view');
    return true;
  });
}

export function initBuyerTools() {
  if (popupPreview(location.search)) return;
  const sample = document.querySelector('.rd-sample');
  if (sample) watchSurvey(sample);
  const after = document.querySelector('[data-after-purchase]');
  if (after) {
    document.addEventListener('click', event => {
      if (!after.hidden && event.target.closest('[data-purchase-download], .q-download a')) invite(after);
    });
  }
  const result = document.querySelector('#tool[data-tool="month"]');
  if (result) {
    result.addEventListener('toggle', event => {
      const comparison = event.target;
      if (comparison.id !== 'compare' || !comparison.open || comparison.querySelector('[data-calendar-file]')) return;
      const calendar = calendarButton();
      calendar.dataset.calendarFile = '';
      comparison.append(calendar);
    }, true);
  }
}
