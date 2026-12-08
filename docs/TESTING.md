# AssetTrail 테스트 가이드

이 문서는 변경 후 어떤 검증을 실행할지 고르기 위한 기준이다. 작은 변경에는 가장 좁은 검증을 실행하고, 데이터/동기화/가격/릴리스에 민감한 변경에는 전체 테스트를 실행한다.

## 명령어

| 명령 | 목적 |
|---|---|
| `npm run check:js` | Node로 의사결정·행동·원장·성과·CSV·외부 데이터·ETF·AI 내보내기·히스토리 엔진/어댑터와 `app.js` 문법 확인 |
| `npm run test:decision` | 경제적 포지션 합산, Top 1·Top 5·HHI, 검토일과 경고 경계값 검증 |
| `npm run test:action` | 원 단위 신규자금 배분 제약, 불가능 상태, 위험 태그 합산과 위험예산 검증 |
| `npm run test:action-app` | 기존 행동 지원 데이터·계산과 v9 저장 호환 회귀 검증 |
| `npm run test:ledger` | 이벤트 스키마·기초잔액·CASH 원화 정산·잔액 맞추기·부족금 자동입금·정정/취소·원장 UI와 참조 정합성 검증 |
| `npm run test:performance` | TWR·XIRR 기준값, 현금흐름 경계, 가치변화 브리지, 벤치마크, 낙폭·변동성과 기간 성과 UI 검증 |
| `npm run test:broker-csv` | 표준 CSV v1 파싱·매핑·중복·부분 오류·크기 한도·백업 후 증분 반영과 원문 비저장 검증 |
| `npm run test:external-data` | Butler TSV 파싱, 확정치/컨센서스 분리, 미래 조회 시각·확정치 거부, 출처·revision·크기 한도와 원문 비저장 검증 |
| `npm run test:etf` | ETF 카탈로그 미래 조회 시각·출처·재배포·구조 검증, `instrumentKind` 중첩·ID 충돌, 직접/간접 중복노출, 순환·미매핑 항등식 검증 |
| `npm run test:ai` | 상대지표 근거 envelope, 결정론 보고서, 수동 handoff와 AI 응답 거부 계약 검증 |
| `npm run test:ai-review` | `ASSETTRAIL_AI_REVIEW_V3`가 최신 저장 조회 기록의 계좌별 종목 수량·종가·환율·원화 평가액·저장 당시 계좌명과 CASH·MANUAL만 사용하고, ISA를 별도 분류하며 v1 평가내역을 현재 자산과 결합하지 않는지, allowlist·고정 프롬프트·`generatedAt` 제외 안정 digest·민감정보 경고와 설정 Markdown 내보내기 검증 |
| `npm run test:history` | 월별 chunk·digest·평면 배열 round-trip, nested snapshot valuation 보존, 변조·256KiB 초과 거부와 IndexedDB 어댑터 계약 검증 |
| `npm run test:history-race` | 조회 기록 저장·되돌리기·계정 전환과 동기화 중 경합, 과거 종가 복원·누락 재시도·계정 전환, 월별 조회 기록 그룹·페이지·기간 필터·삭제/되돌리기 검증 |
| `npm run test:product` | 홈/자산/기록/목표+설정 IA, 월간 점검 같은 달 갱신, Top 1·Top 5와 레거시 화면 비노출·데이터 보존 검증 |
| `npm run test:design` | 격리된 Chromium에서 전체 화면의 1440/1280/390/430px 레이아웃, 내비게이션, 데이터 유무 및 접근성 검증 (`CHROMIUM_PATH` 지정 가능) |
| `npm run test:stage5` | 일몰한 외부 데이터·ETF·기존 AI 엔진의 저장 호환, 로컬 격리 및 US 티커 운영 CLI 회귀 검증 |
| `npm run test:investment` | 기존 의사결정·관심종목 데이터가 v9 마이그레이션과 백업에서 보존되고 레거시 편집 화면은 노출되지 않는지 검증 |
| `npm run test:prices` | 포트폴리오 가격 계산, 가격 방법론과 KOSPI·S&P 500 metadata 처리 검증 |
| `npm run test:workflow` | 가격 예약 시각, 데이터 전용 실행의 CI 생략, 생성 재시도와 코드 변경 CI 게이트 검증 |
| `npm run test:price-fallback` | 가격 데이터가 없거나 오래된 경우의 fallback 상태 검증 |
| `npm run test:symbols` | 분리된 종목 디렉터리의 지연 로딩과 실패 격리 검증 |
| `npm run test:cloud` | 주 문서, 세대별 원장 이벤트와 history chunk의 일관된 클라우드 동기화 검증 |
| `npm run test:cloud-history-gc` | history 세대 재조회 검증, 활성 포인터 원자 전환, 백업 보호와 비활성 직전 세대 정리 검증 |
| `npm run test:cloud-conflict` | 원장·history fingerprint와 revision 충돌, 강제 업로드 백업과 미지원 스키마 차단 검증 |
| `npm run test:cloud-auth-race` | 충돌 선택 중 사용자 전환 시 이전 사용자의 지연된 pull·저장이 새 사용자 상태에 섞이지 않는지 검증 |
| `npm run test:cloud-prices` | 클라우드 자산에 정적 가격표를 적용하는 동작 검증 |
| `npm run test:data` | v9 저장 스키마·v8 이전·snapshot valuation v2 계좌명 왕복과 v1 보존, 성과 평가점, 기초잔액 이전·백업·대량 세대 교체, 가져오기·용량·revision 방어 검증 |
| `npm run test:price-requests` | Python 가격 생성, KRX 동적 종료 상태·XNYS 휴장/조기폐장·Yahoo FX 거래기간/rollover·독립 완료 세션·시장별 인증 만료와 벤치마크 방법론 계약 검증 |
| `npm run test:firestore` | Firebase Emulator로 Firestore Rules 검증 |
| `npm test` | 전체 검증을 순서대로 실행 |

