// 운세책 팝업의 노출 규칙. 화면 코드와 테스트가 같은 기준을 쓴다.
export const POPUP_KEYS = Object.freeze({
  group: 'myod:book-popup:group',
  until: 'myod:book-popup:until',
  seen: 'myod:book-popup:seen:', // 뒤에 지면 이름을 붙여 방문(탭)마다 지면별로 기억한다.
  bought: 'myod:bought',
});
// 팝업을 보여 줄 방문자 비율. 비교가 끝나면 1로 바꾼다.
export const POPUP_SHARE = 0.5;
export const popupPreview = search => new URLSearchParams(search).get('popup') === 'show';
export const HIDE_MS = 24 * 60 * 60 * 1000;

export const hiddenForDay = (value, now = Date.now()) => {
  const until = Number(value);
  // 기기 시계를 되돌려도 하루보다 오래 숨기지 않는다.
  return until > now && until - now <= HIDE_MS;
};
export const popupGroup = (stored, random = Math.random) =>
  stored === 'popup' || stored === 'control' ? stored : random() < POPUP_SHARE ? 'popup' : 'control';
