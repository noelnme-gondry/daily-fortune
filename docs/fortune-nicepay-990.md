# 운세 상품과 나이스페이 결제

토정비결·평생 사주·궁합을 각각 990원(KRW) 단건 구매로 제공한다. 구독·빌링·자동 갱신을 구현하지 않는다. 미리보기 → 주문 확인 → 나이스페이에서 선택한 수단으로 결제 → 상세 풀이·운세 다운로드로 이어진다.

## 진입점

- 홈의 상품 3개, `/shop/`, `/shop/tojeong/`, `/shop/lifetime/`, `/shop/compatibility/`
- 주문 내역 `/shop/orders/`, 구매 결과 `/shop/result/?orderId=...`
- 상품과 운세 파일은 한국어다. 영어판에는 한국어 상품 화면으로 이동하는 안내를 제공한다.
- `FORTUNE_PAID_READINGS=1`이면 기존 `/tojeong/`, `/lifetime/`, `/compatibility/`와 내년 토정비결 진입점도 구매 화면을 사용한다. 기본값도 구매 흐름이다. `0`은 장애 대응용 이전 무료 계산기 복구 설정이며 정상 운영에서는 사용하지 않는다. 과거 연도는 개인 입력창 없이 계산 기준 자료만 보존한다. 전체 메뉴·홈·푸터는 무료 운세와 프리미엄 상품을 구분한다.

## 필요한 운영 설정

| 변수 | 값·용도 |
| --- | --- |
| `SITE_URL` | 결제창에서 돌아올 정식 HTTPS origin. 샌드박스 로컬 검증만 localhost HTTP 허용 |
| `NICEPAY_CLIENT_ID` | REST JS SDK의 **Server 승인 모델** 클라이언트 키 |
| `NICEPAY_SECRET_KEY` | 같은 상점의 **Basic 인증** 시크릿 키. 서버 전용 |
| `NICEPAY_MODE` | `sandbox` 또는 `live`. 기본 sandbox |
| `NICEPAY_APPROVAL_MODEL` | `server`. Client 승인 모델은 지원하지 않음 |
| `NICEPAY_METHODS` | `card,naverpayCard,kakaopay,samsungpayCard,bank`. 목록에 설정한 수단만 구매·재시도 화면에 표시 |
| `PAYMENTS_PROVIDER` | `nicepay` |
| `PAYMENTS_LIVE_ENABLED` | 운영 실결제에서만 `true` 또는 `1`로 명시. 기본값은 비활성 |
| `DATABASE_URL` | Fortune 앱 서비스에서 `${{Postgres.DATABASE_URL}}` 참조로 연결 |
| `FORTUNE_ORDERS_DIR` | 기존 파일 저장 호환용. `DATABASE_URL`이 있으면 사용하지 않음 |
| `FORTUNE_PAID_READINGS` | 기본 `1`. `0`은 이전 무료 계산기로 되돌리는 장애 대응 설정 |

필수 설정이 없으면 서버는 주문·결제를 503으로 차단하고 화면은 미리보기만 제공한다. 가짜 결제 성공이나 브라우저 저장 값으로 권한을 열지 않는다. v3 MID/MerchantKey 기반 API나 Client 승인 모델과는 키·인터페이스가 다르다. 샌드박스와 운영 상점의 키를 혼용하지 않는다. 시크릿 키를 프런트엔드 환경 변수나 소스에 넣지 않는다.

개발 서버는 `node --env-file=.env node_modules/vite/bin/vite.js --host 127.0.0.1`로 환경 파일을 명시할 수 있다. 운영 변수는 Railway에 설정한다. `DATABASE_URL`이 있으면 Postgres를 사용하며, 잘못된 URL이나 DB 장애가 있어도 파일 저장으로 우회하지 않는다. 주문 생성·승인·조회에는 DB 세션 잠금을 사용하고, 승인 직전 거래번호를 즉시 커밋해 프로세스 재시작에도 보존한다. 운세 파일은 구매 시점 원문을 DB에 저장한다.

