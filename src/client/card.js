// 결과 이미지 카드(1080×1350 PNG)를 캔버스로 그린다. 인스타그램 스토리·메신저 공유용.
import { BRAND } from '../content/brand.js';
import { tr, isEnglish } from '../i18n/runtime.js';
const C = { bg: '#f4f1ea', paper: '#fbf9f4', ink: '#1c1b19', ink2: '#5e5a52', line: '#d9d2c4', accent: '#1c1b19', seal: '#b8371f' };
const DISPLAY = 'Hahmlet, "Noto Serif KR", serif';
const BODY = '"IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

function wrap(ctx, text, maxW) {
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= maxW) { cur = t; continue; }
    if (cur) lines.push(cur);
    if (ctx.measureText(w).width <= maxW) { cur = w; continue; }
    let part = '';
    for (const ch of w) { if (ctx.measureText(part + ch).width > maxW) { lines.push(part); part = ch; } else part += ch; }
    cur = part;
  }
  if (cur) lines.push(cur);
  return lines;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 토정비결은 제목 아래에 괘와 풀이 기간 두 줄이 있다. 긴 첫 문장도 그 위에 맞춘다.
export function cardTitleLines(ctx, title, maxW, kind) {
  const english = isEnglish();
  let size = english ? 46 : 54;
  const limit = english ? 5 : 4;
  let lines;
  do {
    ctx.font = `700 ${size}px ${DISPLAY}`;
    lines = wrap(ctx, title, maxW);
    if (kind !== 'tojeong') return lines.slice(0, 3);
    if (lines.length <= limit) return lines;
    size -= 2;
  } while (size >= 32);
  const visible = lines.slice(0, limit);
  const words = visible.pop().split(' ');
  while (words.length && ctx.measureText(words.join(' ') + '…').width > maxW) words.pop();
  return [...visible, words.join(' ') + '…'];
}

export async function drawCard(data, kind) {
  try { await Promise.all([document.fonts.load(`700 120px ${DISPLAY}`), document.fonts.load(`500 40px ${BODY}`), document.fonts.load('900 60px "Noto Serif KR"')]); } catch (e) { /* 기본 글꼴로 그림 */ }
  const W = 1080, H = 1350, M = 64;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  roundRect(ctx, M, M, W - 2 * M, H - 2 * M, 36); ctx.fillStyle = C.paper; ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 3; ctx.stroke();
  const logo = new Image();
  logo.src = '/icon-192.png?v=seal';
  try { await logo.decode(); ctx.drawImage(logo, M + 60, M + 64, 112, 112); } catch (e) { /* 로고를 불러오지 못해도 결과와 브랜드명은 표시한다. */ }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const x = M + 64, maxW = W - 2 * M - 128;
  let y = M + 290;
  ctx.fillStyle = C.ink2; ctx.font = `500 40px ${BODY}`;
  for (const l of wrap(ctx, data.kicker, maxW).slice(0, 2)) { ctx.fillText(l, x, y); y += 54; }
  y += 70;
  let size = 132;
  ctx.font = `700 ${size}px ${DISPLAY}`;
  while (ctx.measureText(data.big).width > maxW && size > (isEnglish() ? 32 : 64)) { size -= 6; ctx.font = `700 ${size}px ${DISPLAY}`; }
  ctx.fillStyle = C.accent; ctx.fillText(data.big, x, y);
  y += 96;
  ctx.fillStyle = C.ink;
  for (const l of cardTitleLines(ctx, data.title, maxW, kind)) { ctx.fillText(l, x, y); y += isEnglish() ? 62 : 74; }
  if (data.subtitle) {
    ctx.font = `500 38px ${BODY}`;
    for (const line of wrap(ctx, data.subtitle, maxW)) { ctx.fillText(line, x, y); y += 52; }
  }
  if (data.lines && data.lines.length) {
    y += 30;
    ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + maxW, y); ctx.stroke();
    y += 70;
    const rowGap = Math.min(70, (H - M - 170 - y) / Math.max(1, data.lines.slice(0, 4).length - 1));
    for (const [k, v] of data.lines.slice(0, 4)) {
      if (isEnglish()) {
        const column = 290;
        ctx.fillStyle = C.ink2; ctx.font = `500 28px ${BODY}`;
        ctx.fillText(k, x, y, column - 24);
        ctx.fillStyle = C.ink; ctx.font = `600 32px ${BODY}`;
        ctx.fillText(v, x + column, y, maxW - column);
        y += rowGap;
        continue;
      }
      ctx.fillStyle = C.ink2; ctx.font = `500 36px ${BODY}`; ctx.fillText(k, x, y);
      ctx.fillStyle = C.ink; ctx.font = `600 40px ${BODY}`;
      const vl = wrap(ctx, v, maxW - 200);
      vl.slice(0, 2).forEach((l, i) => ctx.fillText(l, x + 200, y + i * 50));
      y += 60 + (Math.min(vl.length, 2) - 1) * 50;
    }
  }
  ctx.fillStyle = C.ink2; ctx.font = `500 34px ${BODY}`;
  ctx.fillText(BRAND.name, x, H - M - 82);
  ctx.font = `400 24px ${BODY}`;
  ctx.fillText(location.host, x, H - M - 42);
  ctx.fillStyle = C.seal; ctx.font = `600 32px ${BODY}`;
  const cta = tr('나도 해 보기 →', 'Try your reading →');
  ctx.fillText(cta, x + maxW - ctx.measureText(cta).width, H - M - 70);
  return new Promise((res) => cv.toBlob(res, 'image/png'));
}
