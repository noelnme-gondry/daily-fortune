import { setImmediate } from 'node:timers/promises';

// 정적 빌드와 두 HTTP 서버가 같은 경로와 언어를 제공한다.
export const searchFiles = new Map([
  ['/sitemap.xml', ['sitemap', 'application/xml']],
  ['/robots.txt', ['robots', 'text/plain']],
  ['/ads.txt', ['adsTxt', 'text/plain']],
  ...['ko', 'en'].flatMap(lang => {
    const prefix = lang === 'en' ? '/en' : '';
    return [
      [prefix + '/rss.xml', ['rss', 'application/rss+xml', lang]],
      [prefix + '/llms.txt', ['llms', 'text/plain', lang]],
      [prefix + '/llms-full.txt', ['llmsFull', 'text/plain', lang]],
    ];
  }),
]);

// 첫 수집 요청에서 수백 개의 본문을 한 번에 계산하면 결제와 일반 요청도 기다리게 된다.
// 같은 날짜·경로의 동시 요청은 한 작업을 공유하고 페이지 사이에 I/O를 처리한다.
const dailyFiles = new WeakMap();
async function renderFile(site, fn, lang) {
  if (lang) {
    let start = Date.now();
    for (const path of site.readingPaths(fn, lang)) {
      site.page(path);
      if (Date.now() - start >= 12) {
        await setImmediate();
        start = Date.now();
      }
    }
  }
  return site[fn](lang);
}

export async function serveSearchFile(site, path, res) {
  const [fn, type, lang] = searchFiles.get(path);
  if (!dailyFiles.has(site)) dailyFiles.set(site, new Map());
  const files = dailyFiles.get(site);
  if (!files.has(path)) files.set(path, renderFile(site, fn, lang).catch(error => {
    files.delete(path);
    throw error;
  }));
  const body = await files.get(path);
  if (!body) res.statusCode = 404;
  if (lang) res.setHeader('Content-Language', lang);
  res.setHeader('Content-Type', type + '; charset=utf-8');
  // 일진과 연도가 바뀌면 이전 날짜의 요약을 재사용하지 않는다.
  const nextMidnight = Date.parse(site.ctx.todayISO + 'T00:00:00+09:00') + 86400000;
  const seconds = Math.max(0, Math.floor((nextMidnight - Date.now()) / 1000));
  res.setHeader('Cache-Control', 'public, max-age=' + Math.min(3600, seconds));
  res.end(body);
}
