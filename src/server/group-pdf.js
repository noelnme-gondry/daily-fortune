import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Zip, ZipPassThrough } from 'fflate';
import { chromium } from 'playwright-core';
import { memberReports } from './group-order.js';
import { LEGACY_BUNDLE_READINGS } from '../domain/fortune-products.js';
import { PurchaseError } from './fortune-report.js';

const require = createRequire(import.meta.url);
const assetOrigin = 'https://fortune-print.invalid';
const fonts = ['gowun-batang/400', 'gowun-batang/700', 'gowun-dodum/400'];
const printStyle = `
  @page { size:A4; margin:15mm 16mm 17mm; @bottom-right { content:counter(page); font:9pt 'Gowun Dodum',sans-serif; } }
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

async function openBrowser() {
  if (process.env.PLAYWRIGHT_CHROMIUM_PATH) return chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH });
  if (process.platform !== 'linux') return chromium.launch();
  const { default: binary } = await import('@sparticuz/chromium');
  return chromium.launch({ args:binary.args, executablePath:await binary.executablePath() });
}

async function fontRoute(route) {
  const url = new URL(route.request().url());
  if (url.origin !== assetOrigin || !/^\/(gowun-batang|gowun-dodum)\/(400\.css|700\.css|files\/[\w.-]+\.woff2?)$/.test(url.pathname)) return route.abort();
  const file = require.resolve('@fontsource' + url.pathname);
  return route.fulfill({ body:await readFile(file), contentType:file.endsWith('.css') ? 'text/css' : file.endsWith('.woff2') ? 'font/woff2' : 'font/woff', headers:{'Access-Control-Allow-Origin':'*'} });
}

// 운세책은 그대로 인쇄한다. 외부 글꼴 주소는 내장 글꼴로 바꾸고, 인쇄용 문서에 맞지 않는 CSP 메타는 뺀다.
async function bookPdf(page, html) {
  const local = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^"]*">/, fonts.map(font => `<link rel="stylesheet" href="${assetOrigin}/${font}.css">`).join(''));
  await page.setContent(local);
  await page.evaluate(() => document.fonts.ready);
  return page.pdf({ format:'A4', preferCSSPageSize:true, printBackground:true, outline:true });
}

// 한 편짜리 풀이(궁합 등): 저장본을 인쇄하며 접힌 내용을 모두 펼친다.
async function singlePdf(page, html) {
  const local = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^"]*">/, fonts.map(font => `<link rel="stylesheet" href="${assetOrigin}/${font}.css">`).join('')).replace('</style>', `\n${printStyle}</style>`);
  await page.setContent(local);
  await page.evaluate(async () => { for (const detail of document.querySelectorAll('details')) detail.open = true; await document.fonts.ready; });
  return page.pdf({ format:'A4', preferCSSPageSize:true, printBackground:true, outline:true });
}

async function personPdf(page, member) {
  return reportsPdf(page, memberReports(member));
}
// 운세책(book) 또는 예전 묶음의 세 풀이(tojeong·lifetime·annual)를 한 PDF로
async function reportsPdf(page, reports) {
  if (reports.book) return bookPdf(page, reports.book);
  const ids = LEGACY_BUNDLE_READINGS.map(part => part.id);
  const first = reports[ids[0]];
  const style = first.match(/<style>([\s\S]*?)<\/style>/)[1];
  const books = ids.map(id => reports[id].match(/<main\b[\s\S]*?<\/main>/)[0]);
  await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8"><title>내 운세책</title>${fonts.map(font => `<link rel="stylesheet" href="${assetOrigin}/${font}.css">`).join('')}<style>${style}\n${printStyle}</style><body>${books.join('')}</body></html>`);
  await page.evaluate(async ids => {
    document.querySelectorAll('main').forEach((book, i) => {
      for (const el of book.querySelectorAll('[id]')) el.id = ids[i] + '-' + el.id;
      for (const a of book.querySelectorAll('a[href^="#"]')) a.setAttribute('href', '#' + ids[i] + '-' + a.hash.slice(1));
      for (const detail of book.querySelectorAll('details')) detail.open = true;
    });
    await document.fonts.ready;
  }, ids);
  return page.pdf({ format:'A4', preferCSSPageSize:true, printBackground:true, outline:true });
}

const safeName = name => name.replace(/[\\/:"*?<>|\p{Cc}]/gu, '_');

// Chromium은 메모리를 많이 쓰므로 동시에 두 출력까지만 연다.
let active = 0;
async function withPrintPage(task) {
  if (active >= 2) throw new PurchaseError('다른 명단을 출력 중입니다. 잠시 후 다시 다운로드해 주세요.', 503);
  active++;
  let browser;
  try {
    browser = await openBrowser();
    const page = await browser.newPage({ javaScriptEnabled:false, serviceWorkers:'block' });
    await page.route('**/*', fontRoute);
    await page.emulateMedia({ media:'print' });
    return await task(page);
  } finally {
    try { await browser?.close(); } finally { active--; }
  }
}

// entries: [{ index, name }], load(index): 저장된 사람별 풀이. 사람마다 PDF 한 개를 순번 이름으로 담는다.
export async function sendGroupZip({ id, entries, load }, res) {
  if (!entries?.length) throw new PurchaseError('먼저 운세를 볼 사람을 등록해 주세요.', 404);
  await withPrintPage(async page => {
    const chunks = [];
    const archive = new Zip((err, data) => { if (err) throw err; chunks.push(data); });
    async function* files() {
      for (const entry of entries) {
        if (res.destroyed) return;
        const pdf = await personPdf(page, await load(entry.index));
        const file = new ZipPassThrough(`${entry.index}. ${safeName(entry.name)}.pdf`);
        archive.add(file); file.push(pdf, true);
        yield* chunks.splice(0);
      }
      archive.end();
      yield* chunks;
    }
    const range = entries.length === 1 ? `${entries[0].index}` : `${entries[0].index}-${entries.at(-1).index}`;
    res.attachment(`fortune-bundle-${id.slice(-8)}-${range}.zip`);
    await pipeline(Readable.from(files()), res);
  });
}

// 단건 주문의 PDF: 운세책, 예전 묶음(세 풀이), 궁합 같은 한 편짜리 풀이 모두 PDF로 받는다.
export async function sendOrderPdf(order, html, res) {
  await withPrintPage(async page => {
    const pdf = order.reports ? await reportsPdf(page, order.reports) : await singlePdf(page, html);
    const name = `${safeName(order.title.replace(/ · .*$/, ''))}.pdf`;
    const encoded = encodeURIComponent(name).replace(/['()*!]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    res.set('Content-Disposition', `attachment; filename="fortune-book.pdf"; filename*=UTF-8''${encoded}`);
    res.type('application/pdf').send(pdf);
  });
}

export async function sendMemberPdf(member, res) {
  await withPrintPage(async page => {
    const pdf = await personPdf(page, member);
    // 한글만 든 기본 filename은 '?'로 바뀌어 Chromium이 무시한다. 영문 대체 이름과 UTF-8 이름을 함께 보낸다.
    const name = `${member.index}. ${safeName(member.name)} 운세책.pdf`;
    const encoded = encodeURIComponent(name).replace(/['()*!]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    res.set('Content-Disposition', `attachment; filename="fortune-person-${member.index}.pdf"; filename*=UTF-8''${encoded}`);
    res.type('application/pdf').send(pdf);
  });
}