## P0 보안 회귀 테스트

- `npm run test:account-erasure`: 명시적인 동의·본인 재인증·계정 확인, 모의 서버 성공/실패, 사용자별 로컬 정리, 유휴 화면 잠금, AI 질문 복사 확인.
- `npm run test:backend-security`: 모의 데이터베이스/인증 환경의 삭제 처리·실패 상태/재시도, 과거 가격 요청 한도 및 입력 제한.
- `npm run test:frontend-security`: CSP 메타, 정적 자산, 자체 호스팅 폰트와 개인정보 안내.
- `CHROMIUM_PATH="$(command -v chromium)" node tests/frontend-security-browser.test.mjs`: 외부 요청을 차단한 격리 Chromium 환경의 실제 CSP/폰트/개인정보 안내 검사. CI에서는 `google-chrome` 사용.
- `npm run test:firestore`: `demo-assettrail-security` 프로젝트 ID 및 로컬 Firestore Emulator만 사용한다. 운영 데이터·사용자 인증으로 시험하지 않는다.
- `npm audit --package-lock-only --audit-level=high` 및 `npm audit --prefix functions --package-lock-only --audit-level=high`: 각 잠금 파일 감사. CI는 Python 해시 잠금(`requirements.txt`, `requirements-audit.txt`)의 무결성 및 감사도 별도로 검사한다.

운영 구성과 외부 공개 판단은 [공개 전 보안 확인표](SECURITY_RELEASE_CHECKLIST.md)를 따른다. 성공한 에뮬레이터 결과를 운영 설정이 확인되었다는 근거로 삼지 않는다.

## 독립 외부 서비스 공개 검증

