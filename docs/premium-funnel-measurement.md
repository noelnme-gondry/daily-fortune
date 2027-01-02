# 프리미엄 구매 측정 계약

운세책(`bundle`), 두 사람의 궁합(`compatibility`), 판매 중인 강화판 단품은 각각 990원이다. `commerce_version=5`, 공통 `measurement_version=4`를 사용한다. 운세책과 함께 주문한 강화판은 `items`에 한 권당 500원씩 별도 항목으로 넣는다. 여러 사람용 선택권은 수량과 할인 적용 단가로 기록한다. 같은 주문에서 여러 풀이를 열거나 다운로드해도 거래는 한 건이다.

## 2027년 1월 · 상품을 발견한 경로

이 변경을 배포한 시각부터 메뉴 노출과 상품 추천 노출을 분리한다. 배포 당일은 전후 비교에서 제외한다. 이전의 `premium_route_view`에는 고정 메뉴도 들어갔고, 이전의 `view_item`은 주문서 초기화가 끝나야 발생했다. 배포 전후의 원시 건수 차이만으로 구매 의도가 달라졌다고 해석할 수 없다.

| 진입 지점 | 같은 세션에서 확인할 순서 |
| --- | --- |
| 오늘·내일 운세 | `fortune_view` → `premium_route_view` → `premium_route_click` → 같은 상품의 `view_item`. 예를 들어 `/today/\|question_money\|money`에서 `item_id=money`까지 본다. 직접 분야를 누른 방문은 `reading_area_select`로 나눈다. |
| 띠별 오늘·내일 | `zodiac_personal_offer_view` → `zodiac_personal_click` → `zodiac_personal_result` → 개인 풀이의 상품 경로. 두 버튼의 노출은 따로 집계되므로 합산 건수를 방문자 수로 쓰지 않는다. |
| 판매 연도 신년운세 | 첫 요약의 `annual_preview` → 운세책 `view_item`. 예를 들어 `/year/2027/\|annual_preview\|book`의 목적 상품은 `bundle`이다. |
| 홈·상품 목록 | 동일한 `item_list_id`와 상품의 `view_item_list` → `select_item` → `view_item`. 홈의 운세책은 `home_reports`, 강화판은 `home_guides`, 전체 목록은 `shop_catalog`다. |
| 공통 메뉴·전체 보기 | `premium_nav_view` → `premium_nav_click` → `view_shop` 또는 연결된 상품의 `view_item`. `premium_entry`는 최초 진입에만 발생한다. |
| 상품 상세 직접 유입 | `view_item`부터 시작한다. 이전 단계가 없는 방문을 별도 집계한다. |

상세에서는 `view_item → checkout_ready → checkout_review → payment_attempt → purchase` 순서로 본다. 재시도는 따로 분리한다. 주문서 준비율은 같은 상품을 조회한 세션 중 `checkout_ready`까지 발생한 세션의 비율이다. `begin_checkout`은 선택형 미리보기 분기다.

지면별로 무료 결과를 본 고유 세션 중 같은 방문에서 추천 상품 상세에 도달한 세션의 비율과, 결과 1,000세션당 구매 세션 수를 함께 기록한다. 비교 기간과 언어·기기·판매 설정을 맞춘다. 결과 화면을 분모로 쓸 때 상품 화면에만 있는 항목이나 버튼 노출 조건을 걸지 않는다. 클릭이 잡히지 않은 직접 방문과 미귀속은 별도로 보고한다. 이벤트 수만 있는 스냅샷으로 사용자 전환율을 계산할 수 없다.

## 무료 콘텐츠에서 상품으로

띠별·사주·가이드 본문 하단과 개인 무료 계산 결과 하단에 관련 상품의 실제 목차 3개, 가격, 미리보기 링크를 표시한다. 개인 결과에서는 계산 전에는 표시하지 않는다. 목차·이름·가격은 상품 도메인 정의에서 가져온다.

