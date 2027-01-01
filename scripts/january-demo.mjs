// 공개 견본에서만 세로 영상의 네 장면을 만든다. 실고객 입력이나 외부 서비스는 사용하지 않는다.
import { chromium } from 'playwright-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildChart, yearMonths } from '../src/engine/index.js';
import { createFortuneReport } from '../src/server/fortune-report.js';
import { fortuneProduct } from '../src/domain/fortune-products.js';

const output = resolve(process.argv[2] || 'test-results/january-demo');
const person = { name:'공개 견본', calendar:'solar', gender:'M', y:1990, m:5, d:17, time:'14:30' };
const year = 2027;
const months = yearMonths(buildChart(person), year);
const peak = months.reduce((a,b)=>a.score >= b.score ? a : b);
const price = fortuneProduct('bundle').price;
const book = createFortuneReport({ productId:'bundle', targetYear:year, people:[person], privacyConsent:true }, { y:year,m:1,d:1 });
const cover = (await readFile(new URL('../public/myod/cover.webp',import.meta.url))).toString('base64');
const browser = await chromium.launch({ executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
try {
  await mkdir(output,{ recursive:true });
  const page = await browser.newPage({ viewport:{ width:540,height:960 },deviceScaleFactor:2 });
  await page.route('**/*', r=>r.abort());
  await page.setContent(book.reports.book);
  const sheet = await page.locator('#year-plan').evaluate(el=>el.outerHTML);
  const chart = months.map(m=>`<li class="${m === peak ? 'best' : ''}"><b>${m.score}</b><i style="height:${m.score*2.0}px"></i>${m.m}</li>`).join('');
  const art = `<img src="data:image/webp;base64,${cover}" alt="2027년 내 운세책">`;
  const shots = [
    ['2027년, 내게 가장<br>좋은 달은 언제일까?', art, '내 생일로 보는 신년운세'],
    ['총운과 월별 점수는<br>무료로 확인해요', `<div class="graph"><strong>${peak.m}월 · ${peak.score}점</strong><ol>${chart}</ol><p>양력 1~12월 · 100점 기준</p></div>`, '최고점인 달의 풀이도 무료'],
    ['다시 보고 싶을 땐<br>한 장에 담아 두세요', sheet, '운세책 속 월별 계획표'],
    ['주요 해설부터<br>토정비결까지 한 권에', art, 'PDF ' + price + '원 · 1회 결제'],
  ];
  for (const [index,[headline, visual, footer]] of shots.entries()) {
    await page.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8"><style>
      *{box-sizing:border-box;margin:0}body{font:700 20px/1.4 'Noto Sans CJK KR',sans-serif;background:#173fb9;color:#fff;text-align:center;letter-spacing:-.03em;padding:66px 36px}
      header{color:#e5fc72;font-size:18px;letter-spacing:.04em}h1{line-height:1.24;font-size:42px;letter-spacing:-.055em;margin:21px auto}
      main{height:452px;display:grid;place-items:center}img{height:391px;filter:drop-shadow(16px 24px 24px #08195488);transform:rotate(-6deg)}
      section,.graph{border-radius:22px;background:white;color:#182335;width:100%;padding:14px 20px 18px;text-align:left}
      h3 small,section p,.book-year-plan small{display:none}h3{margin-bottom:12px;color:#153dad;font-size:22px}
      ol{list-style:none;padding:0}a{color:#1c2219;text-decoration:none;display:grid;grid-template-columns:44px 80px 1fr 1fr;gap:6px;font-size:13px}
      .book-year-plan li{padding:5px 0;border-top:1px solid #e4e8ef}.book-year-plan b{color:#304ed2}
      .graph{text-align:center;padding:24px 20px}.graph strong{font-size:33px;color:#173fb9}
      .graph ol{display:flex;align-items:end;justify-content:space-around;padding:26px 0 16px}.graph li{display:grid;gap:6px;font-size:17px}
      .graph i{width:26px;background:#ccd7fb;border-radius:8px}.graph .best i{background:#1642cc}.graph p{font-size:15px;color:#575f79}
      footer{margin-top:16px;color:#15213a;background:#e2ff64;border-radius:12px;padding:15px;font-size:25px}
      aside{font-size:17px;margin-top:22px}aside small{display:block;margin-top:10px;color:#e2ebff}
    </style><header>M.Y.O.D&#x3000; /&#x3000; 2027 신년운세</header><h1>${headline}</h1><main>${visual}</main>
    <footer>${footer}</footer><aside>makeyourownday-fortune.com/year/2027/<small>가상 인물 예시 · 운세 점수는 참고용입니다</small></aside></html>`);
    await page.evaluate(()=>document.fonts.ready);
    if (await page.evaluate(()=>document.body.scrollWidth>540 || document.body.scrollHeight>960 ||
       document.querySelector('main').scrollHeight>452)) throw new Error('Frame overflow ' + index);
    await page.screenshot({path:join(output, index+'.png')});
  }
} finally { await browser.close(); }

if (!process.argv.includes('--frames-only')) {
  await writeFile(join(output,'frames.txt'), [3,6,4,2].map((n,i)=>`file '${i}.png'\nduration ${n}`).join('\n')+"\nfile '3.png'\n");
  execFileSync('ffmpeg',['-loglevel','error','-nostdin','-y','-f','concat','-i','frames.txt','-vf','fps=25','-t','15',
    '-an','-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-movflags','+faststart','january.mp4'],{ cwd:output });
}
