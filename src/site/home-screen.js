import { tr } from '../i18n/runtime.js';

export function homeScreenMenu() {
  return `<button type="button" class="sbtn home-screen-menu" data-home-screen-menu hidden>${tr('홈 화면에 추가', 'Add to home screen')}</button>`;
}

export function homeScreenUi() {
  return `<aside class="home-screen-offer" data-home-screen-offer aria-labelledby="home-screen-title" hidden>
  <img src="/icon-192.png?v=seal" alt="" width="48" height="48">
  <div class="home-screen-copy">
    <h2 id="home-screen-title">${tr('내일도 운세가 궁금할 때', 'Curious about tomorrow’s fortune?')}</h2>
    <p>${tr('홈 화면에 사이트를 추가해두고 내일도 찾아보세요', 'Add this site to your home screen and come back tomorrow.')}</p>
  </div>
  <div class="home-screen-actions">
    <button class="sbtn home-screen-primary" type="button" data-home-screen-primary></button>
    <button class="link-btn" type="button" data-home-screen-dismiss>${tr('나중에', 'Later')}</button>
  </div>
</aside>
<dialog id="home-screen-help" class="home-screen-help" aria-labelledby="home-screen-help-title">
  <div class="dialog-bar"><h2 id="home-screen-help-title">${tr('홈 화면에 추가하는 방법', 'How to add this site')}</h2><button class="sbtn" type="button" data-close-dialog autofocus>${tr('닫기', 'Close')}</button></div>
  <ol data-home-screen-ios hidden>
    <li>${tr('브라우저에서 공유 버튼을 누르세요.', 'Tap Share in your browser.')}</li>
    <li>${tr('홈 화면에 추가를 선택하세요. 메뉴에 없으면 공유 옵션을 더 펼쳐 보세요.', 'Choose Add to Home Screen. If it is out of view, expand the share options.')}</li>
    <li>${tr('웹 앱으로 열기가 보이면 켜고 추가를 누르세요.', 'If Open as Web App is available, turn it on, then tap Add.')}</li>
  </ol>
  <ol data-home-screen-chrome hidden>
    <li data-home-screen-android>${tr('Chrome의 ⋮ 메뉴에서 홈 화면에 추가를 선택하세요. 설치가 보이면 선택하세요.', 'Open Chrome’s ⋮ menu and choose Add to home screen. Select Install if available.')}</li>
    <li data-home-screen-desktop>${tr('Chrome의 ⋮ 메뉴에서 ‘전송, 저장 및 공유’를 열고 ‘페이지를 앱으로 설치’를 선택하세요.', 'In Chrome’s ⋮ menu, open Cast, save, and share, then choose Install page as app.')}</li>
    <li>${tr('브라우저에 표시되는 안내에 따라 추가를 마치세요.', 'Follow Chrome’s instructions to finish adding the site.')}</li>
  </ol>
</dialog>`;
}