- `npm run test:vendor-sdk` 및 `npm run test:vendor-sdk-browser`: 잠금 버전의 자체 호스팅 Firebase SDK 무결성, 정상 SDK 초기화와 App Check 모의 실패 차단.
- `npm run test:hosting-static`, `npm run test:hosting-emulator`: 독립 검증용 파일 허용 목록 및 실제 로컬 HTTP 응답 보안 헤더.
- `npm run test:public-release`: 운영 증거 없는 공개 파일 생성 차단, 합성 증거·공개 시장 형태 자료를 이용한 로컬 산출물 검증.
- `npm run test:firestore`는 개인 기본 규칙과 외부 프로젝트용 초대/OPEN 생성 규칙을 모두 demo 에뮬레이터에서 확인.
- `npm ci --prefix functions` 후 `CHROMIUM_PATH="$(command -v chromium)" npm run test:external-emulator`: 실제 Web SDK/로컬 Auth·Firestore·Functions를 연결한 합성 사용자 정상 로그인·기록 저장·새 브라우저 복구·계정 삭제 및 다른 사용자 기록 보존. 실제 Google OAuth/운영 프로젝트나 실제 reCAPTCHA 토큰을 사용하는 검사가 아니다.
- 2026-12-08의 별도 실제 공개 시장 데이터 생성 테스트는 잠금 Python 버전에서 성공했다. 운영 사용자 데이터, Firebase API 또는 개인 기록은 호출하지 않았다.

## 기본 검증

문서만 변경한 경우:

```sh
npm run check:js
```

UI만 변경한 경우:

```sh
npm run check:js
npm run test:product
npm run test:prices
```

화면 배치·디자인 토큰·공통 UI를 변경했으면 Chromium이 설치된 환경에서 추가로 `npm run test:design`을 실행한다.

가격, 포트폴리오 계산, 동기화, Firestore Rules, 배포에 민감한 변경을 한 경우:

```sh
npm test
```

## Firestore Rules 테스트

Firestore 테스트 명령은 아래와 같다.

```sh
npm run test:firestore
```

`package.json`에는 아래 방식으로 등록되어 있다.

```sh
firebase emulators:exec --only firestore "node tests/firestore-rules.test.mjs"
```

확인할 점:

- 로컬에 Java와 Firebase CLI가 필요하다.
- 테스트 중 `PERMISSION_DENIED` 로그가 나올 수 있다. 접근 거부를 검증하는 과정이면 정상이다.
- history chunk는 본인 경로의 읽기·스키마를 만족한 생성/갱신만 허용한다. 삭제는 주
  문서가 가리키는 활성 세대와 타 사용자 경로에서 거부하고, 비활성 세대에서만 허용한다.
  잘못된 경로 ID·필드·종류·월·digest와 성과 31개/조회 50개 초과도 거부해야 한다.
- 최종 성공 여부는 명령의 종료 코드로 판단한다.

## 변경 유형별 테스트 선택

| 변경 | 필수 검증 |
|---|---|
| Markdown 문서만 변경 | `npm run check:js` |
| `app.js` 렌더링 또는 UI 상태 | `npm run check:js`, 관련 JS 테스트 |
| 홈/자산/기록/목표·설정 IA 또는 월간 점검 | `npm run test:product`, `npm run test:prices`, 관련 원장·성과 테스트 |
| 의사결정 프로필, 관심종목, 집중도 | `npm run test:decision`, `npm run test:investment`, `npm run test:data`, `npm run test:cloud` |
| 행동 지원 배분·위험 노출 엔진 | `npm run test:action`, `npm run test:action-app` |
| 정책·신규자금·위험 태그 저장 | `npm run test:action-app`, `npm run test:investment`, `npm run test:data`, `npm run test:cloud` |
| 거래 이벤트·CASH 정산·원장 UI | `npm run test:ledger`, `npm run test:data`, `npm run test:cloud` |
| 기초잔액 이전·원장 세대 교체 | `npm run test:ledger`, `npm run test:data`, `npm run test:cloud`, `npm run test:cloud-conflict`, `npm run test:firestore` |
| TWR·XIRR·성과 원인·낙폭·변동성 | `npm run test:performance`, `npm run test:data`, `npm run test:cloud` |
| CSV 어댑터·미리보기·증분 반영 | `npm run test:broker-csv`, `npm run test:ledger`, `npm run test:data` |
| Butler 수동 가져오기·기업 사실 저장 | `npm run test:external-data`, `npm run test:stage5`, `npm run test:data` |
| ETF 카탈로그·실질노출 | `npm run test:etf`, `npm run test:stage5`, `npm run test:prices` |
| AI 월간 점검 Markdown·개인정보 최소화 | `npm run test:ai-review`, `npm run test:product` |
| 기존 AI 근거·결정론 보고서 호환 | `npm run test:ai`, `npm run test:stage5` |
| US 가격 대상 운영 CLI | `npm run test:stage5`, `npm run test:price-requests` |
| v9 저장 스키마·snapshot valuation·IndexedDB·history chunk | `npm run test:history`, `npm run test:history-race`, `npm run test:data`, `npm run test:cloud`, `npm run test:cloud-history-gc`, `npm run test:cloud-conflict`, `npm run test:firestore` |
| 포트폴리오 계산 또는 가격 표시 | `npm run check:js`, `npm run test:prices`, `npm run test:price-fallback` |
| `scripts/generate_prices.py`, 벤치마크 metadata, `tickers.json`, `requirements.txt` | `npm run test:price-requests`, `npm run test:prices`, `npm run test:performance` |
| Firebase Auth 또는 Firestore 동기화 | `npm run test:cloud`, `npm run test:cloud-prices`, `npm run test:firestore` |
| `firestore.rules` | `npm run test:firestore`, 가능하면 `npm test` |
| GitHub Actions 배포 동작 | `.github/workflows/deploy-pages.yml` 검토 후 변경 입력과 관련된 로컬 테스트. 코드 push/PR은 전체 CI를 거치며, 예약·가격 생성 수동 실행은 전체 앱 테스트 대신 가격 생성 품질 검사를 수행한다. |

