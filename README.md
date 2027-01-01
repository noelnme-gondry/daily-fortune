# make your own day

> 배포·GA·애드센스·검색 등록 등 남은 설정은 [TODO.md](TODO.md)에 체크리스트로 정리되어 있습니다.

생년월일시와 성별로 사주 원국을 세우고 오늘·내일·이번 주·이번 달·올해(월별)·내년(월별)·평생 운세와 두 사람의 궁합을 계산하는 사주 오행 운세 사이트입니다. **같은 입력(생년월일시·성별·기준 날짜)이면 언제나 같은 결과**가 나오며, 난수를 쓰지 않습니다.

[1월 구매 운영 안내](docs/january-buyers.md)에 46개 항목별 적용 내용, 월간 구매자 대사, 채널별 검증 절차와 선택 기능의 출시 조건을 정리했습니다.

## 실행

```bash
npm install
npm run dev      # 개발 서버 (http://localhost:5173) — 페이지를 운영과 같은 렌더러로 즉석 생성
npm test         # 엔진·사이트 테스트 (node:test)
npm run test:all # 엔진 + 브라우저(Chromium) 사용자 흐름 검증
npm run lint     # 소스·테스트 정적 검사
npm run build    # vite build + 전 페이지 정적 생성(dist/)
npm start        # 운영 서버 (dist 자산 + 날짜별 즉석 렌더링)
```

브라우저 검증은 Playwright 번들 Chromium을 씁니다. 처음 한 번 `npx playwright install chromium`으로 설치하고, 이미 설치된 브라우저를 쓰려면 `PLAYWRIGHT_CHROMIUM_PATH=/경로/chrome npm run test:browser`처럼 실행 파일 경로를 넘깁니다.

GitHub Actions(`.github/workflows/ci.yml`)가 PR과 `main` 푸시마다 lint → 단위 테스트 → 빌드 → 브라우저 테스트를 실행합니다.

### 배포 간 해시 자산 보존

`release-assets/`에는 이전 HTML이 참조하는 `/assets/` 원본을 SHA-256별 gzip 파일로 보관합니다. 현재 HTML의 진입점은 계속 현재 `dist/.vite/manifest.json`에서만 선택합니다. 일반 빌드는 보관된 자산을 복원하고, Railway·CI의 `build:release`는 새 빌드가 준비된 릴리즈와 일치하는지도 검사합니다.

자산이 변경되는 릴리즈는 `npm run release:prepare`로 준비하고, 생성된 catalog와 blob을 소스 변경과 함께 검토해야 합니다. 보존 묶음이 Git에 포함되지 않으면 깨끗한 배포에 전달되지 않습니다. 준비·검증 명령은 커밋이나 배포를 수행하지 않습니다. 배포 확인 이후의 기록·30일 보존·정리 절차와 제한은 [자산 보존 운영 안내](docs/release-assets.md)를 따릅니다.

캐릭터 그림을 추가·교체하면 `node scripts/gen-thumbs.mjs`로 카드용 384px 썸네일(`public/characters/384/`)을 다시 만듭니다.

브랜드 이름과 문구는 `src/content/brand.js`, 승인된 해 로고 원본은 `assets/brand/sun-logo.png`에서 관리합니다. 변경 후 `node scripts/gen-brand.mjs`로 로고·파비콘·홈 화면 아이콘·공유 이미지를 다시 만듭니다.

영어판은 `/en/`의 **K-Fortune**으로 제공합니다. 브라우저 우선 언어에 따른 자동 연결, 수동 선택, 번역 데이터 및 검증 방법은 [영어판 운영 안내](docs/k-fortune-en.md)를 확인하세요. 영어 공유 이미지·manifest는 `node scripts/gen-english-brand.mjs`로 생성합니다.

### 환경 변수

`.env.example`에 전체 목록과 설명이 있습니다. Railway에서는 서비스 → **Variables**에 같은 이름으로 넣습니다.

