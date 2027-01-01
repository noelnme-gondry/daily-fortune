import { ABOUT, SITE } from '../content/pages.js';
import T from '../content/text.js';
import { EL_SLUG, STEM_SLUG, TG_SLUG, iljuSlug, sexagenary } from '../engine/index.js';
import { GLOSSARY, SIPSIN, SINSAL, ILJU_TAG } from '../content/knowledge.js';
import { TOJEONG } from '../content/tojeong.js';
import { tojeongAccess } from '../content/tojeong-access.js';
import { bundleYear } from '../domain/book-edition.js';
import { fortuneProduct } from '../domain/fortune-products.js';
import { PERIOD_SCORE_LIMITS } from '../engine/fortune.js';
import { tr } from '../i18n/runtime.js';
import { languagePath } from './locale.js';
import { productPath } from './product-path.js';

// Keep the definitions next to their source URLs in the full reference.
function referenceNotes() {
  const notes = new Map();
  T.dayMaster.forEach((d, i) => notes.set(`/saju/ilgan/${STEM_SLUG[i]}/`, d.summary));
  Object.values(SIPSIN).forEach((d, i) => notes.set(`/saju/sipsin/${TG_SLUG[i]}/`, d.formula));
  T.element.forEach((e, i) => notes.set(`/saju/ohaeng/${EL_SLUG[i]}/`,
    `${e.nature}. ${tr('색', 'Colors')} ${e.color.join(', ')}, ${tr('숫자', 'numbers')} ${e.number.join(', ')}, ${tr('방향', 'direction')} ${e.dir}.`));
  SINSAL.forEach(s => notes.set(`/saju/sinsal/${s.slug}/`, s.how));
  for (let n = 0; n < 60; n++) notes.set(`/saju/ilju/${iljuSlug(sexagenary(n))}/`, ILJU_TAG[n]);
  return notes;
}

function featuredPaths(ctx) {
  return new Set(['/', '/today/', '/tomorrow/', '/week/', '/month/', '/year/', `/year/${ctx.today.y}/`,
    `/year/${ctx.today.y + 1}/`, '/lifetime/', '/compatibility/', '/tojeong/', `/tojeong/${ctx.today.y + 1}/`,
    '/life-story/', '/saju-ranking/', '/manseryeok/', '/tti/', '/tti/today/', '/tti/tomorrow/', '/tti/compatibility/', '/tti/samjae/']);
}

