# 프리미엄 구매 측정 계약

2026-11-26 FOR-010. 판매 상품은 `bundle`(한 사람의 토정비결·평생 사주·내년 신년운세)과 `compatibility`(두 사람의 궁합)다. 두 상품 모두 990원이며 `commerce_version=5`, 공통 `measurement_version=4`를 사용한다. 묶음은 `purchase.items`에 상품 한 줄, 수량 1, 금액 990 KRW로 기록한다. 같은 주문에서 세 풀이를 열거나 다운로드해도 거래는 한 건이다.

## 무료 콘텐츠에서 상품으로

띠별·사주·가이드 본문 하단과 개인 무료 계산 결과 하단에 관련 상품의 실제 목차 3개, 가격, 미리보기 링크를 표시한다. 개인 결과에서는 계산 전에는 표시하지 않는다. 목차·이름·가격은 상품 도메인 정의에서 가져온다.

| 이벤트 | 실제 발생 조건 | 해석 한계 |
| --- | --- | --- |
| `premium_menu_click` | 상단 프리미엄 메뉴 클릭 | 목록 직접 방문과 본문 링크 제외 |
| `view_item_list` | 상품 CTA의 절반 이상이 활성 탭 화면에 보임 | 카드 전체를 읽었다는 뜻은 아님. 문서 내 pathname·지면·상품별 1회 |
| `select_item` | 해당 CTA 클릭 | 클릭한 상품을 구매했다는 뜻은 아님 |
| `view_item` | 상품 구매 화면 초기화 | 개인 정보 입력 완료가 아님 |
| `checkout_input_start` | 출생 폼 첫 입력 또는 저장 프로필 선택, 화면당 1회 | 입력값·이름 전송 없음 |
| `checkout_subject_confirm` | 운세보기로 유효한 대상·연도를 기기 안에서 확정 | 미리보기·주문 요청 없음. 자동 복원 후에도 확인 시 발생 |
| `begin_checkout` | 선택한 무료 미리보기 응답 성공 | 직접 결제하면 발생하지 않음 |
| `payment_attempt` | 확인 동의 후 결제 버튼 클릭 또는 미결제 주문 재시도 | 승인 요청 성공이 아님 |
| `add_payment_info` | 결제 준비 API 성공 후 SDK에 결제수단 전달 | 결제창 표시·카드 입력·승인 성공을 보장하지 않음 |
| `purchase` | live PAID 주문·금액 확인 및 보고서 권한 재검증 응답 성공 | 브라우저에서 전송하므로 광고 차단·창 종료 등으로 누락 가능 |
| `purchase_error` | 아래 진단 단계에서 실패 또는 확인 필요 상태 관측 | 결제 실패 건수·고유 주문 수와 동일하지 않음 |

`item_list_id`는 `home_reports`, `shop_catalog`, `reading_footer`다.
`purchase`는 주문 ID를 `transaction_id`로 사용하며 기존 메모리·로컬 저장 중복 방지를 유지한다. 테스트 주문, 단순 클릭, 대기 주문은 매출로 보내지 않는다.

## 운세책 팝업 (2026-12-26)

한국어 홈에 들어오면 뜨는 포스터(`home`)와 띠별 본문을 다 읽은 뒤 뜨는 작은 카드(`zodiac`)다. 신년운세 판매 기간(2월 말까지)에만 HTML에 들어간다. 노출 규칙은 `src/domain/book-popup.js`, 동작은 `src/client/book-popup.js`에 있다.

| 이벤트 | 실제 발생 조건 | 주요 매개변수 |
| --- | --- | --- |
| `popup_eligible` | 노출 조건을 채움. **두 비교군 모두** 방문(탭)·지면당 1회 | `popup_id`(home·zodiac), `popup_group`(popup·control) |
| `view_promotion` | 팝업이 실제로 열림. 작은 카드는 절반 이상 보일 때 | `promotion_id`(book_2027_home·book_2027_zodiac), `creative_name`, `creative_slot` |
| `select_promotion` | 팝업의 구매 버튼 클릭 | 위와 같음 |
| `popup_close` | 팝업을 닫음 | `popup_id`, `popup_action`(close·hide_day·outside) |