## 수동 UI 확인

자동 테스트만으로 레이아웃 품질이 보장되지는 않는다. 화면 변경은 `docs/DESIGN_REVIEW_GUIDE.md`의 뷰포트와 화면별 체크리스트로 실제 렌더링을 확인한다.

현재 핵심 화면 변경은 아래 상태를 확인한다.

- 1440px·1280px·430px·390px에서 `홈 / 자산 / 기록 / 목표`와 설정에 가로
  오버플로가 없고, 주요 입력·버튼의 모바일 조작 높이가 44px 이상인가
- 홈에서 현재 총자산, 직전·첫 기록 대비 변화, 자산군 비중, Top 1·Top 5와 은퇴
  거리가 읽히며 평가금액·가격이 빠진 상태를 확정값처럼 표시하지 않는가
- 월간 점검 진행률, 결론과 다음 점검일을 키보드로 조작할 수 있고 같은 달 재저장은
  `MONTHLY_REVIEW`를 추가하지 않고 기존 ID를 유지해 갱신하는가
- 거래·현금흐름은 자금 유입/유출과 투자 성과를 분리해 읽을 수 있고, 조회 기록과
  검증 성과 평가점을 같은 값으로 오인하게 하지 않는가
- 포트폴리오·의사결정·분석 `LEGACY` 섹션은 내비게이션과 화면에 노출되지 않지만 기존
  `decisionProfiles`, `watchlist`, 정책 입력과 Butler·ETF 백업 데이터는 보존되는가
- 설정의 AI 내보내기가 `.md` 파일만 만들고 앱에서 네트워크 요청·결과 가져오기·저장
  또는 자동 주문을 시작하지 않는가

레거시 의사결정 UI를 다시 노출하는 작업인 경우에만 아래 상태를 추가로 확인한다.

- 1440px, 1280px, 실제 CDP 모바일 390px·430px에서 가로 오버플로가 없는가
- 같은 티커의 여러 계좌 행이 경제적 포지션 목록에 한 번만 표시되는가
- 긴 가설·KPI·무효화 조건이 상세 드로어와 관심종목 카드 밖으로 넘치지 않는가
- 대시보드의 검토기한 초과 버튼이 정확한 자산의 의사결정 폼을 열고 닫을 때 포커스를 복귀하는가
- 관심종목 추가·수정·삭제가 총자산과 집중도 숫자를 바꾸지 않는가
- 이미 보유한 종목을 새 관심종목으로 등록할 때 보유 프로필을 덮지 않고 안내하는가
- 전량매도 후 남은 판단 프로필을 관심종목으로 복원할 때 기존 내용을 먼저 불러오는가
- 복원 중 기존 판단을 불러오지 않기로 하면 작성 중인 관심종목 초안이 유지되는가
- 자산 티커를 기존 판단이 있는 종목으로 바꿀 때 마지막 이전 종목 행이면 판단 원본을
  보존하고, 다른 계좌가 이전 종목을 계속 보유하면 두 판단을 섞지 않는가
