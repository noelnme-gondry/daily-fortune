import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Zip, ZipPassThrough } from 'fflate';
import { chromium } from 'playwright-core';
import { memberReports } from './group-order.js';
import { LEGACY_BUNDLE_READINGS } from '../domain/fortune-products.js';
import { PurchaseError } from './fortune-report.js';
import { dressBook, PAPER_STYLE } from './bundle-book.js';
import { dressReading } from './premium-report.js';
import { bookYearLabel } from '../domain/book-edition.js';

const require = createRequire(import.meta.url);
const assetOrigin = 'https://fortune-print.invalid';
const fonts = ['gowun-batang/400', 'gowun-batang/700', 'gowun-dodum/400'];
const printStyle = `
  @page { size:A4; margin:15mm 15mm 17mm; }
  html, body { background:white; }
  .download-report { line-height:1.7; } .download-report + .download-report { break-before:page; }
  .reading-cover { padding-bottom:16px; } .reading-chapter { padding-block:24px; }
  .download-report :is(h1,h2,h3,h4,summary,dt) { break-after:avoid-page; }
  .reading-footer,.download-report tr,.download-report .mcard,.download-report .report-head,.download-report .reading-exercise { break-inside:avoid; }
  .reading-footer { margin-top:12px; } .chart-card,.chart-body { display:block; }
  .chart-head,.chart-start { margin-bottom:12px; }
  .chart-body .pillar-table-wrap { overflow:visible; break-inside:avoid; }
  .chart-body .meta { margin:14px 0; break-inside:avoid; } .download-report .box:has(>.chart-svg) { break-inside:avoid; }
`;

class MissingPdfFonts extends PurchaseError {}

async function openBrowser(retryFonts) {
  const custom = process.env.PLAYWRIGHT_CHROMIUM_PATH;
  if (custom && (!retryFonts || process.platform !== 'linux')) return chromium.launch({ executablePath:custom });
  if (process.platform !== 'linux') return chromium.launch();
  const { default: binary } = await import('@sparticuz/chromium');
  // Linux에서 지정한 브라우저도 글꼴 로딩 실패로 재시도할 때는 내장 글꼴 설정만 빌린다.
  const bundled = await binary.executablePath();
  // 배포 서버(Railway)에는 시스템 글꼴이 없다. 글꼴 설정이 비면 Chromium이 웹 글꼴까지 쓰지 못해
  // 글자가 하나도 없는 PDF가 나오므로, 내장 Chromium이 함께 푼 글꼴 설정을 항상 쓰게 한다.
  return chromium.launch({ args:custom ? [] : binary.args, executablePath:custom || bundled, env:{ ...process.env, FONTCONFIG_FILE:join(tmpdir(), 'fonts', 'fonts.conf') } });
}

// Chromium 안에서 멈춘 단계는 스스로 끝나지 않는다(글꼴 대기·PDF 출력에는 시간 제한이 없다).
// 정해진 시간 안에 끝나지 않으면 오류로 바꿔, 브라우저를 새로 띄워 다시 시도하게 하고 다운로드가 끝없이 걸려 있지 않게 한다.
function within(promise, ms, stage) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => {
      console.error(`[pdf] ${stage} did not finish within ${ms / 1000}s`);
      reject(new PurchaseError('PDF를 만드는 데 시간이 오래 걸리고 있습니다. 잠시 후 다시 다운로드해 주세요.', 503));
    }, ms);
    timer.unref();
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// 늦게라도 뜬 브라우저는 닫아, 시간 제한에 걸린 실행이 메모리를 붙잡고 남지 않게 한다.
async function launchBrowser(retryFonts) {
  const launching = openBrowser(retryFonts);
  try { return await within(launching, 90000, 'launch'); }
  catch (err) { launching.then(browser => browser.close()).catch(() => {}); throw err; }
}

// 죽은 Chromium에 보낸 요청은 끝나지 않을 수 있다. 연결이 끊기면 바로 오류로 바꿔 다시 시도하게 한다.
function whileConnected(browser, promise) {
  let onGone;
  const gone = new Promise((_, reject) => {
    onGone = () => {
      console.error('[pdf] browser disconnected');
      reject(new PurchaseError('PDF를 만드는 중 문제가 생겼습니다. 잠시 후 다시 다운로드해 주세요.', 503));
    };
    browser.once('disconnected', onGone);
  });
  return Promise.race([promise, gone]).finally(() => browser.off('disconnected', onGone));
}
// 닫기가 끝나지 않아도 다음 사람의 차례는 넘긴다.
const closeQuietly = target => target && within(target.close(), 10000, 'close').catch(() => {});