| 이름 | 용도 |
|------|------|
| `SITE_URL` | 정식 사이트 주소(canonical·sitemap·공유 카드). 지정하면 다른 호스트(예: `*.up.railway.app`)로 들어온 요청을 이 주소로 301 이동합니다. 비우면 `https://makeyourownday-fortune.com`을 씁니다 |
| `GA_MEASUREMENT_ID` | GA4 측정 ID(`G-…`). 비우면 GA를 넣지 않습니다 |
| `ADSENSE_CLIENT` | 애드센스 게시자 ID(기본 `ca-pub-3073450406371629`). `off`면 광고 스크립트와 `ads.txt`를 끕니다 |
| `ADSENSE_SLOT_INLINE` · `ADSENSE_SLOT_BOTTOM` | 수동 광고 단위 슬롯 ID. 비우면 자동 광고만 씁니다 |
| `VITE_KAKAO_JS_KEY` | 카카오톡 공유 키(**빌드 시점**에 필요). 없으면 카카오 버튼을 숨깁니다 |
| `NAVER_SITE_VERIFICATION` · `GOOGLE_SITE_VERIFICATION` | 검색엔진 소유 확인 메타 태그 |
| `PORT` | 서버 포트 (Railway가 자동 지정) |

## Railway 배포

1. Railway에서 이 GitHub 저장소로 서비스를 만듭니다. `railway.json`에 빌드(`npm run build`)·시작(`npm start`)·헬스 체크(`/healthz`)가 들어 있어 추가 설정이 필요 없습니다. Node 버전은 `.nvmrc`(22)와 `package.json`의 `engines`로 지정됩니다.
2. **Settings → Networking**에서 도메인을 만들거나 커스텀 도메인을 연결합니다.
3. **Variables**에 `SITE_URL`(커스텀 도메인이 실제로 연결된 뒤에), `GA_MEASUREMENT_ID`, `VITE_KAKAO_JS_KEY` 등을 넣고 재배포합니다. `VITE_`로 시작하는 값은 빌드에 들어가므로 바꾸면 재배포해야 합니다.
4. 서버는 gzip 압축, 해시 자산 1년 캐시, 페이지 5분 캐시, 한국 날짜 기준 하루 단위 렌더 캐시를 씁니다.

## 광고(애드센스)

- 콘텐츠 페이지의 `<head>`에 애드센스 스크립트를 넣습니다. 운영·문의·개인정보·편집·이용 가이드·탐색·오류 화면은 `src/site/ad-policy.js`의 공통 정책으로 광고를 제외합니다. `ads.txt`는 `ADSENSE_CLIENT`에서 자동 생성됩니다.
- 수동 광고 단위를 쓰려면 애드센스에서 디스플레이 광고 단위를 2개 만들고 슬롯 ID를 `ADSENSE_SLOT_INLINE`(계산기 아래·백과 본문 중간), `ADSENSE_SLOT_BOTTOM`(페이지 하단)에 넣습니다. 자리는 레이아웃이 흔들리지 않도록 최소 높이를 잡아 둡니다.
- 공유 카드 페이지(`/share/`)와 모든 `noAds`·`noindex` 화면에는 광고를 넣지 않습니다. 계산기의 공개 예시는 `main` 안에서 수동·공통 광고보다 먼저 읽습니다. 자동 광고의 실제 배치는 운영 화면에서 별도로 확인합니다.
- 유럽 방문자에게 맞춤 광고를 내보내려면 애드센스 → 개인정보 보호 및 메시지에서 동의 메시지(CMP)를 켜세요(코드 수정 불필요).

## 공통 파트너스 광고 영역

