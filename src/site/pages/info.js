import { sectionLinks } from '../reference-sections.js';
import { siteText } from '../copy.js';
// 소개·계산 방법, 개인정보처리방침, 404
import { ABOUT, PRIVACY, SITE } from '../../content/pages.js';
import { esc } from '../util.js';
import { hero } from './tools.js';
import { purchasePrivacy, purchaseTerms } from '../purchase-privacy.js';
import { tojeongAccess } from '../../content/tojeong-access.js';
import { TOJEONG } from '../../content/tojeong.js';
import { PUBLISHER } from '../../content/publisher.js';
import { tr } from '../../i18n/runtime.js';

const publisherLinks = (currentPath) => `<section class="prose" id="contact"><h2>${tr('운영·문의', 'Operator and contact')}</h2><p>${esc(PUBLISHER.name)} · <a href="mailto:${PUBLISHER.email}">${PUBLISHER.email}</a></p>${currentPath === '/contact/' ? '' : `<p><a href="/contact/">${tr('오류 제보·개인정보 문의 안내', 'Corrections and privacy enquiries')}</a> · <a href="/editorial/">${tr('콘텐츠 작성·출처 기준', 'Editorial and source policy')}</a></p>`}</section>`;

export function about(ctx) {
  const sections = ABOUT.sections.map(section => {
    if (section.id === 'tojeong') return { ...section, items: [...section.items, tojeongAccess(ctx.cfg?.paidReadings).scope] };
    if (!ctx.cfg?.paidReadings && section === ABOUT.sections[0]) return { ...section, items: section.items.slice(1) };
    return section;
  });
  return {
    path: '/about/', title: ABOUT.title, description: `${SITE.name}${siteText("의 무료 이용 범위와 사주 계산 규칙을 안내합니다. 사주 신년운세와 토정비결의 차이, 절기 기준 원국, 용신과 운세 점수 계산 근거를 확인하세요.")}`,
    crumbs: [[siteText('소개 · 계산 방법'), '/about/']], section: '/about/', pageType: 'AboutPage', ogType: 'article',
    ld: [{ '@type': 'Article', headline: ABOUT.h1, inLanguage: siteText('ko-KR'), datePublished: ctx.published, dateModified: ctx.buildDate, author: { '@id': `${ctx.site}/#org` }, publisher: { '@id': `${ctx.site}/#org` }, mainEntityOfPage: { '@id': `${ctx.site}/about/#webpage` } }],
    body: `<article class="article">${hero(ABOUT.h1, ABOUT.lead)}
      ${sectionLinks([
        ['birth-rules', tr('출생 정보 계산', 'Birth calculations')],
        ['interpretation-differences', tr('계산 결과가 다를 때', 'Different results')],
        ['limits', tr('해석의 한계', 'Limitations')],
        ['contact', tr('운영자 문의', 'Contact')],
      ])}
      ${sections.map((s) => `<section class="prose"${s.id ? ` id="${esc(s.id)}"` : ''}><h2>${esc(s.h)}</h2><ul>${s.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></section>`).join('')}
      <p class="note">${siteText("토정비결 설명 출처: ")}<a href="https://encykorea.aks.ac.kr/Article/E0059207" target="_blank" rel="noopener">${siteText("한국민족문화대백과사전 · 토정비결")}</a></p><section class="prose"><h2>${siteText("사용 데이터와 라이브러리")}</h2><ul><li>${siteText("절기·간지 계산: lunar-javascript (천문 알고리즘 기반)")}</li><li>${siteText("한국 음력 변환: korean-lunar-calendar (한국천문연구원 음력 기준)")}</li><li>${siteText("사주 해설 문장: ")}${esc(SITE.publisher)} · ${tr("사이트의 콘텐츠 데이터와 계산 관계에 따라 제공. 개별 문헌의 직접 인용과 구분합니다.", "Provided from the site’s content data and calculated relationships, distinct from direct quotations from individual texts.")}</li><li>${siteText("토정비결 해설: ")}<a href="${TOJEONG.source}" target="_blank" rel="noopener">molpass/mcp-tojeong</a>${siteText("의 MIT 공개 한글 판본. ")}${esc(TOJEONG.editionNote)}</li></ul></section>
      ${publisherLinks()}<p class="note">${esc(ABOUT.note)}</p><p class="updated">${siteText("최종 업데이트 ")}${ctx.buildDate}</p></article>`,
  };
}
export function privacy(ctx) {
  return {
    path: '/privacy/', title: PRIVACY.title, description: tr(`${SITE.name} 개인정보처리방침. 무료 계산기의 기기 처리와 운세 상품의 서버 처리·보관, 결제·쿠키·광고·방문 통계 범위를 안내합니다.`, `${SITE.name} privacy policy: browser calculations, paid reports, payments, cookies, advertising and analytics.`),
    crumbs: [[PRIVACY.h1, '/privacy/']], section: '/privacy/',
    body: `<article class="article">${hero(PRIVACY.h1, tr('무료 계산기는 브라우저에서 처리합니다. 운세 상품 구매 시 서버 처리·보관과 광고·방문 통계의 범위를 아래에 설명합니다.', 'Free tools process birth details in your browser. Paid report previews and purchases use server processing and storage, as explained below.'))}${sectionLinks([
        ['privacy-details', tr('수집하는 정보', 'Data collection')],
        ['fortune-purchase', tr('미리보기와 구매', 'Previews and orders')],
        ['order-terms', tr('취소·환불', 'Refunds')],
        ['contact', tr('운영자 문의', 'Contact')],
      ])}
      ${PRIVACY.sections.map((s,i) => `<section class="prose"${i ? '' : ' id="privacy-details"'}><h2>${esc(s.h)}</h2>${s.text.split('\n').map(line => `<p>${esc(line)}</p>`).join('')}</section>`).join('')}<section class="prose"><h2>${tr('상품 안내 이용 통계', 'Product navigation')}</h2><p>${tr('어떤 안내를 보고 상점이나 상품을 열었는지 확인하려고 현재 탭에 안내 위치와 이동 시각을 임시로 기록합니다. 이 기록에는 이름과 출생 정보를 넣지 않습니다.', 'To measure visits to the shop and product pages, we temporarily store the link placement and time of navigation in this tab. This record contains no name or birth details.')}</p></section>${purchasePrivacy()}${publisherLinks()}<p class="updated">${siteText("시행일 ")}${ctx.published} · ${tr('최종 수정', 'Last revised')} ${ctx.buildDate}</p></article>`,
  };
}

export function contact(ctx) {
  const title = tr('운영자·문의와 오류 제보', 'Contact and corrections');
  return {
    path: '/contact/', title, description: tr(`Gondry Workshop이 운영하는 ${SITE.name}의 콘텐츠 오류, 계산 문제, 개인정보 문의 방법을 안내합니다.`, `Contact Gondry Workshop about ${SITE.name} content, calculation issues or privacy enquiries.`),
    pageType: 'ContactPage', section: '/contact/', crumbs: [[title, '/contact/']],
    body: `<article class="article">${hero(title, tr(`${SITE.name}는 Gondry Workshop이 운영합니다. 주문과 결제, 서비스 이용 중 생긴 문제는 아래 이메일로 알려주세요.`, `${SITE.name} is operated by Gondry Workshop. Email us for help with an order, payment or site issue.`))}
      ${publisherLinks('/contact/')}
      ${sectionLinks([
        ['order-help', tr('주문·결제', 'Order help')],
        ['device-data', tr('기기 데이터', 'Device data')],
        ['service-issue', tr('계산·화면 오류', 'Report an issue')],
        ['corrections', tr('수정·개인정보', 'Privacy and edits')],
      ])}
      <section class="prose" id="order-help" tabindex="-1">
        <h2>${tr('주문·결제 문의', 'Order and payment help')}</h2>
        ${purchaseTerms()}
        <ul>
          <li><strong>${tr('주문이 보이지 않을 때', 'Missing order')}</strong> ${tr('결제한 기기와 브라우저에서 구매 보관함을 열어 보세요. 쿠키를 지웠거나 기기를 바꿨다면 주문을 찾지 못할 수 있어요.', 'Open your purchase history on the device and browser used at checkout. Orders may be missing after you clear cookies or switch devices.')}</li>
          <li><strong>${tr('중복 결제가 걱정될 때', 'Possible duplicate charge')}</strong> ${tr('다시 결제하지 마세요. 보관함의 주문 상태와 결제 알림을 대조하고, 승인 여부가 불분명하면 문의해 주세요.', 'Do not pay again. Compare the order status with your payment notifications. Contact us if the charge is still unclear.')}</li>
          <li><strong>${tr('보고서가 열리지 않을 때', 'Report will not open')}</strong> ${tr('주문 상태를 먼저 확인하세요. 결제 완료라면 보관함에서 같은 책을 열고 본문을 다시 불러오세요. 계속 실패하면 문의해 주세요.', 'Check the order status first. If payment is confirmed, reopen the same report in your purchase history and retry loading it. Email us if it still fails.')}</li>
        </ul>
        <p>${tr('어떤 문제인지와 결제 시각·금액을 적어 주세요. 주문번호를 확인할 수 있다면 끝자리만 알려주세요. 번호가 없어도 문의할 수 있지만 주문 확인이나 복구를 보장할 수는 없습니다.', 'Describe the issue and include the payment time and amount. If available, include only the last few characters of the order number. You can ask without a number, but we cannot guarantee recovery.')}</p>
        <p><strong>${tr('전체 결과 주소, 이름, 출생 정보, 카드 정보는 보내지 마세요.', 'Do not send the full result URL, names, birth details or card details.')}</strong> ${tr('화면을 첨부할 때도 가려 주세요.', 'Redact these details in screenshots too.')}</p>
        <p class="help-paths"><a href="/shop/orders/">${tr('구매 보관함', 'Purchased reports')}</a><a href="/privacy/#fortune-purchase">${tr('구매 정보 보관 안내', 'Purchase privacy')}</a></p>
      </section>
      <section class="prose" id="device-data">
        <h2>${tr('사이트 데이터를 지우기 전에', 'Before clearing site data')}</h2>
        <p>${tr('쿠키나 사이트 데이터를 지우면 이 브라우저에서 구매한 운세에 접근할 수 없게 됩니다. 서버 주문 기록은 남습니다. 먼저 보관함에서 필요한 PDF를 내려받아 안전하게 보관하세요.', 'Clearing cookies or site data removes access to purchased reports in this browser. Server order records remain. Download any PDFs you need first and keep them private.')}</p>
        <p>${tr('저장한 사람만 지우려면 마이페이지에서 해당 사람의 삭제를 선택하세요. 마이페이지의 ‘저장 정보 삭제 → 모두 삭제’는 저장한 사람과 최근 입력을 지우고 구매 내역과 토정비결 정보는 남깁니다.', 'To remove just one person, select Delete for that person in My page. Clear saved details → Delete all removes saved people and recent entries while keeping purchases and Tojeong data.')}</p>
      </section>
      <section class="prose" id="service-issue"><h2>${tr('계산이나 화면 오류 제보', 'Reporting calculation or display issues')}</h2>
        <p>${tr('공개 페이지 경로와 발생일, 기대한 동작과 실제 화면, 브라우저와 기기를 알려주세요. 계산 오류라면 가상 날짜로 재현한 달력과 시간 입력 방식을 적어 주세요.', 'Include the public page path, date, expected and actual behavior, browser and device. For calculation issues, describe the calendar and time options using a fictional date.')}</p></section>
      <section class="prose" id="corrections"><h2>${tr('콘텐츠 수정과 개인정보 문의', 'Content corrections and privacy enquiries')}</h2>
        <p>${tr('잘못된 문장이나 출처 문제는 해당 문장과 공개 페이지 경로를 함께 알려주세요. 확인 후 콘텐츠와 계산 기준을 구분해 수정합니다.', 'For a correction or source concern, include the sentence and public page path. We distinguish content changes from calculation-rule changes when reviewing it.')}</p>
        <p><a href="/privacy/">${tr('개인정보처리방침', 'Privacy policy')}</a> · <a href="/editorial/">${tr('작성·수정 기준', 'Editorial policy')}</a></p>
      </section><p class="updated">${tr('최종 업데이트', 'Last updated')} ${ctx.buildDate}</p></article>`,
  };
}

export function editorial(ctx) {
  const title = tr('콘텐츠 작성·출처·수정 기준', 'Editorial, source and correction policy');
  return {
    path: '/editorial/', title, description: tr('날짜 계산, 서비스 점수, 전통 해석을 구분하고 공개 예시·토정비결 판본·AI 활용·오류 수정 기준을 안내합니다.', 'How this service distinguishes calendar calculations, model scores and traditional interpretations, with examples, editions, AI assistance and correction policies.'),
    section: '/editorial/', crumbs: [[title, '/editorial/']],
    body: `<article class="article">${hero(title, tr('이 사이트의 숫자가 어디에서 나왔고, 해설이 무엇을 설명하는지 확인할 수 있도록 작성 기준을 공개합니다.', 'These standards explain where the numbers come from and what the readings describe.'))}
      ${sectionLinks([
        ['principles', tr('작성 기준', 'Principles')],
        ['sources', tr('자료와 판본', 'Sources')],
        ['automation', tr('AI 활용 범위', 'AI assistance')],
        ['corrections', tr('수정과 광고', 'Corrections and ads')],
      ])}
      <section class="prose" id="principles"><h2>${tr('날짜 계산·점수·해석을 구분합니다', 'Separate dates, scores and interpretations')}</h2><p>${tr('만세력의 날짜 변환과 간지 계산은 명시된 달력·시간 규칙으로 재현하는 계산입니다. 운세·궁합·랭킹 점수는 서비스가 정한 가중치의 환산값입니다. 성격·직업·관계·신살 설명은 전통 용어를 풀어 쓴 해석 콘텐츠로, 개인의 실제 능력·건강·미래를 측정한 결과가 아닙니다.', 'Calendar conversions and pillars are reproducible under stated date and time rules. Fortune, compatibility and ranking scores express this service’s weights. Personality, career, relationship and symbolic-star readings interpret traditional terms; they do not measure real ability, health or future events.')}</p><p><a href="/about/#birth-rules">${tr('원국 계산 기준', 'Chart conventions')}</a> · <a href="/about/#limits">${tr('검증 범위와 한계', 'Validation and limits')}</a></p></section>
      <section class="prose"><h2>${tr('예시는 현재 엔진으로 생성합니다', 'Examples use the current engine')}</h2><p>${tr('공개 예시는 설명을 위해 정한 가상 입력입니다. 계산기와 같은 함수를 실행해 원국·날짜·점수를 생성하며, 이용자의 저장 정보를 읽지 않습니다. 실제 상담·경험·성공 사례로 제시하지 않습니다. 고정된 설명의 수정일과 매일 바뀌는 계산 기준일을 구분합니다.', 'Worked examples use fictional inputs and the same functions as the calculator. They do not read saved user details and are not presented as consultations, experiences or success stories. Editorial dates are distinct from the daily reference date of a calculation.')}</p></section>
      <section class="prose" id="sources"><h2>${tr('사용 자료와 판본을 밝힙니다', 'Identify data and editions')}</h2><ul><li>${tr('절기·간지: lunar-javascript, 한국 음력 변환: korean-lunar-calendar. 지원 범위와 보정 방식은 소개 페이지에 설명합니다.', 'Solar terms and pillars: lunar-javascript. Korean lunar conversion: korean-lunar-calendar. The About page explains supported ranges and adjustments.')}</li><li>${tr('백과·분야별 해설은 사이트의 콘텐츠 데이터와 계산 관계를 조합해 제공합니다. 개별 문헌의 직접 인용이 표시되지 않은 문장을 고전 원문으로 보지 않습니다.', 'Encyclopedia and area readings combine this site’s content data with calculated relationships. Unless explicitly identified as a quotation, wording is not presented as text from a classical source.')}</li><li>${tr('토정비결 한글 해설은 molpass/mcp-tojeong의 MIT 공개 판본을 사용합니다. 이 사이트의 추가 설명과 공개 판본의 괘사를 구분하며, 판본별 내용과 작괘 관습은 다를 수 있습니다.', 'Korean Tojeong readings use the MIT-licensed molpass/mcp-tojeong edition. This site’s guidance is separate from that edition’s readings, and text and code conventions can differ across editions.')}</li></ul><p><a href="${TOJEONG.source}" rel="noopener" target="_blank">molpass/mcp-tojeong</a> · <a href="/licenses/mcp-tojeong.txt">${tr('사용 판본의 라이선스', 'Edition license')}</a> · <a href="/about/">${tr('사용 자료와 계산 설명', 'Data and calculations')}</a></p></section>
      <section class="prose" id="automation"><h2>${tr('AI 활용과 자동 생성의 범위', 'AI assistance and automated generation')}</h2><p>${tr('이 서비스의 개발과 해설 작성에는 AI 도구를 활용합니다. 화면의 계산 결과는 정해진 엔진에서 생성하며 방문할 때마다 AI가 새로 점치는 방식이 아닙니다. 자동 조합된 해설과 번역에도 오류가 있을 수 있으며, 전문가가 개인별 감정을 제공한다는 뜻은 아닙니다.', 'AI tools assist development and writing. Results come from a defined engine rather than a new AI prediction on every visit. Generated combinations and translations can contain errors; they do not constitute a personal assessment by an expert.')}</p></section>
      <section class="prose" id="corrections"><h2>${tr('수정과 광고의 원칙', 'Corrections and advertising')}</h2><p>${tr('계산 규칙을 바꿀 때에는 날짜 경계와 기존 결과의 회귀를 확인합니다. 글의 오류는 해당 페이지의 내용 수정일을 갱신하고, 단순 재배포만으로 모든 글의 수정일을 올리지 않습니다. Google 광고와 쿠팡 파트너스 배너는 광고로 표시하며, 운영·문의·개인정보·오류 화면과 이용 가이드에는 광고를 넣지 않습니다.', 'Changes to calculation rules require boundary and regression checks. Editorial changes update the affected content date; a redeployment alone does not refresh every article. Google ads and Coupang Partners banners are labelled. Operational, contact, privacy, error and reading-guide pages do not carry ads.')}</p></section>${publisherLinks()}<p class="updated">${tr('최종 업데이트', 'Last updated')} ${ctx.buildDate}</p></article>`,
  };
}
export function notFound() {
  return {
    path: '/404/', share: false, title: siteText('페이지를 찾을 수 없습니다'), description: siteText('요청한 페이지가 없거나 주소가 바뀌었습니다.'), noindex: true, crumbs: [],
    body: `${hero(siteText('페이지를 찾을 수 없습니다'), siteText('주소가 바뀌었거나 없는 페이지입니다. 아래에서 원하는 운세를 찾아보세요.'), '404')}<p class="cta"><a class="btn" href="/">${tr('홈으로 돌아가기', 'Return home')}</a></p><div class="cards"><a class="card link-card" href="/today/"><b>${siteText("오늘의 운세")}</b><span>${siteText("내 사주로 보는 오늘")}</span></a><a class="card link-card" href="/tti/"><b>${siteText("띠별 운세")}</b><span>${tr("오늘·내일 12띠 풀이", "Daily readings for the 12 signs")}</span></a><a class="card link-card" href="/saju/"><b>${siteText("사주 백과")}</b><span>${siteText("일주·십신·오행·신살")}</span></a></div>`,
  };
}