// 웹 글꼴이 하나도 적용되지 않았으면 빈 PDF를 보내지 않고 다시 시도하도록 알린다.
async function fontsReady(page, family = /Gowun/) {
  const loaded = await within(page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family);
  }), 30000, 'fonts');
  if (!loaded.some(name => family.test(name))) throw new MissingPdfFonts('PDF 글꼴을 불러오지 못했습니다. 잠시 후 다시 다운로드해 주세요.', 503);
}

// 고운 글꼴에는 한자가 없다. 한자 범위만 같은 글꼴 이름에 이어 붙여 壬·水 같은 글자가 빈칸으로 나오지 않게 한다.
// 글꼴 파일은 Noto Serif KR에서 KS X 1001 한자를 잘라 낸 것이다(src/server/fonts/README.txt).
const hanjaFile = fileURLToPath(new URL('./fonts/hanja-serif.woff2', import.meta.url));
// 굵기도 고운 글꼴과 똑같이 맞춰야 같은 글꼴 묶음으로 합쳐진다(범위로 쓰면 한글 글꼴을 밀어낸다).
const hanjaCss = [['Gowun Batang', 400], ['Gowun Batang', 700], ['Gowun Dodum', 400]].map(([family, weight]) => `@font-face { font-family: '${family}'; font-style: normal; font-weight: ${weight}; font-display: block; src: url(${assetOrigin}/hanja-serif.woff2) format('woff2'); unicode-range: U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF; }`).join('\n');
// 운세책의 본문·제목은 사이트와 같은 글꼴을 쓴다. 여기에 없는 이름 글자와 한자는 고운 글꼴이 잇는다.
const brandFiles = { '/medium.woff2': 'Medium.woff2', '/extrabold.woff2': 'ExtraBold.woff2' };
const brandCss = [['medium', '400 599'], ['extrabold', '600 950']].map(([file, weight]) => `@font-face { font-family: Pretendard; font-weight: ${weight}; font-display: block; src: url(${assetOrigin}/${file}.woff2) format('woff2'); }`).join('\n');
const fontLinks = [...fonts, 'hanja'].map(font => `<link rel="stylesheet" href="${assetOrigin}/${font}.css">`).join('');

async function fontRoute(route) {
  const url = new URL(route.request().url());
  if (url.origin === assetOrigin && url.pathname === '/hanja.css') return route.fulfill({ body:hanjaCss, contentType:'text/css', headers:{'Access-Control-Allow-Origin':'*'} });
  if (url.origin === assetOrigin && url.pathname === '/hanja-serif.woff2') return route.fulfill({ body:await readFile(hanjaFile), contentType:'font/woff2', headers:{'Access-Control-Allow-Origin':'*'} });
  if (url.origin === assetOrigin && brandFiles[url.pathname]) return route.fulfill({ body:await readFile(fileURLToPath(new URL('../../public/myod/' + brandFiles[url.pathname], import.meta.url))), contentType:'font/woff2', headers:{'Access-Control-Allow-Origin':'*'} });
  if (url.origin !== assetOrigin || !/^\/(gowun-batang|gowun-dodum)\/(400\.css|700\.css|files\/[\w.-]+\.woff2?)$/.test(url.pathname)) return route.abort();
  const file = require.resolve('@fontsource' + url.pathname);
  return route.fulfill({ body:await readFile(file), contentType:file.endsWith('.css') ? 'text/css' : file.endsWith('.woff2') ? 'font/woff2' : 'font/woff', headers:{'Access-Control-Allow-Origin':'*'} });
}

const printPdf = page => within(page.pdf({ format:'A4', preferCSSPageSize:true, printBackground:true, outline:true }), 90000, 'print');