- 계산 결과가 있는 페이지는 공통 배너를 **결과 전체가 끝난 뒤**에 표시합니다. 결과 상단의 행운색 소품 배너와 간격을 확보하고, PC에서는 입력 폼과 결과를 합친 전체 너비를 사용합니다. 재계산 때 지면을 재생성하지 않습니다. 계산 전과 광고 허용 콘텐츠 페이지는 본문·페이지 공유 다음, 푸터 직전에 표시합니다. 광고 제외 정책은 Google 광고와 동일합니다. 과거 A/B 배정은 새로 만들지 않으며 저장값은 보존합니다. [새 배치와 측정 계약](docs/ad-layout-result-footer.md)
- 쿠팡 다이나믹 배너는 **너비 100% × 높이 250px, 테두리 없음**인 가로형 한 개를 사용합니다. 결과 아래에서는 최대 1,128px, 일반 페이지 하단에서는 최대 1,408px입니다. 모바일은 좌우 기본 여백과 safe-area를 제외한 전체 너비를 씁니다. 광고 라벨·고지 문구는 이 크기 바깥에 둡니다. 상품 구성·표시 개수는 쿠팡이 결정하며 실제 송출 크기는 운영 화면에서 확인해야 합니다.
- 크기와 마크업은 `src/site/partner-ad.js`에서 관리합니다. 배너를 연결할 위치는 `[data-partner-ad-slot="common"]`입니다.
- PC 오른쪽 결과 열의 행운색 소품 배너는 `src/content/lucky-banners.js`에서 최대 너비 784px·높이 320px로 관리합니다. 모바일은 화면 너비에 맞추고 높이 320px를 유지합니다.
- 발급된 배너 `1039151`(`AF3219545`, `carousel`)를 공식 `g.js`의 `PartnersCoupang.G`로 연결합니다. 스크립트는 비동기로 한 번 불러오며, 차단·실패해도 운세 기능은 계속 동작합니다. 기존 애드센스 설정과 별개입니다.
- 배너 위에 수수료 고지를 표시하며 개인정보처리방침에도 쿠팡 광고를 안내합니다. 이름·생년월일시는 배너 설정과 광고 영역 이벤트에 넣지 않습니다.
- `ad_slot_view`는 활성 탭에서 배너 영역의 **50% 이상**이 보일 때 같은 문서의 페이지 경로당 공통(`common`)·행운색(`lucky`) 슬롯을 각각 한 번 전송합니다. 체류시간 조건은 없으며 재계산·행운색 변경은 추가 도달로 세지 않습니다. 실험 대상 계산기에서는 성공한 결과가 나온 뒤부터 측정합니다. 띠 메뉴의 부분 이동은 새 경로에서 다시 측정하고, 뒤로가기로 이미 측정한 경로에 돌아오면 중복 전송하지 않습니다. 새로고침·문서 이동 시에는 다시 측정합니다. **영역 도달 지표**이며, 쿠팡의 실제 노출·클릭·구매 집계가 아닙니다. SDK 로드 실패로 접힌 지면과 GA4 미설정 환경에서는 전송하지 않습니다.
- 광고 계약은 `ad_measurement_version=1`, 전역 계약은 `measurement_version=3`입니다. `ad_context`는 일반 콘텐츠 `content`, 계산 후 공통 배너 `result_footer`, 행운색 배너 `result`를 구분합니다. 계산기 이벤트에 `ad_layout_version=result_footer_v1`, `ad_placement=after_reading`을 붙이며, 이 배치값은 공통 배너를 뜻합니다. 이전 실험 자료와 합쳐 비교하지 않습니다. 광고 이벤트의 URL에는 query·fragment를 넣지 않고 오행·행운색·점수도 보내지 않습니다. 쿠팡 설정의 `tsource`에는 `myod_common_<tool>` 또는 `myod_lucky_<tool>`을 넣고 일반 문서는 `content`로 구분합니다. SDK 로드 실패 지면은 고지와 함께 접습니다.

## 공유

- **결과 공유**(모든 계산기): 카카오톡 · 공유 시트 · 링크 복사 · X · 페이스북 · **이미지 저장**(1080×1350 PNG, 모바일은 공유 시트로 바로 전송).
- 결과 공유가 있는 계산기 페이지에는 별도의 하단 **이 페이지 공유**를 표시하지 않습니다. 쿠팡 배너는 결과 끝에 표시하며, 홈·백과·띠 등 결과 공유가 없는 페이지는 페이지 공유를 유지합니다.
- 공유 링크는 `/share/?k=…` 카드 페이지로 연결되며 **생년월일시는 담지 않고** 결과 요약(점수·제목·이름)만 담습니다. 서버가 허용된 값(정해진 제목 목록, 점수 범위, 이름 10자)만 받아 카드와 Open Graph를 만들고, 검색 색인에서는 제외합니다.
- **페이지 공유**(결과 공유가 없는 페이지 하단): 카카오톡 · 공유 시트 · 링크 복사 · X · 페이스북 · 밴드.