- v2의 동일 종목 계좌별 판단이 다르면 원본 비교 화면이 보이고, 현재값 저장 후에만 해소되는가

레거시 행동 지원 UI를 다시 노출하는 작업인 경우에만 아래 상태도 확인한다.

- 자산군별 최소≤목표≤최대이며 목표 합계 100%, 최소 합계≤100%, 최대 합계≥100%인지 검증하는가
- 일회성·월 정기 모드와 신규자금 금액이 저장되고 배분액 합계가 정확히 일치하는가
- 신규자금이 1원 단위 안전 정수인지 검증하고 소수 금액을 조용히 반올림하지 않는가
- 현재·배분 후 비중과 근거가 보이며, 제약 충돌 때 부분안을 숨기고 이유를 표시하는가
- 결과가 실제 주문이나 특정 종목 매수 지시가 아니라는 문구가 보이는가
- 동일 티커 여러 계좌가 태그 노출에서 경제적 포지션 한 개로 집계되는가
- 태그 금액이 비가산이라는 안내와 위험예산 초과·미달·오래된 검토 경고가 보이는가
- 빈 포트폴리오, 가격 누락, 태그 없음과 잘못된 밴드 경계가 안전하게 표시되며,
  가격 누락 시 불완전 총액으로 배분안을 만들지 않는가
- 1440px, 1280px, 실제 CDP 모바일 390px·430px에서 가로 오버플로가 없고 모바일
  입력·버튼·summary가 44px 이상인가

거래·현금흐름 원장 변경은 아래 상태도 확인한다.

- 기존 v1~v4 데이터가 백업 검증 후 자산별 기초잔액으로 한 번만 이전되는가
- 기존 US 기초잔액의 과거 환율과 원화 원가를 임의로 추정하지 않는가
- CASH 미등록·잔액 부족 매수가 저장되며, 미확인 잔액과 실제 입금을 구분하는가
- CASH 미등록 매도가 같은 계좌에 자동 집계되고 반복 거래가 같은 항목을 재사용하는가
- US 거래의 native 가격·환율과 원화 CASH 정산액·수수료·세금이 이중 환산되지 않는가
- 매수·매도 저장 후 포지션 수량, 평균단가와 CASH 원화 잔액이 이벤트 투영과 일치하는가
- 입금·출금·배당·이자·수수료·세금과 MANUAL 평가조정이 올바른 분류로 반영되는가
- CASH 빠른 동작과 수정 잠금 안내가 올바른 계좌를 열고, 잔액 맞추기가 원인에 맞는
  현금흐름 또는 기초잔액 정정 이벤트를 만드는가
- 원인 미확인 잔액조정은 사유를 요구하고 잔액은 반영하되 활성 상태에서 정확한 성과
  평가점을 차단하며, 취소하면 원래 잔액으로 복원되는가
- 예수금 부족 매수는 명시적으로 선택한 경우에만 부족액 `DEPOSIT`과 `BUY`를 같은
  결제일·단일 저장 작업으로 만들고 함께 되돌리는가
- 정정·취소가 원본 이벤트를 덮어쓰거나 삭제하지 않고 감사일과 사유를 남기는가
- 기초잔액만 있는 종목 티커 정정과 오등록 자산 취소 삭제가 감사 연결을 남기고,
  삭제 직후 투영 및 내보내기→재가져오기에서도 정합성을 유지하는가
- 취소된 BUY·SELL·현금흐름도 과거 의존 이력으로 남아 자산 식별자 변경·삭제를 막고,
  연결 실현손익·매매일지 상태와 `CANCEL`이 한 작업으로 저장되거나 함께 롤백되는가
- UI와 가져오기에서 중복 자산 identity·중복 컬렉션 ID를 원장 반영 전에 거부하는가
- 동일 `eventId`나 같은 계좌의 원본 식별자 중복, 끊어진 자산·CASH·일지 참조를 거부하는가
- 클라우드 주 문서에 `events` 배열이 포함되지 않고 활성 ledger 하위 컬렉션만 읽는가
- 주 문서 → events → 주 문서 재확인이 3회 안에 일치하지 않으면 불완전한 원장을 적용하지 않는가
- 400건 초과 교체 실패 시 staging 세대가 활성 원장에 섞이지 않고 이전 세대를 유지하는가
- 1440px, 1280px, 실제 CDP 모바일 390px·430px에서 원장 표·카드·현금흐름 폼에
  가로 오버플로가 없고 모바일 입력과 버튼이 44px 이상인가