// 운세책은 그대로 인쇄한다. 외부 글꼴 주소는 내장 글꼴로 바꾸고, 인쇄용 문서에 맞지 않는 CSP 메타는 뺀다.
async function bookPdf(page, html) {
  const local = dressBook(html).replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^"]*">/, () => fontLinks + `<style>${brandCss}</style>`);
  await page.setContent(local);
  await fontsReady(page, /Pretendard/);
  return printPdf(page);
}

// 한 편짜리 풀이(궁합 등): 저장본을 인쇄하며 접힌 내용을 모두 펼친다.
async function singlePdf(page, html) {
  const source = html.includes('data-reading-version="2"') ? dressReading(html) : html;
  const local = source.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^"]*">/, fontLinks).replace('</style>', `\n${brandCss}\n${printStyle}</style>`);
  await page.setContent(local);
  await page.evaluate(() => { for (const detail of document.querySelectorAll('details')) detail.open = true; });
  await fontsReady(page);
  return printPdf(page);
}

async function personPdf(page, member) {
  return reportsPdf(page, memberReports(member));
}
// 운세책(book) 또는 예전 묶음의 세 풀이(tojeong·lifetime·annual)를 한 PDF로
async function reportsPdf(page, reports) {
  if (reports.book) return bookPdf(page, reports.book);
  const ids = LEGACY_BUNDLE_READINGS.map(part => part.id);
  const first = reports[ids[0]];
  const saved = first.match(/<style>([\s\S]*?)<\/style>/)[1];
  // 과거 세 편 묶음은 자체 서식을 보존하고, 인쇄용 쪽수가 없을 때만 공통 서식을 보탠다.
  const style = saved.includes('@bottom-right') ? saved : PAPER_STYLE + '\n' + saved;
  const books = ids.map(id => reports[id].match(/<main\b[\s\S]*?<\/main>/)[0]);
  await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8"><title>내 운세책</title>${fontLinks}<style>${style}\n${printStyle}</style><body>${books.join('')}</body></html>`);
  await page.evaluate(ids => {
    document.querySelectorAll('main').forEach((book, i) => {
      for (const el of book.querySelectorAll('[id]')) el.id = ids[i] + '-' + el.id;
      for (const a of book.querySelectorAll('a[href^="#"]')) a.setAttribute('href', '#' + ids[i] + '-' + a.hash.slice(1));
      for (const detail of book.querySelectorAll('details')) detail.open = true;
    });
  }, ids);
  await fontsReady(page);
  return printPdf(page);
}