## GA4 이벤트

`page_location`에는 표준 UTM 6종과 `gclid`·`fbclid`만 남기고, 이전 페이지 URL의 쿼리·`#`도 제거합니다. 공유 카드 제목은 일반 제목으로 보내며, 결과 공유 버튼은 개인 결과 URL을 자동 이탈 클릭 수집용 링크에 남기지 않습니다. 앱 이벤트에는 생년월일·출생 시각·개인 점수·등급을 보내지 않습니다. GA4의 향상된 측정·맞춤 정의·이벤트 수정 규칙은 관리 화면에서도 별도로 확인해야 합니다.

| 이벤트 | 매개변수 | 시점 |
|--------|----------|------|
| `calc_start` | `tool`, `entry_point` | 첫 입력 변경 또는 첫 제출, 문서당 한 번. 저장 결과 자동 복원은 제외 |
| `calc_attempt` | `tool`, `entry_point` | 검증 전 제출 시도. 오류가 난 시도도 포함 |
| `calc_submit` | `tool`, `entry_point` | 폼 검증 통과. 토정비결은 작괘 검증 후 해설 로드 전 |
| `calc_result` | `tool`, `calc_origin`, `entry_point`, `reading_date` | 모든 계산 성공. `form`·`session_restore`·`device_restore`·`legacy_restore`·`date_refresh` 구분 |
| `calc_complete` | `tool`, `calc_origin=form`, `entry_point`, `reading_date` | 직접 제출한 계산 성공만. 홈 제출 후 오늘 페이지로 넘긴 결과도 한 번 포함 |
| `form_error` | `tool`, `entry_point`, `error_field` | `birth_date`·`gender`·`birth_time`·`reading_load`. 입력값이나 오류 원문은 전송하지 않음 |
| `ad_slot_view` | `ad_provider`(coupang), `ad_slot`(common/lucky), `ad_context`(content/result_footer/result), `ad_measurement_version`(1), `page_path`, query·fragment 없는 `page_location` | 활성 탭에서 슬롯 영역 50% 이상 도달, 같은 문서의 경로·슬롯 유형당 한 번 |
| `popup_eligible` / `view_promotion` / `select_promotion` / `popup_close` | `popup_id`, `popup_group` / `promotion_id`, `creative_slot` / 같음 / `popup_id`, `popup_action` | 운세책 팝업의 대상·노출·구매 버튼 클릭·닫기. 자세한 기준은 `docs/premium-funnel-measurement.md` |
| `ad_experiment_exposure` | 과거 실험 매개변수 | 과거 자료 전용. 새 배치에서는 전송하지 않음 |
| `result_view` | `ad_layout_version`, `ad_placement`, `tool`, `page_path`, `reading_date` | 활성 탭에서 결과의 첫 제목 50% 이상 도달, 같은 문서의 경로·운세 날짜당 한 번 |
| `result_section_view` | `tool`, `calc_origin`, `reading_date`, `section`, `page_path` | 요약·공유·분야·원국·캐릭터의 작은 섹션 표지 50% 도달. 경로·운세 날짜·섹션당 한 번. 본문 완독 지표가 아님 |
| `reading_area_select` | `tool`, `area` | 종합·분야 칩 선택. 분야 이름만 전송 |
| `reading_detail_open` | `tool`, `detail_type`(basis·area_detail·chart_detail) | 결과의 접힌 상세 열기 |
| `rank_reveal` / `story_card_open` | `tool` | 순위 공개 / 인생 캐릭터 카드 상세 열기. 순위·점수·캐릭터 식별자는 제외 |
| `profile_save_toggle` | `tool`, `save_enabled` | 기기 저장 선택 변경 |
| `profile_save` | `tool`(계산기), `save_status`, `save_action`(목록 관리) | 기기 저장 성공·실패. 목록 관리의 성공은 add·edit로 구분 |
| `profile_select` | `tool`(계산기), `selection_source`(form·manager) | 저장한 사람 선택. 이름·프로필 ID는 제외 |
| `saved_result_open` / `calendar_day_open` | `tool` | 저장 정보로 오늘 결과 열기 / 달력 날짜 상세 열기 |
| `share_landing_view` | `content_type=shared_result` | 공유 결과 착지 페이지 열기 |
| `story_result` | 개인 결과 값 없음 | 인생 캐릭터 결과 |
| `rank_result` | 개인 결과 값 없음 | 사주 랭킹 결과 |
| `compat_result` | 개인 결과 값 없음 | 궁합 결과 |
| `share` | `method`(kakao·native·copy·x·facebook·band·image), `content_type`, `item_id` | 공유 버튼 클릭 (GA4 권장 이벤트) |
| `share_image` | `content_type` | 결과 이미지 다운로드 시작. 실제 파일 저장 완료는 브라우저에서 확인할 수 없음 |
| `share_complete` / `share_handoff` / `share_cancel` / `share_failed` | `method`, `content_type`, `item_id`, `completion_type`(해당 시) | API 완료·외부 서비스/다운로드 인계·취소·실패. 외부 게시나 실제 파일 저장 완료를 보장하지 않음 |
| `tooltip_open` | `tip` | 정보 아이콘 설명 열기 |
| `faq_open` | `question` | FAQ 펼치기 |
| `select_content` | `content_type`(card·fun_card·cta·result_tab·share_landing·public_example), `item_id` | 카드·CTA·결과 탭·공유 카드 CTA 클릭 |