첫 주문 저장소 확인 때 `fortune_commerce.orders` 전용 스키마·테이블과 인덱스를 멱등적으로 만든다. 같은 DB 안의 다른 서비스가 쓰는 기존 테이블을 변경하지 않는다. DB 연결 계정에는 해당 스키마를 만들 수 있는 권한이 필요하다. 출생 정보가 포함되므로 DB 접속·백업 권한을 제한한다. DB를 사용하는 Fortune 앱에는 별도 파일 볼륨이 필요하지 않다.

이전 파일 저장 방식은 `DATABASE_URL`을 설정하지 않고 `FORTUNE_ORDERS_DIR`을 지정했을 때만 유지된다. 기존 파일을 삭제하거나 자동 이관하지 않는다. 파일 주문이 실제로 있는 배포를 전환한다면 먼저 원본 백업·DB 이관 검증이 필요하다. DB에서 발생한 새 주문은 URL을 제거한다고 파일 저장소로 복사되지 않으므로, 되돌릴 때도 DB와 주문 데이터를 보존한다.

## 승인과 다운로드

### Railway 적용 순서

1. Fortune와 같은 Railway 프로젝트에 Postgres 서비스를 준비한다. Fortune 앱 서비스 Variables에 `DATABASE_URL=${{Postgres.DATABASE_URL}}`을 연결한다. DB 서비스 이름이 다르면 실제 이름으로 참조한다. Fortune 앱에서 실제 DB 연결을 확인한다.
2. `SITE_URL=https://makeyourownday-fortune.com`, 같은 샌드박스 상점의 `NICEPAY_CLIENT_ID`와 `NICEPAY_SECRET_KEY`, `NICEPAY_MODE=sandbox`, `NICEPAY_APPROVAL_MODEL=server`, `NICEPAY_METHODS=card,naverpayCard,kakaopay,samsungpayCard,bank`, `PAYMENTS_PROVIDER=nicepay`, `PAYMENTS_LIVE_ENABLED=false`, `FORTUNE_PAID_READINGS=1`을 설정하고 배포한다. 기존 `NICEPAY_CLIENT_KEY`는 `NICEPAY_CLIENT_ID`로 맞춘다.
3. `/healthz` 응답과 `/api/commerce/config`의 `enabled: true`, `mode: sandbox`를 확인한다. `/shop/`에서 PC·모바일 테스트 결제, 취소, 주문 재조회와 다운로드를 검증한다.
4. 실제 판매를 열 때 운영 상점 키로 교체하고 `NICEPAY_MODE=live`, `PAYMENTS_LIVE_ENABLED=true`, `FORTUNE_PAID_READINGS=1`을 설정한 뒤 다시 배포한다. 이미 `FORTUNE_PAID_READINGS=0`을 설정한 서비스는 `1`로 변경하거나 변수를 제거해야 한다.
5. 저장소의 Railway 빌드는 `npm run build:release`, 실행은 `npm start`다. GitHub 자동 배포가 연결되어 있으면 main 변경으로 배포가 시작되지만 환경변수와 볼륨은 코드 머지만으로 설정되지 않는다. 현재 계정에서 자동 배포·변수·볼륨이 설정되어 있는지는 별도 확인이 필요하다.

### 주문 처리