const safeName = name => name.replace(/[\\/:"*?<>|\p{Cc}]/gu, '_');

// Chromium 한 개가 운세책을 찍는 동안 1GB 가까이 쓴다. 서버 메모리를 넘으면 서버가 통째로 재시작되어
// 받던 다운로드가 끊기고 다음 다운로드도 실패하므로, 기본은 한 번에 한 건만 만들고 나머지는 줄을 세운다.
// 줄이 너무 길 때만 잠시 후 다시 받으라고 알린다. 메모리가 넉넉하면 PDF_CONCURRENCY로 늘린다.
const MAX_ACTIVE = Math.max(1, Number(process.env.PDF_CONCURRENCY) || 1), MAX_WAITING = 8;
let active = 0;
const waiting = [];
async function acquirePrintSlot() {
  if (active < MAX_ACTIVE) { active++; return; }
  if (waiting.length >= MAX_WAITING) throw new PurchaseError('PDF를 만드는 사람이 많습니다. 잠시 후 다시 다운로드해 주세요.', 503);
  await new Promise(resolve => waiting.push(resolve));
}
function releasePrintSlot() {
  const next = waiting.shift();
  if (next) next(); else active--;
}
// 출력 한 건(한 사람)마다 브라우저를 새로 띄우고, 실패하면 한 번 더 시도한다.
// 서버용 Chromium은 한 프로세스로 돌아, 페이지를 닫고 다시 열면 죽거나 그대로 멈춘다. 띄우는 데는 0.1초도 걸리지 않는다.
async function withPrinter(res, task) {
  await acquirePrintSlot();
  // 줄을 서는 동안 받는 사람이 창을 닫거나 다시 눌렀으면 만들지 않는다.
  if (res.destroyed) { releasePrintSlot(); return; }
  async function openPage(browser) {
    const page = await browser.newPage({ javaScriptEnabled:false, serviceWorkers:'block' });
    await page.route('**/*', fontRoute);
    await page.emulateMedia({ media:'print' });
    return page;
  }
  async function print(render) {
    let retryFonts = false;
    for (let attempt = 1; ; attempt++) {
      let browser, page;
      try {
        browser = await launchBrowser(retryFonts);
        page = await within(whileConnected(browser, openPage(browser)), 30000, 'page');
        return await whileConnected(browser, render(page));
      } catch (err) {
        if (attempt >= 2) throw err;
        retryFonts = err instanceof MissingPdfFonts;
      } finally {
        if (browser?.isConnected()) await closeQuietly(page);
        await closeQuietly(browser);
      }
    }
  }
  try {
    return await task(print);
  } finally {
    releasePrintSlot();
  }
}

export function memberPdfName({ index, name, targetYear, tojeongYear }, inZip = false) {
  const years = bookYearLabel(targetYear, tojeongYear);
  return `${index}. ${safeName(name)}${inZip ? '' : ' 운세책'}${years ? ' · ' + years : ''}.pdf`;
}

// entries: [{ index, name }], load(index): 저장된 사람별 풀이. 사람마다 PDF 한 개를 순번 이름으로 담는다.
export async function sendGroupZip({ id, entries, load }, res) {
  if (!entries?.length) throw new PurchaseError('먼저 운세를 볼 사람을 등록해 주세요.', 404);
  const range = entries.length === 1 ? `${entries[0].index}` : `${entries[0].index}-${entries.at(-1).index}`;
  await withPrinter(res, async print => {
    // 첫 사람 PDF가 끝나기 전에 다운로드를 시작시켜, 기다리는 동안 멈춘 것처럼 보이지 않게 한다.
    res.attachment(`fortune-bundle-${id.slice(-8)}-${range}.zip`);
    res.flushHeaders();
    const chunks = [];
    const archive = new Zip((err, data) => { if (err) throw err; chunks.push(data); });
    async function* files() {
      for (const entry of entries) {
        if (res.destroyed) return;
        const member = await load(entry.index);
        const pdf = await print(page => personPdf(page, member));
        const file = new ZipPassThrough(memberPdfName({ ...member, index: entry.index, name: entry.name }, true));
        archive.add(file); file.push(pdf, true);
        yield* chunks.splice(0);
      }
      archive.end();
      yield* chunks;
    }
    await pipeline(Readable.from(files()), res);
  });
}

export function orderPdfName(order) {
  const title = order.title.replace(/ · .*$/, '');
  // 추가판 역시 reports.book으로 전달되므로 실제로 인쇄할 판본을 확인한다.
  const years = order.reports?.book?.includes('data-book-version="1"')
    ? bookYearLabel(order.targetYear, order.tojeongYear) : '';
  return safeName(years ? `${title} · ${years}` : title) + '.pdf';
}

// 단건 주문의 PDF: 운세책, 예전 묶음(세 풀이), 궁합 같은 한 편짜리 풀이 모두 PDF로 받는다.
export async function sendOrderPdf(order, html, res) {
  await withPrinter(res, async print => {
    const pdf = await print(page => order.reports ? reportsPdf(page, order.reports) : singlePdf(page, html));
    const name = orderPdfName(order);
    const encoded = encodeURIComponent(name).replace(/['()*!]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    res.set('Content-Disposition', `attachment; filename="fortune-book.pdf"; filename*=UTF-8''${encoded}`);
    res.type('application/pdf').send(pdf);
  });
}

export async function sendMemberPdf(member, res, { anonymous = false } = {}) {
  await withPrinter(res, async print => {
    const pdf = await print(page => personPdf(page, member));
    // 한글만 든 기본 filename은 '?'로 바뀌어 Chromium이 무시한다. 영문 대체 이름과 UTF-8 이름을 함께 보낸다.
    if (anonymous) return res.attachment('myod-book.pdf').type('application/pdf').send(pdf);
    const name = memberPdfName(member);
    const encoded = encodeURIComponent(name).replace(/['()*!]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    res.set('Content-Disposition', `attachment; filename="fortune-person-${member.index}.pdf"; filename*=UTF-8''${encoded}`);
    res.type('application/pdf').send(pdf);
  });
}