정확한 성과 화면 변경은 아래 상태도 확인한다.

- v5 데이터가 v6을 거쳐 v7으로 이전될 때 `performanceObservations`는 빈 목록으로 시작하고,
  기존 `snapshots`가 수익률 평가점으로 소급 변환되지 않는가
- v6 평면 배열을 백업한 뒤 검증된 IndexedDB/Firestore history 세대로 옮기고, chunk를
  다시 읽어 검증하기 전에 v7 `historyMeta` 포인터를 활성화하지 않는가
- 서로 다른 날짜의 완전한 평가점이 두 개 미만이면 TWR·XIRR을 성과처럼 표시하지 않는가
- 현재 원장 prefix와 평가점 내용 fingerprint, 가격 evidence digest 형식, 종가 방법론과
  평가일이 모두 맞는 평가점만 계산에 포함하는가
- 가격 evidence digest를 과거 시세 원본의 독립 재조회·감사 증명처럼 표현하지 않는가
- 조회 기록과 성과 평가점을 각각 10,000개까지 평면 배열↔chunk로 손실 없이 왕복하며,
  10,001번째 가져오기는 조용히 절단하지 않고 거부하는가
- 조회 기록·성과 평가점이 각각 10,000개인 portable 전체 백업이 compact JSON으로 만들어져
  정확한 UTF-8 파일 크기가 32MiB 한도 안에서 재검증되고, 한도보다 1바이트 큰 파일은 거부되는가
- 성과는 월 최대 31개, 조회 기록 chunk는 50개·256KiB 이하이며, 큰 조회 월은 ID 해시
  shard로 안정적으로 나뉘고 단일 과대 항목은 저장하지 않는가
- 분리 세대가 없는 신규·v6 데이터에서 IndexedDB를 사용할 수 없으면 평면 배열 호환
  저장으로 전환하고, 기존 활성 세대 검증 실패 때 새 기록·동기화와 불완전한 전체 JSON
  내보내기를 차단하는가
- 입출금일의 완전한 평가점이 빠지면 TWR·차트·위험 지표를 차단하면서 XIRR은 실제
  입출금 날짜를 계속 사용하는가
- 시작·종료 NAV, 입출금, 가격·환율·수동평가·배당·이자·수수료·세금 분해의 합과
  잔여오차가 기준값 안에서 맞는가
- KOSPI는 KRW 가격지수, S&P 500은 평가일 USD/KRW로 원화 환산한 비헤지 가격지수이며
  둘 다 배당 제외라는 문구가 보이는가
- 벤치마크 날짜·통화·방법론·환율 날짜가 하나라도 다르면 비교값을 숨기고 이유를
  표시하는가
- 낙폭의 고점·저점·회복일과 회복 기간이 맞고, 미회복 상태를 별도로 표시하는가
- 변동성은 최소 관측 수와 불규칙 구간 조건을 충족하지 않으면 `관측 부족`으로 보이는가
- 30일·90일·연초 이후·1년·전체·직접 선택 기간이 평가점 범위를 벗어나거나 뒤집힐 때
  잘못된 수익률을 만들지 않는가
- 1440px, 1280px, 실제 CDP 모바일 390px·430px에서 성과 카드·차트·원인·위험 패널에
  가로 오버플로가 없고 키보드 탭 전환과 차트 대체 설명이 동작하는가

증권사 CSV 변경은 아래 상태도 확인한다.

- 현재 내장 형식이 AssetTrail 표준 거래 CSV v1임을 표시하고, 지원하지 않는 형식을
  임의 해석하지 않는가
- UTF-8 BOM/UTF-8/CP949, 따옴표·쉼표·줄바꿈, 헤더 누락·중복과 열 수 불일치를
  결정론적으로 처리하는가