export function answerPaths(ctx, routes, full) {
  const featured = featuredPaths(ctx);
  return routes.filter(({ canonicalPath: path }) => full || featured.has(path) ||
    /^\/(?:guides|shop|about|contact|privacy|editorial)\//.test(path) || /^\/saju\/(?:[^/]+\/)?$/.test(path)).map(r => r.path);
}

// 보조 마크다운 안내. 페이지의 공개 설명과 화면에 표시되는 문답을 함께 인용한다.
// 경로는 사이트맵과 동일한 대표 주소 목록에서만 선택한다.
export function answerIndex(ctx, paths, page, lang, full) {
  const { site, todayISO, cfg } = ctx;
  const local = path => languagePath(path, lang);
  const link = (path, label) => `[${label.replace(/([[\]\\])/g, '\\$1')}](${site}${local(path)})`;
  const price = fortuneProduct('bundle').price;
  const pair = fortuneProduct('compatibility').price;
  const year = bundleYear(ctx.today);
  const pairPath = productPath('compatibility', cfg.paidReadings);
  const limits = PERIOD_SCORE_LIMITS.join('–');
  const title = full ? tr('전체 자료', 'Full reference') : tr('서비스 안내', 'Site guide');
  const out = [
    `# ${SITE.name} · ${title}`, '',
    tr('> 한국의 사주·띠별 운세와 만세력, 토정비결을 제공하는 서비스입니다. 한국어 make your own day와 영어 K-Fortune은 같은 서비스입니다.',
      '> K-Fortune is the English edition of make your own day. It offers Korean saju readings, zodiac forecasts, a lunar calendar and Tojeong.'),
    '', tr(`날짜 기준은 한국 시간(UTC+9) ${todayISO}입니다.`, `Dates use Korean standard time (UTC+9). Reference date ${todayISO}.`),
    '', tr('## 자주 묻는 질문', '## Common questions'), '',
    tr('### 무엇을 무료로 볼 수 있나요?', '### Which readings are free?'),
    tr('오늘·내일·주간·월간 운세, 만세력, 띠 궁합은 회원가입 없이 볼 수 있습니다.',
      'Daily, weekly and monthly readings, the calendar and zodiac matches are free without registration.'),
    tojeongAccess(cfg.paidReadings).scope,
    link('/tojeong/', tr('토정비결 이용 범위', 'Tojeong access')), '',
    tr('### 운세책과 궁합은 어떻게 다른가요?', '### How do the personal book and compatibility report differ?'),
    tr(`내 운세책은 한 사람당 ${price}원 단건 결제로 타고난 사주와 평생의 대운, ${year}년 운세, 토정비결을 제공합니다. 사주 궁합 보고서는 두 사람 합계 ${pair}원인 별도 상품입니다. 결제 화면과 유료 풀이, PDF는 한국어입니다.`,
      `The one-time price of KRW ${price} covers one person’s birth chart, life cycles, ${year} annual reading and Tojeong. A separate compatibility report costs KRW ${pair} for both people together. Checkout, paid readings and PDFs are in Korean.`),
    link('/shop/bundle/', tr('내 운세책', 'Personal book')) + ' · ' + link(pairPath, tr('궁합 보고서', 'Compatibility report')), '',
    tr('### 태어난 시간을 몰라도 되나요?', '### What if my birth time is unknown?'),
    ABOUT.sections.find(s => s.id === 'unknown-time').items[0],
    link('/about/#unknown-time', tr('출생 시각 처리', 'Birth time rules')), '',
    tr('### 점수가 높으면 실제로 일어날 확률도 높은가요?', '### Does a higher score indicate a higher probability?'),
    tr(`기간 운세의 ${limits}점은 사주 원국과 그 기간의 관계를 해석한 값입니다. 사건의 발생 확률이나 미래를 보장하는 수치가 아닙니다.`,
      `Period scores (${limits}) describe how the selected period relates to the natal chart under these traditional rules. They do not measure probability or guarantee an outcome.`),
    link('/about/#limits', tr('계산과 해석의 한계', 'Limits of interpretation')), '',
    tr('### 입력한 정보는 어디에서 처리되나요?', '### Where are birth details processed?'),
    tr('무료 사주 계산은 브라우저에서 합니다. 동의한 미리보기와 유료 주문에는 서버 처리가 있으며, 주문 기록과 운세 파일은 서버에 보관됩니다.',
      'Free saju calculations run in your browser. Previews requiring consent and paid orders use server processing. The server retains order records and report files.'),
    link('/privacy/', tr('개인정보처리방침', 'Privacy policy')), '',
  ];
  if (full) {
    out.push('## ' + link('/about/', tr('사주 계산 규칙', 'Calculation rules')), '', ABOUT.lead, '');
    for (const section of ABOUT.sections.slice(1)) {
      if (section.id === 'tojeong' || section.id === 'publisher') continue;
      out.push('### ' + section.h, ...section.items.map(item => '- ' + item), '');
    }
    out.push('## ' + link('/tojeong/', tr('토정비결 계산과 출처', 'Tojeong method and sources')), '',
      TOJEONG.convention, TOJEONG.readingNote, TOJEONG.editionNote, `[molpass/mcp-tojeong (MIT)](${TOJEONG.source})`, '',
      '## ' + link('/saju/glossary/', tr('사주 용어 사전', 'Saju glossary')), '');
    for (const g of GLOSSARY) out.push(`- **${g.term} (${g.hanja})** ${g.def}`);
    out.push('');
  }
  const featured = featuredPaths(ctx);
  const questions = new Set();
  const groups = new Map();
  const notes = full ? referenceNotes() : null;
  for (const path of paths) {
    const base = languagePath(path, 'ko');
    const section = base.split('/')[1];
    const group = ({
      shop: tr('상품과 가격', 'Reports and prices'),
      guides: tr('이용 가이드', 'Reading guides'),
      saju: tr('사주 백과', 'Saju encyclopedia'),
      tti: tr('띠별 운세', 'Zodiac readings'),
      manseryeok: tr('만세력', 'Lunar calendar'),
    })[section] || (['contact', 'privacy', 'about', 'editorial'].includes(section)
      ? tr('계산 기준과 운영 정책', 'Methods and policies') : tr('운세 도구', 'Fortune tools'));
    if (!groups.has(group)) groups.set(group, []);
    const p = page(path);
    const lines = groups.get(group);
    lines.push(`- ${link(path, p.title)}: ${p.description}`);
    const note = notes?.get(base);
    if (note && !p.description.includes(note)) lines.push('  - ' + note);
    if (full && (featured.has(base) || section === 'guides')) {
      const faq = p.ld?.find(n => n?.['@type'] === 'FAQPage');
      for (const q of faq?.mainEntity || []) {
        const answer = `  - **${q.name}** ${q.acceptedAnswer.text}`;
        if (!questions.has(answer)) lines.push(answer);
        questions.add(answer);
      }
    }
  }
  for (const [name, lines] of groups) out.push('## ' + name, '', ...lines, '');
  const other = lang === 'ko' ? '/en/llms.txt' : '/llms.txt';
  out.push('## Optional', '',
    '- ' + (full ? link('/llms.txt', tr('서비스 안내', 'Site guide')) : link('/llms-full.txt', tr('전체 자료', 'Full reference'))),
    `- [${tr('English', '한국어')}](${site}${other})`,
    `- [Sitemap](${site}/sitemap.xml)`, '- ' + link('/rss.xml', 'RSS'), '');
  return out.join('\n');
}