한국 검색 이용 흐름은 국가 `South Korea`, 세션 채널 `Organic Search`, 랜딩 경로를 기준으로 `page_view → calc_start → calc_attempt → calc_submit → calc_complete → result_view → share`를 나눠 봅니다. `calc_result`는 자동 복원도 포함하므로 직접 계산 전환에는 `calc_complete`를 사용합니다. `calc_origin=form`은 직접 제출(홈에서 넘긴 결과 포함), `session_restore`·`device_restore`·`legacy_restore`는 각각 탭·기기·이전 버전 입력 복원, `date_refresh`는 KST 날짜 변경 뒤 재계산입니다. 공개 예시는 계산 이벤트를 보내지 않습니다. 저장 복원만으로 재방문을 확정하지 않고 GA4 사용자·세션 정보와 함께 봅니다. 코드가 보내는 이름은 `calc_result`이며 운영 GA4의 과거 `fortune_view` 수정 규칙 적용 여부는 별도 확인이 필요합니다.

공유 URL에는 채널별 `utm_source=kakao|native|copy|x|facebook`, `utm_medium=share`, `utm_campaign=<공유 종류>`를 전송 직전에 붙입니다. UTM에 개인 입력이나 점수는 넣지 않습니다. 공통 이벤트에는 `measurement_version=3`·`usage_date`를 붙이며, 공유 랜딩 CTA에서 온 계산 이벤트에는 `entry_source=shared_result`를 붙입니다. 이전 버전과 비교할 때 배포 시점을 구분하세요.

기존 `source` 맞춤 정의는 새 `calc_origin` 데이터를 자동으로 읽지 않습니다. 배포 후 관리 화면의 측정기준 연결을 별도 변경해야 하며, 과거 데이터와 새 데이터는 적용 시점을 구분합니다.

실험 대상 페이지의 계산·공유 등 이벤트에도 같은 실험 매개변수를 붙입니다. 모바일(900px 이하)은 결과 중간의 중복 운세 메뉴를 숨기고, 위로 스크롤하면 기존 로고·주요 메뉴를 다시 표시합니다. 아래로 스크롤하면 헤더가 숨고 키보드 포커스가 들어오면 다시 나타납니다.

직접 계산 전환은 `calc_complete`, 공유 시도는 `share`, 클립보드·공유 API 완료는 `share_complete`로 구분합니다. 핵심 이벤트 합계는 구매나 고유 사용자 수가 아닙니다. GA4 맞춤 정의 등록과 과거 이벤트 수정 규칙 확인은 [TODO.md](TODO.md)에 남겨 두었습니다.

