import { LANGUAGE_COOKIE, languagePath, languageRedirect } from './locale.js';

// Shared by Vite and the production server so tests exercise the real policy.
export function handleLanguage(req, res, site) {
  if (!['GET', 'HEAD'].includes(req.method)) return false;
  const url = new URL(req.url, 'http://localhost');
  const clean = url.pathname.replace(/\/index\.html$/, '/');
  const path = clean.endsWith('/') ? clean : `${clean}/`;
  const hasPath = (candidate) => site.has(candidate) || candidate === '/share/' || candidate === '/en/share/' || !!site.redirect(candidate);
  if (!hasPath(path)) return false;
  // Even a Korean response depends on the request's preferences. Never allow a
  // shared cache to reuse one visitor's decision for a different visitor.
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Vary', 'Accept-Language, Cookie, User-Agent');
  const explicit = url.searchParams.get('lang');
  const legacyLanguageLink = explicit === 'ko' || explicit === 'en';
  let target;
  if (legacyLanguageLink) {
    url.searchParams.delete('lang');
    const localized = languagePath(path, explicit);
    target = `${site.redirect(localized) || localized}${url.search}`;
    res.setHeader('Set-Cookie', `${LANGUAGE_COOKIE}=${explicit}; Path=/; Max-Age=31536000; SameSite=Lax`);
  } else {
    target = languageRedirect({ path, search: url.search, cookie: req.headers.cookie, acceptLanguage: req.headers['accept-language'], userAgent: req.headers['user-agent'], hasPath });
  }
  // index.html은 빌드 때 생성된 사본이다. 날짜와 판매 설정은 항상 현재 경로에서 읽는다.
  const staticCopy = clean !== url.pathname;
  const permanent = legacyLanguageLink || (!target && staticCopy);
  if (!target && staticCopy) target = (site.redirect(path) || path) + url.search;
  if (!target) {
    res.setHeader('Content-Language', path.startsWith('/en/') ? 'en' : 'ko');
    if (/^\/(?:en\/)?(?:share|shop\/(?:orders|result))\/$/.test(path)) {
      res.setHeader('X-Robots-Tag', 'noindex, noarchive, nosnippet');
    }
    return false;
  }
  res.statusCode = permanent ? 301 : 302;
  res.setHeader('Location', target);
  res.end();
  return true;
}