| 이벤트 | 실제 발생 조건 | 해석 한계 |
| --- | --- | --- |
| `premium_menu_click` | 상단 프리미엄 메뉴 클릭 | 목록 직접 방문과 본문 링크 제외 |
| `view_item_list` | 상품 CTA의 절반 이상이 활성 탭 화면에 보임 | 카드 전체를 읽었다는 뜻은 아님. 문서 내 pathname·지면·상품별 1회 |
| `select_item` | 해당 CTA 클릭 | 클릭한 상품을 구매했다는 뜻은 아님 |
| `view_item` | 활성 탭에서 한국어 판매 상세가 표시됨 | 문서당 1회. 주문서 스크립트 로딩 전에도 기록 |
| `checkout_ready` | 주문서 입력이 가능한 상태로 초기화됨 | 결제 수단 조회 성공과 구분 |
| `checkout_input_start` | 출생 폼 첫 입력 또는 저장 프로필 선택, 화면당 1회 | 입력값·이름 전송 없음 |
| `checkout_subject_confirm` | 운세보기로 유효한 대상·연도를 기기 안에서 확정 | 미리보기·주문 요청 없음. 자동 복원 후에도 확인 시 발생 |
| `checkout_review` | 한 명 또는 궁합 주문 확인 화면을 열거나 여러 사람용 선택권 수량을 확정하고 주문을 제출함 | 확인 화면에서 나중에 추가한 강화판은 결제 시도 금액에 반영 |
| `begin_checkout` | 선택한 무료 미리보기 응답 성공 | 직접 결제하면 발생하지 않음 |
| `payment_attempt` | 확인 동의 후 결제 버튼 클릭 또는 미결제 주문 재시도 | 승인 요청 성공이 아님 |
| `add_payment_info` | 결제 준비 API 성공 후 SDK에 결제수단 전달 | 결제창 표시·카드 입력·승인 성공을 보장하지 않음 |
| `purchase` | live PAID 주문·금액 확인 및 보고서 권한 재검증 응답 성공 | 브라우저에서 전송하므로 광고 차단·창 종료 등으로 누락 가능 |
| `purchase_error` | 아래 진단 단계에서 실패 또는 확인 필요 상태 관측 | 결제 실패 건수·고유 주문 수와 동일하지 않음 |

- 단건과 선택권을 포함한 주문 확인 도달은 `checkout_review`, 결제 버튼 사용은 `payment_attempt`로 본다. 선택권에는 별도 확인 화면이 없어 두 이벤트가 함께 발생한다. 버튼 재시도도 포함하므로 고유 주문 수와 구별한다. 도입 이전 기간의 공통 결제 시도 지표도 `payment_attempt`다.
- 두 이벤트에 주문 수량 `quantity_band`(`1`, `2_19`, `20_plus`)를 넣는다. 궁합은 두 사람이어도 한 건이다. `payment_attempt`의 `preview_state`는 현재 주문 확인 화면에서 미리보기가 성공했으면 `preview`, 그 외에는 `direct`, 기존 대기 주문에서 다시 결제하면 `retry`다. `begin_checkout`의 기존 미리보기 성공 조건은 유지한다.
- `premium_arrival`은 첫 도착, 재진입, 직접 방문, 미귀속을 구분한다. [버튼별 도착 기준](./myod-design-test.md)을 참고한다.

`item_list_id`는 `home_reports`, `shop_catalog`, `reading_footer`다.
`purchase`는 무작위 주문번호와 분석 전용 접두어를 SHA-256으로 변환한 `tx_` 식별자를 `transaction_id`로 사용한다. 같은 주문은 같은 식별자를 사용하고 이전 버전에서 전송한 로컬 기록도 중복 검사에 포함한다. Web Crypto 사용이 불가능하면 원문 전송 없이 구매 계측을 건너뛴다. 변경 전후의 GA 거래 ID는 직접 연결할 수 없다. 테스트 주문, 단순 클릭, 대기 주문은 매출로 보내지 않는다.

## 월별 점수에서 두 분야 비교

한국어 개인 풀이에서 `tool`이 `today`인 경우와 `year`인 경우를 나눠 본다. 그래프 아래 두 분야 비교 제목이 활성 탭에서 절반 이상 보이면 `month_pair_view`, 사용자가 비교를 펼쳐 처음 결과를 확인하면 `month_pair_reveal`을 기록한다. 둘 다 같은 문서에서 프로필이나 조합을 바꿔도 한 번만 센다. 선택한 두 분야와 추천 월, 점수, 출생 정보는 이벤트에 담지 않는다.