- 15MB 초과 파일, 50,000행 초과 파일과 반영 후 전체 원장 50,000건 초과를 차단하는가
- 거래 수·기간·계좌·중복·오류·기준일 전 제외 건수와 예상 현금·포지션 변화가 적용 전
  미리보기에 보이는가
- 시장 자산과 결제 CASH의 연결이 모호할 때 사용자가 명시적으로 모두 매핑하기 전에는
  적용할 수 없는가
- 동일 `transaction_id` 또는 경제적 fingerprint의 재가져오기는 중복 제외되고, 같은
  원본 ID의 내용이 바뀌면 충돌로 차단되는가
- 오류 행·원장 투영 거부 행은 제외하되 유효 행의 미리보기와 증분 반영 후보는 유지되는가
- 미리보기 뒤 원장이 바뀌면 stale fingerprint를 감지해 다시 분석하도록 하는가
- 적용 직전 JSON 자동 백업이 실패하면 아무 이벤트도 추가하지 않는가
- CSV 원문과 계좌 참조가 로컬 저장소·Firestore·내보내기 JSON·오류 로그에 남지 않고,
  대화상자를 닫으면 브라우저 메모리와 미리보기 DOM에서도 제거되는가
- 행 값에 HTML이 들어 있어도 미리보기에서 실행되지 않으며, 닫을 때 포커스가 원래
  버튼으로 돌아오는가

일몰한 외부 데이터·ETF·기존 AI 저장 호환을 변경한 경우 아래 상태도 확인한다.

- Butler 공식 표의 연도·분기·4분기누적 형식을 확정치와 컨센서스로 분리하고, 사용자가
  시장·통화·출처를 확인하기 전에는 저장하지 않는가
- 5분을 초과한 미래 `retrievedAt`과 조회일보다 미래인 확정 기간은 파싱·저장 데이터
  재검증에서 거부하고, 미래 컨센서스 기간은 허용하는가
- 붙여넣은 원문, 알 수 없는 행, URL 쿼리와 로그인 토큰이 로컬 저장소·Firestore·
  내보내기·오류 DOM에 남지 않는가
- 같은 기업·같은 내용은 중복되지 않고, 동일 시각의 충돌은 차단하며 새 revision의
  출처·조회일·기준일·커버리지를 표시하는가
- Butler 로그인 자동화, 세션 쿠키 재사용, 스크래핑 또는 비공개 API 호출이 없는가
- ETF 카탈로그가 2MB를 넘거나 출처·기준일·재배포 조건이 없고, HTTPS 출처에
  사용자정보·query·fragment가 있으면 로컬 저장과 투시를 차단하는가
- 합성·레버리지·인버스·숏 ETF와 비중 합계 초과, 중첩 순환 참조를 추정하지 않고
  `UNSUPPORTED` 또는 실패 상태로 표시하는가
- `instrumentKind`로 표시된 중첩 ETF의 카탈로그가 없으면 `UNSUPPORTED`로 보존하고,
  주식·무종류 직접 포지션 또는 `STOCK` 구성종목 ID가 펀드 카탈로그와 충돌해도 펀드로
  자동 확장하지 않는가
- 직접 보유와 ETF 속 동일 종목은 합산하되 ETF 포장을 이중 계산하지 않고, 현금·기타·
  미매핑·미보고·미지원 버킷까지 전체 평가액 항등식이 맞는가
- 카탈로그가 없는 ETF의 직접 금액도 미지원 ETF 원금에 포함되고, 중첩 확장 25,000단계
  도달 시 남은 금액을 `UNSUPPORTED`로 보존하며 기준일 14일 초과를 오래됨으로 표시하는가
- 기업 스냅샷과 ETF 카탈로그가 주 v9 상태·Firestore·클라우드 fingerprint에 섞이지
  않고 활성 사용자별 로컬 키로 격리되는가
- 분석 저장소 손상 시 원문이 자동으로 덮어써지지 않고 백업·비우기가 가능하며, 사용자
  전환 시 Butler 입력·AI 입력·검증 결과 DOM이 지워지는가
