import { searchFiles, serveSearchFile } from './src/site/search-files.js';
// 운영 서버(Railway): 빌드에서 복원한 과거 해시 자산도 dist/assets에서 원래 바이트로 제공한다.
// 페이지 HTML은 현재 manifest로 한국 날짜 기준으로 즉석 렌더링해 하루 동안 캐시한다.
// 오늘·내일·띠별 오늘의 운세처럼 날짜가 바뀌는 페이지도 재배포 없이 매일 갱신된다.
import express from 'express';
import compression from 'compression';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSite } from './src/site/render.js';
import { siteUrl } from './src/site/util.js';
import { readAssets } from './src/site/assets.js';
import { todayKST, isoDate } from './src/engine/core.js';
import { BRAND } from './src/content/brand.js';
import { handleLanguage } from './src/site/language-middleware.js';
import { createCommerceRouter } from './src/server/fortune-commerce.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const assets = readAssets(dist);
const PORT = process.env.PORT || 3000;
const SITE = siteUrl();
const canonicalHost = process.env.SITE_URL ? new URL(SITE).host : null;

let cache = { day: '', site: null, html: new Map() };
function current() {
  const day = isoDate(todayKST());
  if (cache.day !== day) cache = { day, site: createSite({ site: SITE, assets }), html: new Map() };
  return cache;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(compression());
app.use('/api/commerce', createCommerceRouter());

// 헬스 체크 (railway.json healthcheckPath)
app.get('/healthz', (req, res) => res.type('text').send('ok'));

// SITE_URL을 지정했다면 다른 호스트(예: *.up.railway.app)로 들어온 요청을 정식 주소로 보낸다
app.use((req, res, next) => {
  if (canonicalHost && req.hostname && req.headers.host !== canonicalHost && !/^(localhost|127\.0\.0\.1)/.test(req.hostname)) {
    return res.redirect(301, `${SITE}${req.originalUrl}`);
  }
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));

app.get(/.*/, (req, res, next) => {
  if (!searchFiles.has(req.path)) return next();
  return serveSearchFile(current().site, req.path, res);
});

// 공유 카드: 쿼리마다 다르므로 캐시하지 않는다
app.use((req, res, next) => {
  if (!handleLanguage(req, res, current().site)) next();
});
app.get(['/share/', '/en/share/'], (req, res) => {
  const q = new URLSearchParams(req.originalUrl.split('?')[1] || '');
  res.type('html').send(current().site.renderShare(q, req.path.startsWith('/en/') ? 'en' : 'ko'));
});

app.get(/.*/, (req, res, next) => {
  const p = req.path;
  if (/\.[a-z0-9]+$/i.test(p)) return next();
  if (!p.endsWith('/') && (current().site.has(p + '/') || current().site.redirect(p + '/'))) {
    const q = req.originalUrl.slice(req.path.length);
    return res.redirect(301, `${p}/${q}`);
  }
  const c = current();
  const moved = c.site.redirect(p);
  if (moved) return res.redirect(301, `${moved}${req.originalUrl.slice(req.path.length)}`);
  let html = c.html.get(p);
  if (!html) {
    html = c.site.render(p);
    if (!html) return next();
    c.html.set(p, html);
  }
  if (!res.getHeader('Cache-Control')) res.set('Cache-Control', 'public, max-age=300');
  res.type('html').send(html);
});

// favicon·og 이미지 등 public 파일
const publicFiles = express.static(dist, { index: false, redirect: false, maxAge: '1d' });
app.use((req, res, next) => {
  // 빌드 뒤 비활성화된 상품이나 이전 날짜의 HTML도 정적 파일로 노출하지 않는다.
  let path;
  try { path = decodeURIComponent(req.path); } catch { return next(); }
  if (/\.html?\/*$/i.test(path)) return next();
  publicFiles(req, res, next);
});
app.use((req, res) => {
  const lang = req.path.startsWith('/en/') ? 'en' : 'ko';
  res.set('X-Robots-Tag', 'noindex').set('Content-Language', lang).status(404).type('html').send(current().site.notFound(lang));
});

const server = app.listen(PORT, () => console.log(`${BRAND.name} 서버가 ${server.address().port} 포트에서 실행 중입니다 (${SITE})`));