무료 견본은 `month_pair`, 주문서는 `month_pair_order` 위치로 구분한다. 예를 들어 오늘 결과의 주문 링크는 `content_group=/today/|month_pair_order|book`이다. 링크별 노출과 클릭은 `premium_route_view`, `premium_route_click`으로, 실제 상품 화면 도착은 `premium_arrival`로 확인한다. 이미 보관함에 책이 있거나 만 20세 미만이면 두 분야 비교 결과에 주문 링크가 없으므로 주문 링크 노출을 기준으로 클릭률을 계산한다. 구매 완료는 별도로 `purchase`에서 확인한다.

## 운세책 팝업 (2026-12-26)

일반 한국어 홈은 운세책 배너를 보여 준다. 강화판 판매 설정에서는 홈 포스터를 띄우지 않는다. 강화판을 끈 홈의 포스터(`home`)와 띠별 본문을 다 읽은 뒤 뜨는 작은 카드(`zodiac`)다. 신년운세 판매 기간(2월 말까지)에만 HTML에 들어간다. 노출 규칙은 `src/domain/book-popup.js`, 동작은 `src/client/book-popup.js`에 있다.

| 이벤트 | 실제 발생 조건 | 주요 매개변수 |
| --- | --- | --- |
| `popup_eligible` | 노출 조건을 채움. **두 비교군 모두** 방문(탭)·지면당 1회 | `popup_id`(home·zodiac), `popup_group`(popup·control) |
| `view_promotion` | 팝업이 실제로 열림. 작은 카드는 절반 이상 보일 때 | `promotion_id`(book_2027_home·book_2027_zodiac), `creative_name`, `creative_slot` |
| `select_promotion` | 팝업의 구매 버튼 클릭 | 위와 같음 |
| `popup_close` | 팝업을 닫음 | `popup_id`, `popup_action`(close·hide_day·outside) |

- 배너 노출과 선택은 `view_item_list`와 `select_item`에서 `promotion_id=book_2027_banner`, `creative_slot=banner`로 분리한다. 연도는 실제 표지를 따른다. `/|banner|book`으로 주문서 도착까지 본다. 배너는 포스터 비교군의 노출 건수에 넣지 않는다.
- 기존 `premium_route_view/click`, `premium_entry`에도 `/|popup|book`, `/tti/…|popup_mini|book`으로 남아 주문서 도착까지 이어서 볼 수 있다.
- `popup_group`은 사용자 속성으로도 보낸다. 상품 조회·주문서·결제 이벤트를 비교군별로 나눌 때 쓴다. GA4 관리 화면에서 **사용자 범위** 맞춤 측정기준 `popup_group`, **이벤트 범위** `popup_id`, `popup_action`을 등록해야 보고서에서 나눌 수 있다. 등록 전 데이터는 소급되지 않는다.
- 비교군 비율은 `POPUP_SHARE`(0.5)다. 비교군끼리는 `popup_eligible` 사용자 수를 분모로 쓴다. `view_promotion`은 팝업군에만 있으므로 분모로 쓰지 않는다.
- 닫기는 그 방문의 그 지면에만, '하루 동안 보지 않기'는 24시간 동안 두 지면에 적용한다. 저장 제한·영어 화면에서는 팝업을 띄우지 않는다. 홈 포스터는 `#`이 붙은 주소에서도 생략한다.
- 이 브라우저에서 같은 연도의 운세책 구매나 구상점 주문을 확인하면 포스터·띠별 카드를 띄우지 않고 홈 배너를 구매 보관함으로 연결한다. 다른 상품이나 과거 연도 주문에는 적용하지 않는다. 상품 정보가 없는 구버전 구매 기록은 보관함을 확인하기 전까지 팝업을 생략한다. 이 연도 기록은 홍보 안내에만 쓰며 열람 권한은 서버에서 검증한다.
- `/?popup=show`, `/tti/today/?popup=show`는 확인용 주소다. 비교군·숨김 기록과 관계없이 띄우고 하루 숨김이나 캠페인 노출·클릭·도착에 반영하지 않는다. 실판매 검증은 검수 매개변수 없이 일반 주소에서 진행한다.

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