- 외부 데이터 백업 복원과 스냅샷 삭제 전 백업, ETF 전체 교체 전 백업이 동작하고,
  다른 탭의 원문 변경 시 쓰기·비우기를 중단한 뒤 `storage` 이벤트로 다시 읽는가
- 외부·ETF 파일을 읽는 중 같은 저장소를 비우면 대기 중 가져오기가 취소되고 삭제한
  카탈로그나 스냅샷이 뒤늦게 다시 저장되지 않는가
- 외부·ETF 파일을 읽는 중 사용자 영역이 바뀌면 가져오기를 취소하고 새 사용자 저장소에
  이전 사용자의 데이터가 기록되지 않는가
- AI 월간 점검 Markdown은 최신 조회 기록의 저장 당시 계좌명과 계좌별 수량·평가액을
  포함하고 동일 종목도 계좌가 다르면 분리하는가. ISA를 일반계좌와 구분하고, 계좌명이
  없는 v1 평가내역은 현재 자산과 결합하지 않고 `MISSING_SNAPSHOT_ACCOUNT_NAMES`로
  재저장을 안내하는가
- 계좌명에 계좌번호·이메일 등 민감정보가 있으면 수정 후 조회 기록을 다시 저장하라는
  경고가 보이고, UID·이메일·내부 자산·거래 ID·원거래·자유 메모는 AI 월간 점검
  Markdown에서 제외되며 파일을 자동 전송하지 않는가
- AI 근거 envelope에서 UID·이메일·계좌명·자산/이벤트 ID·원거래·절대 금액·수량·
  자유 메모·URL이 제외되고 상대지표와 불투명 근거 ID만 남는가
- 결정론 보고서가 AI 없이 표시되고, 수동 ChatGPT 응답은 exact fact/evidence 연결과
  허용 템플릿을 지키지 않은 값 바꿔치기·자유 주장·매매 지시·HTML/마크다운/URL·
  프롬프트 삽입을 거부하는가
- 정확한 경계·완전한 평가점·현금흐름과 검증된 TWR만 AI 성과 수치가 되고, 최신 평가점이
  7일을 넘으면 성과 근거가 `STALE`인지 확인하는가
- 일반·전체 테스트가 네트워크나 모델을 호출하지 않아 API 키·ChatGPT 로그인·모델
  사용량이 필요하지 않은가
- 현재 분석 UI는 표시되지 않고 설정의 기존 확장 데이터 백업·복원만 접근 가능한가


## 지연 환율 실제 브라우저 저장 검증

`tests/app-delayed-fx-browser.test.mjs`는 Chromium + 실제 Firestore Emulator Rules를 사용한다.
Playwright가 설치된 검증 환경에서 실행한다 (`PLAYWRIGHT_MODULE`은 외부 설치의 ESM 진입점,
`CHROMIUM_PATH`는 Chromium 실행파일을 지정할 수 있다).

```sh
npx firebase emulators:exec --only firestore --project demo-assettrail-fx \
  "node tests/app-delayed-fx-browser.test.mjs"
```

가상 사용자만 사용하고 외부 네트워크를 차단한다. Emulator 연결은 로컬 HTTP proxy로
같은 origin에 연결하며 인증서 예외나 브라우저 보안 해제 옵션을 사용하지 않는다.
실제 버튼 클릭 → IndexedDB → Firestore chunk/활성 포인터 쓰기 → 앱 재조회 → 별도
브라우저 context의 클라우드 재로딩을 확인한다. 중복 클릭·환율 근거·기존 기록·원장 불변,
신규 환율 회복, 1440/1280/390/430px 표시, 비소유자/비로그인 읽기·쓰기 거부를 검증한다.
운영 계정 인증 및 운영 Firestore 쓰기는 실행하지 않는다.


## 예수금 자동 연결 브라우저 검증

`tests/app-trade-cash-browser.test.mjs`는 합성 로컬 데이터만 쓰며 외부 요청을 차단한다.
Playwright/Chromium이 있는 환경에서 다음 명령으로 1440/1280/430/390px의 실제 매도,
부족 잔액 매수, 재조회, 중복 현금 항목 방지와 가로 넘침을 확인한다.

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs CHROMIUM_PATH=/absolute/path/to/chrome \
  node tests/app-trade-cash-browser.test.mjs
```