## 구조

```
src/engine/     사주 계산 엔진 (순수 함수, Node·브라우저 공용)
  core.js         간지·오행·십신·12운성·합충형 테이블, 조사(josa) 처리, 날짜 도우미
  calendar.js     일진·월건·세차, 24절기, 한국 음력(KASI), 서머타임
  chart.js        원국 세우기, 신강·신약, 용신, 신살, 대운
  fortune.js      기간 운세 점수(오늘·주간·월간·연간·월별)와 해설 생성
  lifetime.js     평생 운세, 결혼·자녀·재물·이사 시기
  compat.js       궁합 점수, 조심할 점, 결혼·자녀 시기, 결혼 길일
  tti.js          띠별 운세(연·일), 삼재, 띠 궁합
src/content/    사람이 읽는 문장 데이터 (운세 해설, 백과, 페이지 문구·FAQ)
src/site/       페이지 생성기 (layout·JSON-LD·sitemap·robots·rss·llms.txt)
src/client/     계산기 페이지의 브라우저 코드 (엔진은 계산기 페이지에서만 지연 로딩)
src/styles/     전체 스타일
scripts/build-site.mjs  정적 HTML 생성
server.js       Railway 운영 서버
tests/          node:test 테스트
```

## 페이지 구조 (SEO · AEO · GEO)

| 경로 | 내용 |
|------|------|
| `/` | 홈: 입력 폼, 오늘의 일진, 띠별 오늘의 운세, 운세 종류 |
| `/today/` `/tomorrow/` `/week/` `/month/` | 기간 운세 계산기 + 날짜 정보 + 계산 방법 + FAQ |
| `/year/{올해}/` `/year/{내년}/` | 연간 총운 + 1~12월 월별 운세 |
| `/lifetime/` `/compatibility/` `/manseryeok/` | 평생 운세, 사주 궁합, 만세력(원국 계산기) |
| `/life-story/` | 0~89세의 10년 단위 캐릭터 9개, 카툰 일러스트 상세창, 게임 능력치·연도별 흐름 |
| `/saju-ranking/` `/saju/ilju-ranking/` | 518,400가지 사주 중 내 순위와 근거, 60일주 평균 점수 랭킹 |
| `/share/` | 공유 카드 착지 페이지 (noindex) |
| `/manseryeok/{연}/` `/manseryeok/{연}/{월}/` | 24절기 시각, 날짜별 일진·음력 표 |
| `/tti/` `/tti/today/` `/tti/{연}/` `/tti/{연}/{띠}/` | 기본은 오늘의 운세, 선택한 출생 연도의 연간 해석·12개월 흐름 |
| `/tti/today/{띠}/` `/tti/tomorrow/{띠}/` | 해당 날짜의 띠 상세 해석 (목록에서는 확대창으로 표시) |
| `/tti/samjae/` `/tti/compatibility/` | 삼재 계산표, 12띠 궁합표 |
| `/saju/…` | 사주 백과: 60일주, 일간 10, 십신 10, 오행 5, 신살 10, 12운성, 용어 사전, 사주 보는 법 |
| `/about/` `/privacy/` | 계산 방법 공개, 개인정보처리방침 |
| `/guides/` `/guides/{주제}/` | 출생 시각·점수·궁합·토정비결 이용 가이드와 실제 계산 사례 |
| `/editorial/` `/contact/` | 작성·출처·수정 정책, 운영자·문의와 오류 제보 |

