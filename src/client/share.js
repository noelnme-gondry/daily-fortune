// 공유: 페이지 공유 바(모든 페이지)와 결과 공유(카드 주소 + 이미지 저장). 카카오는 키가 있을 때만 켠다.
import { tr, isEnglish } from '../i18n/runtime.js';
import { track } from './analytics.js';
import { uiIcon } from '../site/icons.js';
import { BRAND } from '../content/brand.js';
import { trackedShareUrl } from '../domain/share-tracking.js';

const KAKAO_KEY = import.meta.env.VITE_KAKAO_JS_KEY || '';
const KAKAO_SDK = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.2/kakao.min.js';

let kakaoReady = null;
// 브라우저에 넘긴 클립보드 쓰기는 취소할 수 없다. 다른 결과와도 동시에 쓰지 않는다.
let writingLink = false;
function loadKakao() {
  if (kakaoReady) return kakaoReady;
  kakaoReady = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = KAKAO_SDK; s.async = true;
    s.onload = () => { try { if (!window.Kakao.isInitialized()) window.Kakao.init(KAKAO_KEY); resolve(window.Kakao); } catch (e) { reject(e); } };
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return kakaoReady;
}

const enc = encodeURIComponent;
export function resultShareHtml() {
  return `<section class="share-bar result-share" aria-label="${tr("결과 공유", "Share your result")}">
    <div class="share-heading">
      <strong class="share-k">${tr('결과 공유', 'Share your result')}</strong>
      <label class="share-anonymous" hidden><input type="checkbox" autocomplete="off"> ${tr('이름 없이 공유', 'Share without names')}</label>
    </div>
    <div class="share-content" data-share-preview role="status" aria-atomic="true">
      <strong class="share-preview"></strong>
      <p class="share-scope"><b></b> · <span></span></p>
    </div>
    <div class="share-files">
      <button class="sbtn strong" type="button" data-share="copy">${tr("링크 복사", "Copy link")}</button>
      <button class="sbtn" type="button" data-share="image">${tr("이미지 저장", "Save image")}</button>
    </div>
    <div class="share-channels">
      ${navigator.share ? `<button class="sbtn" type="button" data-share="native">${tr('공유하기', 'Share')}</button>` : ''}
      ${KAKAO_KEY ? `<button class="sbtn kakao" type="button" data-share="kakao">${tr('카카오톡', 'KakaoTalk')}</button>` : ''}
      <button class="sbtn" type="button" data-share="x" aria-label="${tr('X에 공유', 'Share on X')}">${tr('공유', 'Share')}</button>
      <button class="sbtn" type="button" data-share="facebook">${tr('페이스북', 'Facebook')}</button>
    </div>
    <span class="toast" role="status" aria-live="polite"></span>
  </section>`;
}