- 기존 `premium_route_view/click`, `premium_entry`에도 `/|popup|book`, `/tti/…|popup_mini|book`으로 남아 주문서 도착까지 이어서 볼 수 있다.
- `popup_group`은 사용자 속성으로도 보낸다. 상품 조회·주문서·결제 이벤트를 비교군별로 나눌 때 쓴다. GA4 관리 화면에서 **사용자 범위** 맞춤 측정기준 `popup_group`, **이벤트 범위** `popup_id`, `popup_action`을 등록해야 보고서에서 나눌 수 있다. 등록 전 데이터는 소급되지 않는다.
- 비교군 비율은 `POPUP_SHARE`(0.5)다. 비교군끼리는 `popup_eligible` 사용자 수를 분모로 쓴다. `view_promotion`은 팝업군에만 있으므로 분모로 쓰지 않는다.
- 닫기는 그 방문의 그 지면에만, '하루 동안 보지 않기'는 24시간 동안 두 지면에 적용한다. 이 브라우저에서 결제한 사람, 저장이 막힌 브라우저, 영어 화면, `#`이 붙은 주소에는 띄우지 않는다.
- `/?popup=show`, `/tti/today/?popup=show`는 확인용 주소다. 비교군·숨김 기록과 관계없이 띄우고 팝업 이벤트를 보내지 않는다.

## 미리보기 범위와 새 지면 (2026-12-26)

- 판매 중인 해(`bundleYear`)의 월별 풀이는 가장 높은 달만 전문을 보여 준다. 나머지 달은 점수와 이유 한 문장까지다. 상품 화면의 토정비결 미리보기는 음력 1월만 전문이다. 지난 해와 영어 화면은 그대로다.
- 새 지면: `month_locked`(잠긴 달에서 주문서로), `year_card`(`/year/{판매 연도}/`의 운세책 카드).
- 결제 전 한 쪽 미리보기는 이어 온 분야나 목차에서 고른 분야로 연다. 서버 `previewArea`는 일곱 분야를 받는다.
- 바꾼 날 전후의 `premium_route_click`·`checkout_subject_confirm`과 함께 `/today/` 재방문율을 본다. 재방문율이 떨어지면 미리보기 범위를 다시 넓힌다.

## 지면별 조회와 구매

| 지면 | 페이지 조회 | 상품별 구매 완료 |
| --- | --- | --- |
| 상품 목록 /shop/ | `view_shop` | — |
| 내 운세 3종 묶음 및 기존 단품 판매 주소 | `view_bundle` | `purchase_bundle` |
| 두 사람 궁합 | `view_compatibility` | `purchase_compatibility` |


각 조회는 해당 문서 진입 시 전송한다. 묶음 상품은 `reading_year`에 대상 연도를 담아 같은 이벤트 이름으로 매년 이어서 측정한다. 상품별 구매는 표준 `purchase`와 같은 승인·중복 방지 조건에서 한 번 전송한다. 매출 금액과 거래 ID는 표준 이벤트에만 담는다. 구매 전체 건수는 `purchase`, 개별 상품 건수는 위의 상품별 이벤트로 확인한다.

## 오류 진단

`checkout_stage`: `configuration`, `preview`, `order_create`, `sdk_load`, `payment_prepare`, `payment_window`, `payment_return`, `report_load`.

`error_code`: `consent_required`, `http_4xx`, `http_5xx`, `request_failed`, `provider_error`, `provider_check_required`.

PG 복귀 후 `/shop/orders/?payment=check`는 `payment_return / provider_check_required`로 기록한다. 새로고침하면 다시 기록될 수 있으며 승인 실패로 확정하지 않는다. 상세 원인은 서버의 기존 `fortune_payment_failed` 진단과 대조한다.
오류 이벤트에는 원본 오류 메시지·출생 정보·개인 이름·주문 ID·인증 값을 넣지 않는다. HTTP 응답 본문을 읽지 못하면 `request_failed`로 분류할 수 있다.