11월 18일에 쓰던 `view_item → begin_checkout → purchase` 순서는 미리보기를 선택한 경우에만 적용한다. 장바구니가 없으므로 `add_to_cart`를 필수 단계로 쓰지 않는다. 단계 사이 다른 이벤트를 허용하며 기기별로 나눈다. 동일 세션·특정 제한 시간 조건은 별도로 적용하지 않았다. 기간과 조건이 다른 퍼널끼리 직접 비교하지 않는다.

11월 22일판은 같은 세션에서 상단 메뉴 클릭 → 목록 도착 → 상품 선택(`item_list_id=shop_catalog`) → 상품 열기 → 입력 시작 → 결제 시도 → PG 전달 → 구매를 순서대로 센다. 상품 직접 진입은 상품 열기부터 따로 집계한다. 미리보기는 선택 분기다. 이전판과 비교할 공통 구간은 상품 열기 → 결제 시도 → 구매이며 배포 당일과 내부 QA를 구분한다. 직접 결제에서 발생한 입력 오류는 `input / invalid_input`으로 기록한다. PG 승인 성공은 서버 승인 기록으로 대조한다.

11월 23일판에서는 같은 세션의 상품 열기 → 대상 확정 → 결제 시도 → PG 전달 → 구매를 비교한다. 최근 대상 자동 선택 시 입력 변경이 없으므로 입력 시작을 필수 단계에서 뺀다. 미리보기는 출생 정보 서버 처리에 따로 동의한 이용자만 거치는 분기다.

기존 GA 수정 규칙 `calc_result → fortune_view`, `fortune_type=[[tool]]`는 유지한다. `fortune_view`, `zodiac_fortune_view` 같은 이용 주요 이벤트를 구매 수와 합산하지 않는다. 구매 주요 이벤트 이름은 `purchase`다.

띠별 조회 생성 규칙은 KR/EN, www 유무, 오늘·내일·연간 허브와 띠 상세를 포함한다. 궁합표·삼재는 제외한다. 설정 변경 이전 누락 건은 복원하지 않는다.

당일 GA는 처리 중 데이터다. 이벤트별 총 사용자 수를 나눈 값을 사용자 순서 퍼널로 간주하지 않는다. DB의 `created_at`은 주문 생성 시각으로 승인 시각과 다르다. 실제 승인일 매출 대조는 PG 승인 기록을 기준으로 해야 한다.

## 검증

`tests/browser/premium-funnel.spec.js`는 320/390/768/1440px, KR/EN 연결, SPA 이동, 실제 노출·중복 방지, 무료 결과 후 진입, 묶음·궁합 결제 단계, HTTP·PG 오류와 개인정보 제외를 검사한다. 외부 통신과 결제 SDK를 가로채 실제 결제·GA 실적을 만들지 않는다. 운영 GA 수신과 다음 실제 승인 거래의 대조는 별도 관찰 대상이다.

모바일 무료 운세 본문은 기본 17px·큰 글자 19px, 구매한 운세 본문은 18px로 표시한다. 좁은 상품 화면은 목차와 가격·버튼을 세로로 배치하고, 구매 버튼 높이는 52px 이상을 확보한다. 구매한 운세의 목차는 눌러 이동하는 박스로 제공하며, 궁합 비교표는 가로로 이동해도 연도 열을 유지한다. KR/EN 무료 결과와 가이드, 묶음에 포함된 풀이와 궁합의 밝은·어두운 테마에서 본문 크기·터치 영역·가로 넘침·표 키보드 스크롤을 검사한다.

변경 전 토정비결·평생 사주·신년운세 단품 판매와 묶음 판매는 서로 다른 상품이다. 기존 단품 주문을 다시 열 때는 기존 상품 ID를 유지한다. 매출과 구매 주요 이벤트는 기존 표준 `purchase`를 사용한다.
