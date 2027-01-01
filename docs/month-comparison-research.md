# 두 분야 월별 비교 화면을 위한 디자인 조사

**어떤 달을 추천하는지, 다른 달과 무엇이 다른지, 무료로 어디까지 볼 수 있는지**를 한 화면에서 판단할 수 있을까? 이 질문을 기준으로 공개 사용자 의견과 실제 운세책, 데이터 시각화 사례를 검토했다.

## 사람들이 ‘AI 슬롭’이라고 부른 장면

GitHub 공개 이슈에서 ‘AI slop’과 UI, 디자인, 신뢰를 함께 언급한 글을 검색했다. 아래는 화면의 어떤 점이 불편했는지 구체적으로 설명한 사례와 첫인상에 대한 반응이다.

| 출처 | 글쓴이가 지적한 점 | 월별 화면에서 점검할 질문 |
| --- | --- | --- |
| [Artemis 사용자 의견](https://github.com/artemisbrowser/artemis/issues/8) · [Soulcaster 동의 화면](https://github.com/altock/soulcaster/issues/166) | 설정 화면의 모서리와 동작이 일관되지 않거나 동의 화면의 그라데이션과 도형이 다른 페이지와 어울리지 않았다. | 오늘과 연간에서 같은 조작에 같은 표현을 쓰는가? |
| [Apliteni 표 검토](https://github.com/apliteni/apliteni-ui/issues/770) · [OpenGym 개편 제안](https://github.com/DuarteSantos8/openGym/issues/533) | 한쪽은 한 줄짜리 행의 과한 높이와 잘린 마지막 열을, 다른 쪽은 휑하고 정돈되지 않은 배치를 지적했다. | 두 점수는 바로 대조할 수 있고, 긴 분야명도 잘리지 않는가? |
| [Arcwright 플레이 테스트](https://github.com/nickejanssen/arcwright/issues/693) · [Harbofly 아이콘 의견](https://github.com/carloshpdoc/Harbofly/issues/4) | 맥락에 맞지 않는 농담 때문에 자동 생성물처럼 보였다는 반응과 아이콘만 보고 신뢰가 떨어졌다는 의견이 있었다. | 조언이 선택한 분야와 날짜에 맞는가? 그림과 문구가 상품을 정확히 설명하는가? |

직접 작성한 피드백과 제품 담당자가 옮긴 의견이 섞여 있다. 불만을 명시한 사례를 골랐으므로 일반 사용자가 특정 색이나 모서리를 얼마나 싫어하는지는 알 수 없다.

## AI로 인식한 경우와 불만을 표시한 경우

[The Rise of AI Slop 연구 자료](https://github.com/richardjeanso/rise-of-ai-slop/tree/f4ec296f159abb48b9682206cdf879be0e9499b6)의 `slop_reddit_labels.csv` 전체 458,889행을 교차 집계했다. 2020~2025년 레딧 커뮤니티 15곳에 올라온 이미지 게시글 한 건이 한 행이다. [변수 설명](https://github.com/richardjeanso/rise-of-ai-slop/blob/f4ec296f159abb48b9682206cdf879be0e9499b6/readme.md)에 따르면 분류기는 댓글에서 AI 생성물로 인식한 반응과 원치 않는 AI 콘텐츠라고 비판한 반응을 따로 판정했다.

`month`의 앞 네 자리로 연도를 나누고 마지막 두 해를 비교했다. 연도별로 `AI_GEN = 1`인 행을 분모로 삼고 그중 `SLOP = 1`인 행을 분자로 셌다. 원자료의 이진 분류값을 사용했으며 댓글 수로 가중하지 않았다.

| 연도 | AI 생성물로 인식한 반응이 있었던 글 | 그중 비판도 있었던 글 | 비중 |
| --- | --- | --- | --- |
| 2024 | 2,250건 | 188건 | 8.4% |
| 2025 | 2,995건 | 717건 | 23.9% |

한 게시글에 소수의 댓글만 해당해도 표시될 수 있다. 이 비중으로 실제 AI 사용 여부, 비판한 사람의 비율, 한국 운세 서비스의 디자인 선호나 구매 효과를 추정할 수 없다.

## 운세책과 맞춘 부분

- **브랜드와 정보의 우선순위** — 2027년판 운세책 [실제 표지](../public/myod/book-sheet-cover.webp)는 연도와 캐릭터를 크게 내세운다. [한 장 요약](../public/myod/book-sheet-summary-2027.webp)은 열두 달의 점수와 분야별 시기를 정렬해 보여 준다. 같은 지면 안에서 추천한 달은 표지의 연도처럼 크게, 비교할 점수는 내지처럼 한 축에 놓았다. 견본 옆에는 상품의 실제 표지를 넣었다.
- **제목을 그림처럼 쓰는 법** — The Pudding의 [Growing Up with K-Pop](https://github.com/the-pudding/kpop-generations/blob/de07390714e2077df40455cbd44d0dedd1766b62/docs/assets/img/title/social.jpg)은 제목 한 단어의 크기와 질감으로 주제를 보여 준다. 운세에서는 사람마다 달라지는 월 숫자에 이 역할을 맡겼다. 기존 [Pretendard](https://github.com/orioncactus/pretendard) 굵은 글씨와 형광펜 밑줄을 쓰고, 편지지 테두리와 버튼은 기존 화면의 규칙을 따랐다.
- **비교의 근거** — [Financial Times의 Visual Vocabulary](https://github.com/Financial-Times/chart-doctor/blob/befb9cba21849432a4029d0cfdda938819ae733f/visual-vocabulary/poster.png)를 참고해 월별 변화와 두 분야의 차이를 구분한다. [BBC 그래프 예시](https://github.com/bbc/bbplot/blob/82af5952230c695bd317d7786587cfffea7f7621/chart_examples/bbplot_example_plots.png)와 [The Pudding의 시각화](https://github.com/the-pudding/pop-love-songs/blob/d4a6f8c78ef1291edeaae04bea5d4d8085445054/docs/dev/2026-update/screens/after-09.webp)에서는 제목과 설명이 지목한 값을 그래프에 연결하는 방법을 봤다. 두 분야의 선과 범례에는 같은 원과 사각형을 쓰고 선택한 달 한 칸만 강조했다. 색이 비슷하게 보여도 실선과 점선으로 구분할 수 있다.
- **행동이 드러나는 문구** — [토스 앱인토스 문구 가이드](https://github.com/toss/apps-in-toss-harness/blob/main/packages/agent-plugin/shared/skills/ux-writing/SKILL.md)를 참고해 제목과 설명에서 같은 주장을 반복하지 않고, ‘11월 무료 견본’과 ‘PDF 주문 · 990원’으로 다음 행동과 비용을 구분했다.

## 화면에서 달라진 판단

가상 프로필로 연애운과 금전운을 고르면 12월 연애운이 92점으로 가장 높다. 이전 화면은 연애운의 변화만 그려서 11월을 추천한 이유를 그림으로 확인하기 어려웠다. 지금은 11월의 86점과 84점, 12월의 92점과 77점을 같은 축에서 볼 수 있다. 12월을 눌러 보면 추천한 11월보다 12월의 연애운은 6점 높고 금전운은 7점 낮다는 문장이 나온다. 추천 기준을 펼치면 낮은 쪽 점수를 우선하는 규칙과 동점일 때의 순서를 확인할 수 있다.

[Calista의 웹 화면 비교 방법](https://github.com/calista-ai/website-aesthetics-datasets#comparison-based-dataset)을 참고해 같은 출생 조건, 날짜, 화면 너비로 전후 화면을 나란히 놓았다. 이번에는 개발 과정에서 화면을 검토하고 브라우저에서 점수와 동작을 대조했다. 실제 독자에게는 추천 월과 이유를 설명할 수 있는지, 어느 링크까지 무료로 볼 수 있는지 물어볼 수 있다. 디자인 선호와 실제 구매 전환 효과는 아직 측정하지 않았다.