- **SEO**: 페이지마다 고유한 `title`·`description`·`canonical`, Open Graph·Twitter 카드, 이동 경로, 내부 링크(푸터 메뉴·관련 페이지), `sitemap.xml`, 의미 있는 h1~h2 구조. 검색 수집용 파일은 화면 메뉴에 노출하지 않습니다. 404는 실제 404 상태 코드로 응답합니다.
- **AEO(답변 엔진)**: 각 페이지 첫 문단을 질문에 바로 답하는 정의형 문장으로 쓰고, 핵심 정리 표와 질문형 FAQ(`FAQPage` 구조화 데이터)를 둡니다.
- **GEO(생성형 엔진)**: `llms.txt`·`llms-full.txt`로 사이트 요약과 핵심 사실을 제공하고, `robots.txt`에서 GPTBot·ClaudeBot·PerplexityBot·Google-Extended·Yeti(네이버) 등을 명시적으로 허용합니다. 계산 규칙을 `/about/`에 공개해 인용 가능한 근거를 둡니다.
- **구조화 데이터(JSON-LD @graph)**: Organization, WebSite, WebPage, BreadcrumbList, WebApplication(계산기), Article(백과·띠), FAQPage, DefinedTermSet(용어 사전), HowTo(사주 보는 법), ItemList, Dataset(만세력).
- **네이버**: `naver-site-verification` 메타 유지, `rss.xml`(사주 백과 피드) 제공.

### 날짜와 연도

운영 서버는 한국 날짜가 바뀌면 렌더러를 새로 만들어 오늘·내일·띠별 오늘의 운세와 올해/내년 연도 페이지를 자동으로 갱신합니다(재배포 불필요). 정적 호스팅에 `dist/`만 올릴 경우에는 날짜가 바뀌는 페이지를 위해 매일 다시 빌드해야 합니다.

### 검색 등록 체크리스트

1. `SITE_URL`을 실제 도메인으로 설정하고 재배포
2. Google Search Console·네이버 서치어드바이저·Bing 웹마스터 도구에 `https://도메인/sitemap.xml` 제출
3. 네이버 서치어드바이저에 `https://도메인/rss.xml` 제출
4. 해설·백과 문장을 고치면 `src/site/content-revisions.js`에 해당 경로의 수정일을 기록해 `lastmod`·`dateModified`에 반영

## 계산 원리 요약

- 년주는 입춘, 월주는 절기 절입 시각(한국 표준시로 환산)으로 바뀝니다. 일주는 60일 주기입니다. 새 입력은 자·축·인·묘 등 시진을 선택하며, 대표 시각을 사용하고 밤 자시는 다음 날 일주로 계산합니다. 기존 정확한 시각 입력은 동경 127.5° 평균태양시(표준시 −30분) 보정 후 밤 11시 30분부터 다음 날 자시로 계산합니다.
- 기존 정확한 시각 입력에는 1948~51·1955~60·1987~88년 서머타임과 1954~61년 UTC+8:30 표준시를 보정합니다. 음력 입력은 한국천문연구원 기준으로 변환합니다.
- 기간 간지의 십신·용신 여부·12운성, 원국 지지와의 합·충·형·원진·해·파, 천간합·충, 신살을 분야별 가중치로 더하고, `round(60 + 40 × tanh((원점수 − 기준값) / 폭))`으로 환산하고 8~99점으로 제한합니다. 기간별 평균과 상쇄로 중앙에 모일 수 있으며 성공 확률을 의미하지 않습니다.
- 자세한 규칙은 사이트의 `/about/` 페이지에 있습니다.

### 사주 랭킹

- 점수 = 오행 균형(엔트로피, 25) + 일간 강약 중화(20) + 용신·희신 비중(15) + 길신(천을귀인·문창·식신·정관·정재·정인, 15) + 합(육합·천간합·삼합, 15) + 충·형·원진 감점(최대 −18) + 특수 신살(괴강 +3, 양인·백호 −1) + 기본 12.
- `scripts/gen-rank.mjs`가 가능한 모든 원국(4기둥 518,400가지, 3기둥 43,200가지)을 계산해 `src/content/rank-table.js`(분포표·항목 평균·60일주 평균)를 만듭니다. 규칙을 바꾸면 다시 실행하세요. 테스트가 3기둥 표를 전수 재계산해 규칙과 표가 어긋나면 실패합니다.
- 순위 = 내 점수보다 높은 사주 수 + 1. 근거는 항목별 점수를 전체 평균과 비교해 보여 줍니다.

### 사주로 본 내 인생