GA 맞춤 이벤트 차원은 `checkout_stage`, `error_code`, `commerce_version`을 사용한다. 내부 계산 동작명 `form/saved/sample/shared_result`를 `source`로 전달하려 하면 `calc_origin`으로 옮긴다. 실제 캠페인 source는 보존한다. 이 방어 처리는 과거 데이터와 이미 캐시된 구버전 코드를 수정하지 않는다.

## GA에서 해석할 때

11월 18일판의 직접 구매 퍼널은 닫힌 퍼널 `view_item → begin_checkout → purchase`로 설정한다. 장바구니가 없으므로 `add_to_cart`를 필수 단계로 쓰지 않는다. 단계 사이 다른 이벤트를 허용하며 기기별로 나눈다. 동일 세션·특정 제한 시간 조건은 별도로 적용하지 않았다. 기간과 조건이 다른 퍼널끼리 직접 비교하지 않는다.

11월 22일판은 같은 세션에서 상단 메뉴 클릭 → 목록 도착 → 상품 선택(`item_list_id=shop_catalog`) → 상품 열기 → 입력 시작 → 결제 시도 → PG 전달 → 구매를 순서대로 센다. 상품 직접 진입은 상품 열기부터 따로 집계한다. 미리보기는 선택 분기다. 이전판과 비교할 공통 구간은 상품 열기 → 결제 시도 → 구매이며 배포 당일과 내부 QA를 구분한다. 직접 결제에서 발생한 입력 오류는 `input / invalid_input`으로 기록한다. PG 승인 성공은 서버 승인 기록으로 대조한다.

11월 23일판에서는 같은 세션의 상품 열기 → 대상 확정 → 결제 시도 → PG 전달 → 구매를 비교한다. 최근 대상 자동 선택 시 입력 변경이 없으므로 입력 시작을 필수 단계에서 뺀다. 미리보기는 출생 정보 서버 처리에 따로 동의한 이용자만 거치는 분기다.

기존 GA 수정 규칙 `calc_result → fortune_view`, `fortune_type=[[tool]]`는 유지한다. `fortune_view`, `zodiac_fortune_view` 같은 이용 주요 이벤트를 구매 수와 합산하지 않는다. 구매 주요 이벤트 이름은 `purchase`다.

띠별 조회 생성 규칙은 KR/EN, www 유무, 오늘·내일·연간 허브와 띠 상세를 포함한다. 궁합표·삼재는 제외한다. 설정 변경 이전 누락 건은 복원하지 않는다.

당일 GA는 처리 중 데이터다. 이벤트별 총 사용자 수를 나눈 값을 사용자 순서 퍼널로 간주하지 않는다. DB의 `created_at`은 주문 생성 시각으로 승인 시각과 다르다. 실제 승인일 매출 대조는 PG 승인 기록을 기준으로 해야 한다.

## 검증

`tests/browser/premium-funnel.spec.js`는 320/390/768/1440px, KR/EN 연결, SPA 이동, 실제 노출·중복 방지, 무료 결과 후 진입, 묶음·궁합 결제 단계, HTTP·PG 오류와 개인정보 제외를 검사한다. 외부 통신과 결제 SDK를 가로채 실제 결제·GA 실적을 만들지 않는다. 운영 GA 수신과 다음 실제 승인 거래의 대조는 별도 관찰 대상이다.

모바일 무료 운세 본문은 기본 17px·큰 글자 19px, 구매한 운세 본문은 18px로 표시한다. 좁은 상품 화면은 목차와 가격·버튼을 세로로 배치하고, 구매 버튼 높이는 52px 이상을 확보한다. 구매한 운세의 목차는 눌러 이동하는 박스로 제공하며, 궁합 비교표는 가로로 이동해도 연도 열을 유지한다. KR/EN 무료 결과와 가이드, 묶음에 포함된 풀이와 궁합의 밝은·어두운 테마에서 본문 크기·터치 영역·가로 넘침·표 키보드 스크롤을 검사한다.

변경 전 토정비결·평생 사주·신년운세 단품 판매와 묶음 판매는 서로 다른 상품이다. 기존 단품 주문을 다시 열 때는 기존 상품 ID를 유지한다. 매출과 구매 주요 이벤트는 기존 표준 `purchase`를 사용한다.