1. 서버가 상품·동의·출생 입력을 검증하고 선택한 상품과 수량으로 계산한 금액을 주문에 기록한다. 토정비결이 포함된 운세책은 미리보기·주문·선택권 등록 모두 1930년생부터 이용할 수 있다. 단건은 같은 브라우저에서 같은 상품·대상의 기존 구매를 먼저 찾는다. 구판 궁합에서 시간 모름으로 저장된 사람은 시각 입력 방식이 달라도 다시 찾는다.
2. 브라우저에서 결제수단을 선택하면 서버가 허용 목록을 검증한 뒤 `https://pay.nicepay.co.kr/v1/js/`의 `AUTHNICE.requestPay`를 호출한다. 서버가 돌려준 단일 method·주문번호·금액·상품명·returnUrl만 사용한다. 쉼표 목록을 SDK method에 직접 넣지 않는다. `naverpayCard`와 `samsungpayCard`는 카드 전액 결제이며 대소문자를 보존한다. `bank`는 계좌이체다. [나이스페이 서버 승인 결제창 문서](https://github.com/nicepayments/nicepay-manual/blob/main/api/payment-window-server.md)를 참고해 상점에서 계약한 수단만 설정한다. 미지원 값이나 빈 항목이 섞이면 전체 결제가 비활성화된다.
3. 나이스페이의 외부 POST 콜백은 별도 state와 SHA-256 인증 서명, 금액·상점·주문을 검증한다. 최초 승인 직전에는 결제창을 열 때와 같이 한국 기준일·판매 기간·구매 권리를 재검사한다. 같은 구매자의 다른 주문에 겹치는 권리가 이미 결제됐거나 승인 확인 중이면 새로 청구하지 않는다. 검사가 끝나면 거래번호를 저장하고 승인 API를 호출한다. 승인 전 거래 조회 성공을 선행 조건으로 삼지 않는다. 거래 조회는 승인 응답 유실·기존 거래 재전송·주문 상태 확인에 사용한다.
4. 승인 응답의 서명·거래번호·주문번호·KRW·주문 금액·paid·잔액을 확인하고 구매 완료를 기록한다. 동시·중복 콜백은 한 번만 승인한다.
5. 승인 응답이 유실되면 먼저 같은 거래를 재조회한다. 승인이 확인되면 복구하고, 여전히 불확실하면 망취소를 시도한다. 망취소도 실패하면 REVIEW 상태를 보존한다. 이미 저장한 거래번호는 재시작 후 PG 조회로만 복구하며 콜백을 재전송해 재청구하지 않는다. REVIEW 또는 기존 거래번호가 있는 미승인 주문이 남으면 운영자가 상점 거래 내역과 주문번호를 대조한다.
6. 주문 조회와 파일 제공 시 소유권 및 PG의 현재 결제 상태를 확인한다. 전액 취소되거나 나이스페이 상태 조회에 실패하면 파일을 열지 않는다. 선택권 부분 취소는 검증한 잔액이 원주문 단가로 이미 발급한 책을 모두 충당하고 정수 수량으로 환산될 때만 남은 권한을 유지한다. 그 외에는 운영 검토로 보류한다. [일별 주문 대사와 상점 교체·부분 취소 확인 절차](payment-reconciliation.md)를 참고한다.

주문 생성·결제 준비·승인·상태 변경은 구매자별로 직렬화한다. PostgreSQL은 세션 잠금, 기존 파일 저장소는 같은 디렉터리의 `proper-lockfile` 잠금을 사용한다. 파일 잠금은 5초마다 갱신하며 프로세스 중단 후 최대 60초 동안 남을 수 있다.

양력과 한국 음력은 윤달까지 왕복 환산한 같은 생일을 추가 대조한다. 이름·성별·실제 시각이나 시진은 유지한다. 같은 출생 정보에 표시 이름만 바뀌면 기존 구매 여부를 확인하고 다른 사람으로 명시한 경우에는 별도 주문을 허용한다. 궁합은 두 사람의 달력과 구판의 시간 모름 입력 방식을 함께 확인한다. 판본이 겹치는 구판끼리 지문만으로 대조할 수 없을 때는 상품 페이지에서 재입력을 요청한다. 원래 승인 거래는 변경하지 않는다.

선택권은 정상 승인 뒤 추가 구매할 수 있다. 같은 구매자·상점·수량·연간 연도·토정 연도에 거래번호가 있는 `PENDING` 또는 `REVIEW`가 있으면 주문 생성과 신규 승인 전에 이전 거래를 먼저 조회한다. 취소가 확인되면 진행하고, 승인됐거나 확인이 끝나지 않으면 `409`와 `creditOrder`로 기존 주문을 안내한다. 다른 탭에서 같은 주문을 이미 처리한 경우에도 기존 주문을 안내하며, 그 주문의 취소가 확인돼 `creditCancelled: true`를 받은 경우에만 재시도할 주문 번호를 비운다. 한국 날짜가 바뀌면 새 승인 시 연간 연도와 토정비결 연도를 모두 확인한다. 이미 구매한 선택권의 판본과 거래 조회는 유지한다.

결제수단 점검으로 새 결제가 중단돼도 주문 읽기와 상점 거래 조회가 가능하면 기존 선택권을 사용할 수 있다. 사람을 등록할 때마다 거래번호·금액·잔액·서명과 현재 승인 상태를 확인한다. 조회에 실패하거나 취소된 거래에서는 차감하지 않는다.

선택권으로 사람을 새로 등록할 때 구매자·출생 정보·표시 이름을 함께 대조하는 기존 인물 지문 하나만 명단의 비공개 색인에 추가한다. PostgreSQL에서는 `order_members.named_key`에 기록하고 파일 저장소에서는 명단 색인에만 둔다. 기존 명단의 지문은 비워 두며 이름이나 원문으로 추정하지 않는다. 같은 상점과 구매자의 결제 완료 주문에서 지문이 일치한 사람의 운세책만 풀어 이후 조언의 반복을 줄인다. 지문은 공개 응답에 포함하지 않으며 구매 권리와 선택권 차감 기준은 그대로 유지한다.

같은 상점과 구매자가 같은 두 연도의 선택권에 이미 등록한 사람을 다시 보내면 명단 전체의 차감을 보류한다. `409` 응답의 `repeatMembers.positions`는 이번 제출 안에서 일치한 사람의 순서이며 첫 사람은 1이다. 화면에서 추가 사용을 확인하면 같은 주문·시작 순번·명단으로만 유효한 확인값을 `repeatConfirmation`으로 다시 보낸다. 입력 원본이나 확인값을 추가 저장하지 않는다.

같은 명단 안에서도 양력과 음력을 같은 날짜로 환산해 이름·성별·출생 시각이 같은 행을 묶는다. 사용자가 파일에서 중복 행을 확인한 경우 해당 그룹의 제출 순번만 `confirmedDuplicates`에 담아 전송한다. 서버가 다시 계산한 그룹과 다르거나 확인이 없으면 `409`와 `repeatMembers.withinBatch: true`를 반환해 추가 사용을 확인받는다. 이전에 등록한 사람과의 중복은 별개로 확인한다. 페이지를 떠나거나 뒤로 가기로 복귀하면 동의와 확인을 초기화한다.

결제 전 운세책·강화판에 반영한 구매 이력은 같은 사람의 주문 번호와 선택권 등록 순번을 해시로 대조한다. 결제 대기 중 이력이 달라지면 결제 준비 요청은 `409`와 `refreshReading: true`를 반환하고 외부 콜백은 `/shop/orders/?payment=refresh`로 보낸다. 상품 페이지에서 같은 정보를 다시 입력하면 거래번호가 없는 대기 주문의 원고와 이력 해시만 갱신한다. 이미 승인 요청을 보낸 거래는 원고를 바꾸지 않는다.

콜백은 외부 POST에 SameSite=Lax 쿠키가 없음을 고려해 구매자 쿠키를 생성·교체하지 않는다. 승인 후 GET으로 돌아오면 기존 HttpOnly 구매자 쿠키로 소유권을 확인한다. 쿠키는 최대 1년이며, 삭제하거나 기기를 바꾸면 로그인 없는 보관함을 복원할 수 없다. 주문번호만으로는 타인의 운세를 받지 못한다. 운영 중 구매 복원·환불·개인정보 삭제 요청은 운영자가 처리한다.

운세 파일은 CSS를 포함한 HTML이며 인터넷 없이 읽고 브라우저 인쇄로 PDF 저장할 수 있다. 토정비결 열두 달을 모두 담는다. 구매 시점의 기준일과 계산 결과를 고정해 다시 다운로드해도 풀이가 바뀌지 않는다. 기존 계산 엔진·골든값은 수정하지 않았다.

### 2026-11-16 승인 누락 수정

운영 관리자에서 사용자 결제 시도의 카드 인증 성공과 승인 API 호출 기록 부재를 확인했다. 이어 같은 운영 상점 키로 해당 거래를 읽기 전용 조회했을 때 HTTP 404 / U107(거래내역이 존재하지 않음)이 반환되었다. 기존 코드는 최초 승인 전에 거래 조회 및 승인 응답용 서명 검증을 요구했다. 공식 Server 승인 순서와 달랐고, 승인 전 조회가 실패하면 거래번호만 남긴 채 구매 보관함으로 이동했다. 과거 콜백 당시의 서버 응답 로그는 남아 있지 않았다.

회귀 테스트에서는 승인 전 조회가 운영에서 확인한 HTTP 404 / `U107`을 반환하도록 모의 구성했다. 수정 전에는 `/shop/orders/?payment=check`로 이동했고, 수정 후에는 최초 POST 승인 → 완료 화면 → 소유자 다운로드를 통과한다. 파일 저장과 PostgreSQL 경로 모두 승인 전 조회에 의존하지 않도록 검증한다.

실패 콜백은 `fortune_payment_failed` 로그에 검증된 주문번호·HTTP 상태·PG 작업명·4자리 결과 코드만 남긴다. 인증 토큰, state, 서명, 상점 키, PG 원문, 출생 정보를 기록하지 않는다. 기존 미완료 주문은 자동 승인하거나 삭제하지 않는다. 실제 카드 승인·문자·완료 화면은 수정 배포 후 사용자 결제로 별도 확인해야 한다.

## 검증과 출시 전 남은 작업

- 2026-11-16 결제수단 추가 버전: 단위·사이트 214건, lint, 482페이지 릴리스 빌드 통과. 구매·재시도 화면에서 card / naverpayCard / kakaopay를 고를 수 있고 서버가 허용 목록을 검증한다. 계산 엔진과 골든값은 변경하지 않았다.
- `tests/postgres-orders.test.js`: 내장 PostgreSQL 엔진(PGlite)에서 스키마 초기화·기존 테이블 보존·JSONB 파일 보존·소유권·불변 필드·거래번호 고유 제약·커밋·잠금 해제·취소 차단·DB 실패를 검증한다. PGlite는 단일 세션이므로 외부 Postgres의 다중 세션 잠금 경합과 Railway 접속 자체는 별도 검증이 필요하다.
- `tests/fortune-commerce.test.js`: 가격, 입력, 동의, 중복 주문·승인, 서명·금액 위변조, 소유권, 미승인 차단, 재시작, 망취소, 취소 차단, 외부 콜백 쿠키, 실제 Express 다운로드 응답.
- `tests/browser/purchase.spec.js`: 홈 진입, 세 상품 미리보기, 입력 수정, 동의·날짜 오류, 모의 승인 후 HTML 다운로드, 미승인 차단, 320px 화면, 세 결제수단의 SDK 전달과 재시도 수단 변경. 12건 수집 확인, 결제수단 추가 후 실제 브라우저 실행은 미확인.
- PR #49의 기존 버전은 GitHub CI에서 단위·사이트 208건, 전체 브라우저 232건, 키보드 반복 9건, lint와 릴리스 빌드가 통과했다. 이 통과 결과는 결제수단 추가 전 버전의 결과이며 새 버전의 브라우저 통과를 의미하지 않는다.
- 이 실행 환경에서는 `npm run test:all`의 단위·사이트 검증은 가능하지만 로컬 포트 listen과 Chromium 기동이 EPERM으로 제한되어 브라우저 검증은 실행되지 않았다.
- 나이스페이 실제 테스트 상점 키로 PC·모바일 인증/승인/취소·콜백 재시도·다운로드를 검증해야 한다. 실제 PG 요청은 수행하지 않았다.
- 운영자 사업자 정보·상품 제공 및 환불 안내·개인정보 보관 기간을 확정하고, Fortune의 DB 참조 연결을 검증한 뒤 운영 전환해야 한다. 실제 PG 결제 및 운영 결제 전환은 별도 검증 후 진행한다.

## 공식 연동 근거

- [나이스페이 공식 REST Server 승인 모델](https://github.com/nicepayments/nicepay-manual/blob/main/api/payment-window-server.md)
- [공식 API·키·Basic 인증 안내](https://github.com/nicepayments/nicepay-manual/blob/main/common/api.md)
- [공식 망취소](https://github.com/nicepayments/nicepay-manual/blob/main/api/cancel.md#망취소)
- [Railway Postgres 연결](https://docs.railway.com/databases/postgresql)
- [node-postgres 연결 풀](https://node-postgres.com/features/pooling)
- [Postgres advisory locks](https://www.postgresql.org/docs/current/functions-admin.html#FUNCTIONS-ADVISORY-LOCKS)

2026-11-16 확인. REST JS SDK 기준이며 다른 계약/API 모델의 키를 그대로 사용할 수 있다고 가정하지 않는다.