- 0~29세는 년주·월주, 30~59세는 일주, 60세 이후는 시주를 뿌리로 보고, 그 시기를 지나는 대운(대운 시작 전은 월주)을 겹치는 햇수만큼 반영합니다(대운 70%·원국 30%).
- 시기에서 가장 강한 십신 → 직업 계열, 분야 점수와 앞선 챕터의 직업 → 세부 직업. `src/content/character-jobs.js`의 모험 직업 50종·몰락형 10종을 사용하며 직업별 실제 일러스트·고유 스킬·퀘스트가 있다. 같은 계열의 새 직업을 우선하고 동점만 결정론적 키로 푼다.
- 시기 점수 → 수식어(45점 미만이면 계열별 몰락형), 신살 → 보조 스킬, 분야별 점수에 게임 전용 직업 보정 → 능력치(1~99), 아홉 구간을 세 시기로 묶은 평균 → 인생 곡선 유형(7종). 운세 원점수·랭킹 산식은 변경하지 않는다.
- 캐릭터 도감에서 전체 직업의 그림·스킬·보정값을 살펴볼 수 있다. 공유 코드는 `v2.<수식어 번호>.<직업 ID>`로 저장하고 기존 십신 코드·3시기 공유 주소도 계속 읽는다. 이미지 생성 도구·프롬프트·원본 경로는 `docs/character-art.json`에 기록한다.

- 실제 화면은 0~9세부터 80~89세까지 3×3 카드로 표시합니다. 직업·몰락형별 카툰 이미지 60종과 접두사별 배지를 조합합니다. 생성 프롬프트는 `docs/character-art.json`에 있습니다.
- 게임 능력치 = `50 + (분야 점수 − 60) × 2.2 + 직업 보정`을 반올림해 1~99로 제한합니다. 일반 운세·랭킹 산식에는 적용하지 않습니다.

### 기기 저장 및 순위 데이터

- `이 기기에 저장`을 선택할 때만 IndexedDB에 나·상대 입력을 보관합니다. 미선택 입력은 같은 탭의 sessionStorage에만 남습니다. 이전 버전이 자동 저장한 localStorage 입력은 현재 탭으로만 옮기고 바로 지웁니다(저장은 다시 선택해야 함). 삭제 버튼은 두 사람의 저장본을 함께 지웁니다.
- `npm run generate:leaders`는 기존 랭킹 산식과 이론 분포표를 유지하며 종합·5개 분야 각각 1위부터 상위 대표 조합 100개를 저장합니다. 같은 점수는 공동 순위이며, 동점 대표는 출생일이 확인된 조합을 우선합니다. 1930년 이후 양력 날짜·시진은 실제 입력 경로로 재검증하고, 날짜가 미확인이어도 상위 조합을 제외하지 않습니다. 실제 사람의 순위가 아닙니다.
- 명예의 전당과 궁합 추천은 분야별 최대 100개를 5개씩, 1~20페이지로 표시합니다. 목록 크기와 페이지 단위는 `src/domain/ranking-list.js`에서 함께 관리합니다. 궁합은 기준 인물의 양력 출생연도 ±10년 범위에서 검색하며, 분야나 기준 인물을 바꾸면 1페이지로 돌아갑니다.
- 명예의 전당은 출생시간 입력 여부와 관계없이 **시간 제외 3기둥(년·월·일주) 기준**으로 고정합니다. 상세의 내 비교 점수도 입력한 생년월일에서 시간을 제외해 다시 계산합니다. 개인 랭킹·업적·개운 가이드·공유 결과는 기존처럼 입력한 출생시간을 반영하며, 기존 산식과 분포표는 변경하지 않습니다.
- 개인 랭킹의 개운 가이드는 평균 대비 낮은 항목의 근거와 용신·희신·기신을 사용합니다. 색·방향은 공통 오행 데이터에서 가져오며, 소품이나 행동으로 원래 점수를 바꾸지 않습니다.
- UI·캐릭터 배지는 Lucide SVG, X·Facebook·KakaoTalk은 Simple Icons의 로고를 사용합니다. 출처와 라이선스는 `docs/icon-licenses.md`에 기록합니다.