// el: 공유 바, opts: { url, title, text, kind, card }
export function wireShare(el, original, anonymous = null) {
  el.querySelectorAll('[data-share]').forEach((button) => { if (!button.querySelector('svg')) button.insertAdjacentHTML('afterbegin', uiIcon(button.dataset.share)); });
  const say = (m) => { const t = el.querySelector('.toast'); if (t) t.textContent = m; };
  const toggle = el.querySelector('.share-anonymous input');
  const selected = () => anonymous && toggle?.checked ? anonymous : original;
  let copying = null, lastCopy = null;
  const scopeNotice = () => {
    if (copying) return tr('링크를 복사하고 있습니다.', 'Copying link…');
    if (!lastCopy || lastCopy === selected()) return '';
    return lastCopy === anonymous
      ? tr('앞서 복사한 링크는 이름 없이 만들었습니다. 현재 설정으로 다시 복사해 주세요.', 'The previous link was copied without names. Copy again to use the current setting.')
      : tr('앞서 복사한 링크에는 이름이 포함돼 있습니다. 이름 없이 공유하려면 다시 복사해 주세요.', 'The previous link includes the name. Copy again to share without names.');
  };
  if (toggle) {
    toggle.parentElement.hidden = !anonymous;
    const chart = original.kind === 'manse' || original.kind === 'life';
    el.querySelector('.share-scope span').textContent = chart
      ? tr('링크에는 일주, 이미지에는 일주와 해설이 담겨요. 생년월일시와 전체 원국, 일간 강약은 빠져요.',
        'The link shows your day pillar. The image adds its reading. Both omit birth details, your full chart and Day Master strength.')
      : original.kind === 'year'
        ? tr('링크에 운세 연도, 총점과 한 줄 풀이가 보여요. 이미지에는 상위 세 분야 점수도 보여요. 생년월일시와 구매한 PDF는 빠져요.',
          'The link shows the reading year, overall score and headline. The image adds the three highest area scores. Both omit birth details and purchased PDFs.')
        : tr('공유 링크에 생년월일시는 담기지 않아요.', 'Shared links omit birth dates and times.');
    const preview = () => {
      const scope = anonymous && !toggle.checked ? tr('이름 포함', 'Names included') : tr('이름 제외', 'No names');
      el.querySelector('.share-preview').textContent = selected().title;
      el.querySelector('.share-scope b').textContent = scope;
      say(scopeNotice());
    };
    toggle.addEventListener('change', preview);
    preview();
  }
  const urlFor = (opts, method) => trackedShareUrl(opts.url, method, opts.kind || 'page');
  const socialUrl = (opts, method) => method === 'x'
    ? `https://twitter.com/intent/tweet?text=${enc(opts.title)}&url=${enc(urlFor(opts, method))}`
    : `https://www.facebook.com/sharer/sharer.php?u=${enc(urlFor(opts, method))}`;
  // 공개 페이지 링크는 유지하되, 개인 결과 URL은 GA 자동 이탈 클릭 수집 대상인 href에 넣지 않는다.
  for (const method of ['x', 'facebook']) {
    const link = el.querySelector(`a[data-share="${method}"]`);
    if (link) link.href = socialUrl(original, method);
  }
  if (KAKAO_KEY) { const k = el.querySelector('[data-share="kakao"]'); if (k) k.hidden = false; }
  if (navigator.share) { const n = el.querySelector('[data-share="native"]'); if (n) n.hidden = false; }
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-share]');
    if (!b) return;
    const method = b.dataset.share;
    if (method === 'copy' && writingLink) {
      e.preventDefault();
      say(copying ? scopeNotice() : tr('이전 링크를 복사 중입니다. 잠시 후 새 링크를 다시 복사해 주세요.', 'The previous link is still being copied. Try again shortly.'));
      return;
    }
    const opts = selected();
    // 공유 준비 중 입력이 바뀌거나 이름을 제외한 경우 이전 결과를 넘기지 않는다.
    const current = () => el.isConnected && selected() === opts;
    if (!current()) { e.preventDefault(); return; }
    const url = urlFor(opts, method);
    track('share', { method, content_type: opts.kind || 'page', item_id: location.pathname });
    const outcome = (status, completionType) => track(`share_${status}`, {
      method, content_type: opts.kind || 'page', item_id: location.pathname,
      ...(completionType ? { completion_type: completionType } : {}),
    });
    if ((method === 'x' || method === 'facebook') && b.tagName === 'BUTTON') {
      window.open(socialUrl(opts, method), '_blank', 'noopener,noreferrer');
      outcome('handoff', 'external_window');
      return;
    }
    if (method === 'x' || method === 'facebook' || method === 'band') { outcome('handoff', 'external_link'); return; }
    e.preventDefault();
    if (method === 'copy') {
      writingLink = true;
      copying = opts;
      b.setAttribute('aria-disabled', 'true');
      say(scopeNotice());
      try {
        await navigator.clipboard.writeText(url);
        lastCopy = opts;
        copying = null;
        if (el.isConnected) say(scopeNotice() || tr('링크를 복사했습니다.', 'Link copied.'));
        outcome('complete', 'clipboard');
      } catch {
        copying = null;
        outcome('failed');
        if (el.isConnected) say([tr('링크를 복사하지 못했습니다.', 'The link could not be copied.'), scopeNotice()].filter(Boolean).join(' '));
        if (current()) window.prompt(tr('아래 링크를 복사하세요', 'Copy the link below'), url);
      } finally {
        writingLink = false;
        b.removeAttribute('aria-disabled');
      }
    } else if (method === 'native') {
      try { await navigator.share({ title: opts.title, text: opts.text, url }); outcome('complete', 'native_api'); }
      catch (er) { outcome(er.name === 'AbortError' ? 'cancel' : 'failed'); }
    } else if (method === 'kakao') {
      try {
        const Kakao = await loadKakao();
        if (!current()) return;
        Kakao.Share.sendDefault({
          objectType: 'feed',
          content: { title: opts.title, description: opts.text || BRAND.descriptor, imageUrl: `${location.origin}${isEnglish() ? (opts.image || '/og-default.png').replace(/\.png$/, '-en.png') : (opts.image || '/og-default.png')}?v=sun`, link: { mobileWebUrl: url, webUrl: url } },
          buttons: [{ title: opts.card ? tr("결과 보기", "View result") : tr("바로 가기", "Open page"), link: { mobileWebUrl: url, webUrl: url } }],
        });
        outcome('handoff', 'kakao_sdk');
      } catch (er) { outcome('failed'); say(tr("카카오톡 공유를 불러오지 못했습니다. 링크 복사를 이용해 주세요.", "Could not load KakaoTalk sharing. Please copy the link instead.")); }
    } else if (method === 'image' && opts.card) {
      say(tr("이미지를 만드는 중입니다…", "Creating your image…"));
      try {
        const { drawCard } = await import('./card.js');
        if (!current()) return;
        const blob = await drawCard(opts.card, opts.kind);
        if (!current()) return;
        const file = new File([blob], `${BRAND.name.replaceAll(' ', '-')}-${opts.kind || 'result'}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: opts.title }); say(''); outcome('complete', 'native_file_api'); return; }
          catch (er) { if (er.name === 'AbortError') { outcome('cancel'); say(''); return; } }
        }
        if (!current()) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = file.name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        say(tr("이미지 다운로드를 시작했습니다.", "Image download started."));
        outcome('handoff', 'download_started');
        track('share_image', { content_type: opts.kind });
      } catch (er) { outcome('failed'); say(tr("이미지를 만들지 못했습니다.", "Could not create the image.")); }
    }
  });
}

// 서버가 그린 페이지 공유 바
export function initPageShare() {
  document.querySelectorAll('[data-share-page]').forEach((el) => wireShare(el, { url: el.dataset.url, title: el.dataset.title, text: el.dataset.text, kind: 'page' }));
}
