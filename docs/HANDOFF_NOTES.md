# 핸드오프 노트 - 월간 자산 점검 제품 이어가기

## 2026-12-10 외부 프로젝트 운영 검증

- `assettrail-public`의 Spark 환경에서 서울 Firestore, 외부 전용 규칙, Google 로그인 및 Firestore App Check 강제 적용을 확인했다. 별도 테스트 계정으로 로그인·로그아웃, 합성 자산 저장·복원, 토큰 없는 요청 차단과 임시 승인 회수까지 검증했다.
- 다음 작업은 공개 프로젝트의 전용 HTTPS 검증 환경에서 실제 OAuth, App Check, 응답 헤더 및 두 계정 간 데이터 격리를 확인하는 것이다. 전체 계정 삭제와 운영 백업·복구는 현재 계약과 Spark 제약으로 미완료다. 외부 모집과 일반 공개는 보류한다.
- 다른 PC에서 이어갈 때는 [외부 프로젝트 운영 검증 기록](sessions/2026-12-10-public-firebase-handoff.md)을 먼저 읽는다.

## 2026-12-08 독립 외부 공개 준비

- 기존 개인용 Pages/Firebase는 건드리지 않고 외부 서비스용 별도 프로젝트·전용 HTTPS 출처 준비 및 초대 시험 운영을 선택했다. 운영 증거 없이는 공개용 산출물을 만들지 않는 게이트를 추가했다.
- 실제 공개 시장 자료 생성(12/8 16:57 KST, 국내 4,329, 미국 24/24, 환율·품질 통과), Node 22 전체 테스트, 독립 Hosting HTTP 보안 헤더, 실제 Web SDK로 로컬 Auth/Firestore/Functions에 합성 계정 저장·복구·삭제·격리를 검증했다.
- Firebase SDK 12.19.0 자체 호스팅·해시 검사, 외부 App Check 셋업 및 서버 확인, 서버 초대 정책, 워크플로 YAML 오류 수정과 필수 테스트를 추가했다.
- 실제 운영 Firebase 관리자 연결, Google OAuth/App Check, 보존·백업·비용·지원 연락처·HTTPS 구성 검증은 남아 있다. 세부 순서: [PUBLIC_RELEASE_PLAN.md](PUBLIC_RELEASE_PLAN.md), 기록: `docs/sessions/2026-12-08-independent-public-release.md`.


## 2026-12-08 외부 사용자 공개 P0 보안 보완

- 감사 `main` 2e8655f 기반 별도 `dev-security-p0` 브랜치. 계정 전환 시 화면·UI·동기화 작업을 잠그고 인증 범위를 확인한다. 세션 로그인 기본값, 신뢰 기기 선택, 사용하지 않는 15분 이후 재인증 잠금, 명시적인 기기 데이터 정리를 추가했다.
- 최근 재인증 및 계정 확인을 요구하는 서버 계정 삭제와 실패 재시도·본인 데이터 정리, 사용자별/전체 가격 요청 한도, 입력 구조 제한과 삭제 중 데이터 접근 차단을 구현했다. 앱의 개인정보 안내 초안과 AI 내보내기 가명·동의 및 편집 가능한 매매일지 복사 미리보기를 추가했다.
- CSP 메타·referrer 정책 및 자체 호스팅 폰트, Actions SHA 고정·필수 의존성 감사·Functions Dependabot과 Python 해시 잠금을 적용했다. npm High/Critical 감사 항목은 두 잠금 파일 모두 0건이며 PIP 잠금 감사에서 알려진 항목은 0건이었다(보안 보증 아님).
- 운영 Firebase 관리 인증이 없어 실제 규칙·Functions·IAM·App Check·백업·TTL·가격 공급자 운영 호환성은 미검증이다. GitHub Pages의 운영 헤더 문제와 운영 연락처·보유/파기 정책도 남아 있다. 신규 Functions/Rules와 UI의 배포 순서는 [공개 전 확인표](SECURITY_RELEASE_CHECKLIST.md), [백엔드 계약](BACKEND_SECURITY_CONTRACT.md)을 따른다. 검증 환경 외 실제 계정/데이터 및 운영 설정을 변경하지 않는다.
- 격리 테스트와 감사 결과의 상세 기록: `docs/sessions/2026-12-08-security-p0.md`.


## 2026-12-07 조회 히스토리 월별 접이식 표시

- 조회 히스토리의 차트와 요약은 선택 기간 전체 기록을 유지하고, 상세 표만 월별 접이식 목록으로 바꿨다. 최신 월을 기본으로 펼치고 과거 월은 요약으로 표시한다.
- 각 월의 선택 기간 내 첫·최근 기록 사이 총자산 증감(입출금 포함), 최근 총자산, 기록일/중복 조회 횟수를 표시한다. 한국시간으로 월과 기간 경계를 분류하며, 펼친 월은 최신순 15개씩 표시한다.
- 기존 직접·복원 기록, 평가 근거, 저장 스키마, 삭제/되돌리기 계약을 유지했다. 그룹 상태는 UI에만 보관한다. 월별 버전을 `20261207-monthly-history`로 갱신했다.
- `npm test`(Firestore Emulator 포함), 월별 JSDOM 테스트 및 격리 Chromium 1440/390px 월별 UI와 4폭 전체 앱 디자인 회귀를 통과했다. 기준 `main` 5f76f71에서 분기한 `dev-monthly-history`의 PR CI 후 운영 반영한다. 상세: `docs/sessions/2026-12-07-monthly-history.md`.

## 2026-12-07 기존 조회 기록 사이의 공백 복원

- 기존 복원은 마지막 직접 저장일 이후와 이전 복원 대기일만 확인했으므로 복원 기능 도입 전에 생긴 9~11월 등의 중간 공백을 건너뛰었다. 첫 직접 저장일 이후의 비어 있는 날짜를 모두 검색하도록 확장했다.
- 기존 직접/복원 기록은 변경하지 않는다. 원장 또는 검증된 직전 종목별 평가 근거가 있는 날짜만 복원하며, 근거 없는 과거 보유량을 임의로 0원 처리하지 않는다. 기존 가격 조회 함수와 저장 계약은 유지한다.
- `npm test`(Firestore Emulator 포함), 9~11월 중간 공백·누락 재시도·기존 기록 보존·원장 기준일 이전 검증 회귀 테스트를 통과했다. 로컬 `dev-restore-history-gaps`에서 작업했으며 아직 운영 반영 전이다.

## 2026-12-07 Unslop 개인 투자 원장 디자인 개선

- Vault 로고·브랜드 블루·Pretendard와 홈/자산/기록/목표/설정 구조를 유지했다. 배경과 표면을 중립화하고 공통 간격·모서리·타이포그래피·포커스를 정리했으며 헤더를 압축했다.
- 홈의 실제 조회 기록 추이와 월간 점검, 자산 원장 및 기록/성과 차트, 은퇴 목표와 설정 관리 영역을 개선했다. 비교 기록 없음·계산 대기·실제 0과 검증된 성과를 구분한다. 기존 금융 계산·저장 스키마·가격 정책·Firestore Rules는 변경하지 않았다.
- `npm test`(Firestore Emulator 포함)와 `npm run test:design` 모두 통과했다. 1440/1280/390/430px 격리 Chromium에서 빈 상태·합성 보유 자산·기록·성과, 가격 누락 및 모의 로그인/동기화 실패/로그아웃을 검증했다. 실사용자/운영 Firebase 데이터는 사용하지 않았다.
- 기존 매매·예수금 Chromium 회귀 테스트도 네 화면 폭에서 통과했다.
- 최신 `main` 698625f 기준 로컬 `dev-unslop-design`에서 작업했으며 운영 배포나 병합은 수행하지 않았다. 상세: `docs/sessions/2026-12-07-unslop-design.md`.

## 2026-11-30 빠진 조회 기록 복원

- 자산의 `조회 기록 저장`에서 마지막 직접 저장일 이후 빠진 날짜를 원장과 과거 종가로 복원하고, 오늘 기록과 함께 저장한다. 기존 조회 기록 저장 형식을 사용한다.
- 한국시간 날짜 마감 기준으로 휴장일의 직전 세션을 적용한다. 자료가 빠진 날짜는 다음 빠른 저장에서 다시 확인한다.
- Node.js 22의 `npm test`, Firebase 함수의 로그인 제한과 입력 검증, 국내·미국 주식과 USD/KRW의 실제 조회, 미국 주식 분할 전후 종가 및 1440/1280/390/430px Chromium 표시를 확인했다.
- 운영에 먼저 Firebase `getHistoricalPrices`(Node.js 22)를 배포한 뒤 앱 변경을 병합해야 한다. 현재 작업 환경에 Firebase 배포 인증이 없다. `docs/sessions/2026-11-30-daily-snapshot-restore.md` 참고.

## 2026-11-09 예수금 선행 조건 제거

- 매수는 예수금 미등록·잔액 부족으로 차단하지 않는다. 같은 계좌의 예수금을 자동 연결·생성하고 매도 순대금을 반영한다.
- 기존 현금 잔액 미확인과 실제 0원을 구분하는 v11 CASH 확인 상태를 저장·동기화·내보내기에 보존한다. 실제 입금 선택 없이 부족금 DEPOSIT을 만들지 않는다.
- 미확인 현금은 거래 증감으로 표시하고 총자산 일부 미확인 안내·조회 품질 경고·검증 성과점 제한을 적용한다. 실제 잔액 확인은 기초잔액 감사 정정으로 연결한다.
- 원장·데이터 보존·동기화·권한 검증과 별도 신규 거래 회귀를 수행했다. Chromium 4폭 실제 조작·재조회 검증을 PR CI에 추가했다. 로컬 Chromium은 실행 환경의 socket 제한으로 시작하지 못했다.
- 최종 `npm test` 전체 통과. GitHub 연결 설정 갱신으로 쓰기가 복구되어 `codex/automatic-trade-cash` 브랜치를 생성했다. 실제 브라우저 검사·운영 배포는 PR CI 이후 확인한다. 상세: `docs/sessions/2026-11-09-automatic-trade-cash.md`.


## 2026-10-27 시장별 부분 가격 갱신 (배포 전)

- 한 시장 지연이 전체 발행을 막지 않도록 이전 유효값을 보존하고 정상 시장은 갱신한다. `marketStatus`로 기대 세션·실제 날짜·수집 날짜별 개수를 남기며 지연 시장은 새 인증을 받지 않는다.
- 지연 주식은 미리보기로 구분하고 확정 기록·성과 평가점 생성은 차단한다. FX 지연 조회기록의 기존 정책은 유지한다.
- FX 이후 10:20/11:20 KST 예약 두 번과 생성 전 기존 운영 가격표 읽기를 추가했다. 공급자·인프라·권한·인증 기간은 변경하지 않는다.
- 전체 `npm test`(Firestore 포함), 관련 후속 회귀 및 4개 화면 폭의 격리 브라우저 검증 통과. 실제 생성에서 US 지연 중 KRX·최신 FX 부분 발행 성공.
- `fix/partial-market-refresh`에 푸시했으나 draft PR 생성은 자동 승인 검토에서 거부되어 미생성이다. 병합·운영 배포는 수행하지 않았다. 상세 증거와 다음 검증은 `docs/sessions/2026-10-27-partial-market-refresh.md` 참고.


## 2026-10-13 반복 환율 배너 제거

- PR73은 PR CI·main 검사·기존 Pages 배포를 완료했으며 운영 파일 17개와 실제 운영 환율 저장·재조회 검증을 통과했다. 최종 증거: https://github.com/yjmoonn/assettrail/pull/73#issuecomment-6146600931.
- 사용자 요청으로 공통 `fxValuationNotice`와 자산 `priceAlert`의 긴 지연 환율 문구를 제거했다. 저장 성공 알림에도 환율 설명을 반복하지 않는다.
- 현재 환율의 실제일·출처·조회시각·지연/잠정 상태·기대일은 설정의 접힌 `환율 상세`에 둔다. 기존 숫자·기준일 요약과 저장된 기록의 근거는 유지한다.
- 환율 누락·비정상 값, 가격 수집 실패와 권한 오류는 계속 표시·차단한다. 저장 스키마·메타데이터·원장·과거 기록은 변경하지 않는다.
- 검증과 릴리스 증거는 `docs/sessions/2026-10-13-fx-details-ui.md` 및 해당 PR 최종 댓글에 기록한다.

## 2026-10-13 지연 환율 조회기록 저장 복구

- PR72 이후 남아 있던 조회기록 저장 차단을 제거했다. 검증된 Yahoo 마지막 종가로 저장하고 실제 환율일·출처·조회시각·지연·잠정 상태를 보존한다.
- 주 상태 v10의 구버전 쓰기 보호, 기존 기록 정규화·재조회 호환을 적용했다. history chunk와 Firestore Rules·소유권 경계는 유지한다.
- 조회 목록의 모바일 숨김 열 문제도 수정하여 총자산 아래 잠정·환율일을 표시하고 근거를 펼칠 수 있다. 성과 평가점은 계속 확정 기준만 사용한다.
- 격리 Chromium + Firestore Emulator에서 실제 클릭·중복 방지·쓰기·별도 context 재조회·새 환율 회복·과거 기록 불변·비소유자/비로그인 거부 및 4개 화면 폭 검증을 통과했다. 개인 계정 테스트 기록은 만들지 않았다.
- 전체 검사 및 PR/Pages 운영 배포 결과는 이번 세션 기록에 남긴다. 배포 완료 전까지 운영 복구 완료로 간주하지 않는다.
- 상세: `docs/sessions/2026-10-13-delayed-fx-snapshot-save.md`.

## 2026-10-13 환율 지연과 자산 갱신 분리

- 사용자가 같은 공급자의 마지막 유효 환율 종가를 실제 날짜 그대로 사용하도록 정책을 결정했다. ECB 대체 없이 주식은 계속 갱신하고 환율 지연을 잠정 평가로 구분한다.
- 생성기는 Yahoo 일봉의 가용 완료 종가를 사용하며 기대일 재조회, 필요 시 전체 기간 조회를 한다. FX 지연은 `DELAYED_CLOSE`, 전체 인증은 `PARTIAL_FINAL_CLOSE`로 분리하고 FX 인증일·만료는 비워 둔다. 실제 종가일·기대일·조회 시각·공급자를 보존한다.
- 앱은 전체 화면과 미국 자산 항목에 환율 기준일·지연·잠정 평가를 표시한다. 장기 지연은 경고만 강화하고 표시용 평가를 막지 않는다. 미국 자산의 확정 조회 기록·성과 평가점 생성은 차단하며 기존 기록과 원장을 변경하지 않는다. 새 환율을 받으면 정상 경로로 재평가하고 잠정 표시를 해소한다.
- 실제 로컬 생성: KRX 4,306개(10월 13일), US 24/24개(10월 12일), FX 1,342.989990 KRW/USD(실제 10월 9일 / 기대 10월 12일), 오류 0·품질 통과. 최종 로컬 생성 시각 08:06:35 UTC, FX 조회 08:08:03 UTC. 가격표의 FX 방법론 분리까지 확인했다.
- Chromium 1440/1280/390/430px의 홈·자산에서 잠정 안내와 계산값, 가로 넘침 없음, 브라우저 오류 0을 확인했다. 합성 계정만 사용하고 외부 Firebase 요청을 차단했다. 새 환율 도착 화면도 확인했다.
- 최종 `npm test`(Firestore Rules 포함) 통과, 추가 부분 인증 승격 방어 후 가격·성과 테스트도 재통과했다. 원격 반영·기존 Pages 배포 승인을 받았으나 실제 배포 완료 전에는 운영 복구로 기록하지 않는다.
- 상세 원인·정책·검증·릴리스 상태는 `docs/sessions/2026-10-13-fx-session-recovery.md` 참고.

## 2026-10-08 조회기록 저장 중 가격 인증 만료

- 근본 원인은 KRX 인증이 15:40 KST에 만료되는데 가격 갱신 스케줄은 15:45 KST로 잡혀 있고, 가격 생성 전에 전체 테스트 잡까지 기다리는 구조였다. 최근 예약 실행에서는 `Generate prices` 실패도 두 차례 확인됐다. 실패 로그 상세는 읽을 수 없어 공급자 오류 원인까지는 확인하지 못했다.
- KRX 가격 갱신을 인증 만료 시각인 15:40 KST로 옮기고, 예약·수동 가격 데이터만 갱신할 때는 전체 앱 테스트를 생략한다. 생성기 자체 품질 검사는 유지하고 일시 실패 시 30초 간격으로 최대 3회 다시 시도한다. 코드 push와 PR의 전체 CI는 그대로 유지한다.
- 저장 중 보유 시장 인증이 만료되면 기존 로그인 제한 가격 최신화를 자동 요청하고, 새 가격을 받은 뒤 저장 상태를 다시 확인한다. 전체 인증서 시각이 미래여도 KRX/FX 등 보유 시장 인증이 만료됐으면 새로고침하도록 수정했다. 갱신 권한이 없거나 사용자·자산·원장·기록 또는 장기 기록 저장소가 바뀌면 저장하지 않는다.
- 전체 `npm test`가 2026-10-08 통과했다. 자동 갱신 후 새 가격으로 저장, 인증서 전체 시각보다 시장별 KRX 시각이 먼저 만료된 경우, 최신화 요청 실패 시 저장 차단, workflow 예약·재시도·CI 게이트 테스트를 포함한다. Firestore Emulator도 종료 코드 0이다.
- PR #66은 전체 CI 통과 후 2026-10-08 병합됐다. main workflow 전체 검증과 Pages 배포도 성공했다. 라이브 `app.js` SHA-256이 main의 앱 코드와 일치하고, 라이브 `prices.json`은 KRX 2026-10-08 세션·오류 0·인증 만료 2026-10-12 06:40 UTC다.
- 배포된 `app.js`를 로드한 격리 JSDOM 저장 smoke test가 종료 코드 0으로 통과했다. 실계정 Firebase 기록은 수정하지 않았다. 다음 KRX 영업일의 예약 실행은 미래 시점이라 아직 관찰하지 않았다.
- 상세 내용과 검증 범위는 `docs/sessions/2026-10-08-조회기록-가격인증-만료.md` 참고.

## 2026-09-08 V3 영숫자 종목코드 수정 검토

- AI export의 KRX 검증이 숫자 6자리만 허용하여 앱이 지원하는 영숫자 6자리 코드를 누락했다. 앱의 기존 계약과 동일한 검증으로 맞췄다.
- 정상 숫자·영숫자·소문자 정규화 및 잘못된 길이·구분자·문자 거부 회귀 검증을 추가했다. 운영 병합·배포는 아직 승인 전이다.
- 상세 검증과 후속 인수 조건은 `docs/sessions/2026-09-08-v3-alphanumeric-tickers.md` 참고.

> 로컬 Claude Code 세션에서 진행한 UX/UI 리뷰 + P0 수정 결과입니다.
> 웹/앱(claude.ai/code) 클라우드 세션은 대화 컨텍스트가 이어지지 않으므로, 이 문서를 시작점으로 사용하세요.
> 예: *"docs/HANDOFF_NOTES.md를 읽고 P1 항목부터 이어서 작업해줘."*

서비스 정의/구조는 `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/PRODUCT_EXPERIENCE_REDESIGN.md` 참고.
상세 과거 메모는 `docs/archive/PROJECT_CORE.md`, `docs/archive/DATA_AND_PRICES.md`, `docs/archive/OPERATIONS.md`, `docs/archive/TODO.md`에 보존되어 있습니다.
작업별 결정 요약은 `docs/sessions/`에 보존합니다. 전체 대화가 아니라 목적, 결정, 변경, 검증, 다음 작업만 남깁니다.

## 현재 제품 방향 (2026-09-07)

- 목적은 현재 자산, 지난 기록 이후 변화, 현금흐름과 투자 성과, 은퇴 목표 거리를
  월 1회 5분 안에 점검하는 것이다.
- 현재 IA는 `홈 / 자산 / 기록 / 목표`와 우측 상단 `설정`이다. 포트폴리오·의사결정·
  분석 화면은 `LEGACY`로 숨기되 기존 상태와 Butler·ETF 별도 로컬 데이터는 보존한다.
- 홈의 월간 점검은 같은 달 기록을 갱신한다. 기록 화면은 거래·현금흐름·성과·조회
  이력을 맡고, 목표 화면은 은퇴 시뮬레이터에 집중한다.
- 설정은 가장 최근 조회 기록의 `ASSETTRAIL_AI_REVIEW_V3` 계좌별 종목 수량·확정 종가·
  환율·원화 평가액·저장 당시 계좌명, 상대 지표와 고정 프롬프트를 Markdown으로
  내보낸다. API·AI 계정 연동·자동 전송·결과 가져오기·저장은 제공하지 않는다.
- v7은 조회·성과 이력을 로컬 IndexedDB와 Firestore 월별 chunk로 분리하고 각각
  10,000개까지 보존한다. v6 평면 배열은 백업 후 새 세대로 이전한다. 분리 세대가 없는
  신규·v6의 IndexedDB 미지원 경로와 이동용 JSON은 평면 배열을 유지하지만, 기존 v7
  세대를 읽지 못하면 변경·동기화·전체 내보내기를 차단한다.
- 현재 작업의 테스트·배포 결과는 완료 보고 전까지 확정하지 않는다. 상세 계약은
  `docs/ARCHITECTURE.md`, 검증 명령은 `docs/TESTING.md`를 기준으로 한다.

## 현재 릴리스 게이트 (2026-08-19)

- 강화된 `firestore.rules`는 2026-08-19 12:07:59 KST에 운영 Firebase 프로젝트
  `assettrail-6f676`에 배포했다. 활성 Rules 원문과 작업 트리 파일의 UTF-8 바이트 및
  SHA-256 일치, history chunk 경로와 비활성 세대 삭제 보호를 재확인했다.
- 남은 릴리스 완료 조건은 PR CI의
  정적 런타임 manifest 검증, `main` 병합 후 Pages 배포, 라이브 앱·런타임 파일 확인이다.
  이 조건이 모두 끝나기 전에는 현재 개편을 운영 배포 완료로 기록하지 않는다.

## 이번 릴리스 변경 (2026-09-07 저장 시 최신 확정 종가)

- 조회 기록 저장 직전에 캐시를 우회해 운영 가격표를 다시 받고, 거래소 캘린더·시장
  상태로 독립 확인한 최근 완료 세션의 `FINAL_CLOSE` 인증만 사용한다. 갱신 실패,
  보유 시장 인증 누락·만료, 종목 가격·미국 환율 누락 시 이전 메모리 가격으로 저장하지 않는다.
- 저장 스키마 v9의 신규 조회 기록은 `assettrail.snapshot-valuation.v2`에 자산 ID,
  유효 계좌분류, 사용자가 입력한 계좌명, 종목·수량·적용 종가·가격일·환율·원화 평가액을
  함께 보존한다. 과거 기록에는 현재 가격이나 현재 계좌명을 소급 적용하지 않는다.
- v7·v8의 기존 IndexedDB 히스토리 세대는 먼저 읽고 검증한 뒤 v9로 승격해야 하며, 읽기나
  새 세대 검증이 실패하면 기존 포인터를 유지하고 저장을 차단한다.
- 실제 생성에서 KRX 4,303개, US 24/24개, USD/KRW 1,355.410034와 세 시장의
  2026-09-04 완료 세션을 확인했다. 로컬 전체 테스트는 Firestore Rules 직전까지
  통과했고, Rules는 로컬 Java 부재로 PR CI에서 확인한다.
- 완료 조건은 전체 테스트, 실제 가격 생성, PR CI, main 병합, Pages 배포와 운영
  `prices.json`·저장 동작 확인이다. 이 조건이 끝나기 전에는 운영 배포 완료로 기록하지 않는다.

## 이번 릴리스 변경 (2026-09-07 AI 점검 계좌별 평가정보)

- AI 점검 계약은 `ASSETTRAIL_AI_REVIEW_V3`, 고정 지침은
  `ASSETTRAIL_MONTHLY_REVIEW_PROMPT_V3`를 사용한다. 가장 최근 조회 기록에 저장된
  동일 계좌·시장·티커의 `quantity`와 확정 종가·가격일·환율·`marketValueKRW`,
  CASH·MANUAL 저장액과 저장 당시 `accountName`을 포함한다. `AUTO` 계좌분류는 ISA를
  일반계좌와 분리한다.
- 패키지는 `snapshotId`·`snapshotCreatedAt`·`valuationStatus`로 근거 기록을 밝히며,
  `asOfDate`는 조회 기록 저장일, `priceAsOf`는 실제 가격일이다. 계좌명이 없는 기존
  `assettrail.snapshot-valuation.v1`은 현재 자산과 결합하지 않고
  `MISSING_SNAPSHOT_ACCOUNT_NAMES`로 재저장을 안내한다. 평가 근거 자체가 없는 더 오래된
  기록도 현재 가격으로 대체하지 않는다.
- 계좌명은 계좌별 진단을 위해 포함한다. 계좌명에 계좌번호·이메일 등 민감정보를 적었다면
  사용자가 수정하고 조회 기록을 다시 저장한 뒤 외부 AI에 첨부해야 한다. UID·이메일,
  내부 자산·거래 ID, 원거래와 자유 메모 제외 및 무네트워크·무저장 계약은 유지한다.
- Python 3.13 의존성과 Java 21을 사용한 `npm test` 전체 검증을 통과했다. Firestore
  Rules의 예상된 `PERMISSION_DENIED` 검증도 최종 종료 코드 0으로 통과했다.
- 남은 완료 조건은 PR 전체 CI, main 병합, Pages 배포와 운영 파일의 v9/V3 캐시 키 및
  실제 계좌별 내보내기 확인이다.

## 방금 완료한 수정 (2026-09-07 미국 보유종목 가격 복구)

- 운영 `prices.json`이 2026-08-31 이후 갱신되지 않았고, MU·AVGO·BE·SNDK·ADI·NVDA·
  WDC·INTC·COHR가 리뷰 대상 `tickers.json`에서 빠져 있어 조회 기록 저장이 차단됐다.
- 9개 티커를 정렬된 US 가격 생성 대상에 추가하고 실제 생성에서 US 24/24, 오류 0건,
  KRX 4,303건과 USD/KRW를 확인했다.
- 가격 생성 테스트가 9개 필수 티커의 포함, 정렬, 중복 제거를 회귀 계약으로 확인한다.

## 방금 완료한 수정 (2026-08-19 Butler 가져오기 품질 판정)

- 빈 미래 기간 열은 저장 대상에서 제외하며 누락 셀로 계산하지 않는다.
- Butler 손익계산서의 정상 상세 행은 알 수 없는 지표 경고로 분류하지 않는다.
- 커버리지는 붙여넣은 표에서 지원하는 핵심 지표의 실제 저장 범위를 기준으로 판단한다.
- 미리보기는 오류 개수 대신 최신 실적과 저장 예정 기간·핵심 지표·수치 개수를 보여준다.

## 방금 완료한 수정 (2026-08-14 예수금 잔액 관리)

- **현금 전용 동작** — CASH 자산의 표·카드·상세에서 입금, 출금, 잔액 맞추기와 내역을
  바로 선택할 수 있다. 자산 수정 화면에서는 원장으로 계산된 금액을 계속 잠그되,
  잠금 이유와 올바른 관리 경로를 바로 안내한다.
- **잔액 맞추기** — 사용자가 실제 예수금을 입력하면 `현재 잔액 → 차액 → 반영 후
  잔액`을 먼저 보여준다. 추가납입·출금·배당·이자·수수료·세금은 기존 유형으로,
  최초 등록 오류는 활성 기초잔액의 감사 정정으로 저장한다. 원인 미확인 차액은 사유를
  필수로 남기는 `CASH_ADJUSTMENT`로 저장하고 활성 상태에서는 검증 성과 평가점을
  제한한다.
- **부족금 자동입금 매수** — 선택한 CASH가 부족할 때 부족액을 명시하고, 사용자가
  동의하면 같은 결제일의 `DEPOSIT`과 `BUY`를 한 작업으로 저장한다. 저장 실패 시 둘 다
  롤백하고 되돌리기도 두 이벤트를 함께 취소한다.
- **불변 범위** — 기존 원장 이벤트를 직접 덮어쓰지 않으며 v6 저장 스키마, Firestore
  구조, 표준 CSV v1과 성과 계산 공식은 바꾸지 않았다. 표준 CSV는 원인 미확인 내부
  조정을 새 외부 거래 유형으로 받지 않는다.
- **검증·배포 상태** — 원장·성과·CSV·데이터 내구성·클라우드 테스트가 통과했다.
  Chrome 1440px·1280px·430px·390px에서 잔액 맞추기와 부족금 안내의 가로 넘침,
  중복 ID와 모바일 44px 조작 높이를 확인했다. 작업 브랜치는
  `codex/cash-balance-management`이며 운영 배포와 병합은 하지 않는다. 가격 생성
  Python 테스트는 임시 격리 환경에서 통과했고 Firestore Rules 테스트만 로컬 Java
  런타임 부재로 실행하지 못했다.

## 방금 완료한 수정 (2026-08-07 분석 탭 UX 구조 개선)

- **상태 우선 작업 선택** — 분석 진입 시 기업 실적, ETF 실질노출, AI 보고서의 현재
  상태를 3개 요약 카드에서 먼저 확인한다. 저장된 스냅샷·펀드 수, 계산 가능 여부,
  익명 근거 수와 품질을 기존 로컬 데이터에서 읽어 표시하며 계산식과 저장 구조는
  변경하지 않았다.
- **한 번에 한 작업** — 기존에 서로 다른 높이로 병렬 배치되던 Butler와 ETF, 별도
  하단의 AI 보고서를 하나의 선택 상세 영역으로 통합했다. 작업 선택을 바꾸면 해당
  패널만 표시하며 기업 실적 → ETF → AI 순서를 유지한다. 화살표·Home·End와
  Enter·Space 키 선택, 선택 패널 제목 포커스와 상태 안내를 제공한다.
- **주 행동과 데이터 관리 분리** — Butler 열기, ETF 구성 파일 가져오기, ChatGPT
  전달문 복사는 각 패널 헤더의 주 행동으로 유지했다. 별도 로컬 백업·복원·비우기,
  표준 양식, 근거 재계산·JSON은 `데이터 관리` 펼침 안으로 옮겨 기본 화면 밀도를
  낮췄다. 기존 요소 ID와 이벤트·데이터 계약은 유지했다.
- **보고서 점진 공개** — 결정론/검증 AI 보고서의 문장과 근거 연결 수는 바로 읽되,
  FACT ID와 evidence ID는 각 항목의 `기술 근거 보기`에서만 펼쳐 보이도록 바꿨다.
- **모바일 안정화** — 720px 이하에서는 3개 작업 선택을 상단 스티키 전환부로 압축하고
  선택 상세만 표시한다. 표는 기존 가로 스크롤을 유지하고 패널 CTA와 데이터 관리
  버튼은 전체 폭으로 쌓는다. 1440px·1280px·430px·390px 실화면에서 가로 넘침 없음,
  작업 선택·포커스 이동, 축소 상태를 확인했고 브라우저 오류는 없었다.
- **검증·배포 상태** — `npm run check:js`, `npm run test:stage5`,
  `npm run test:prices`가 통과했다. 변경은 `codex/analysis-layout-stage2` 브랜치에 있으며
  커밋·푸시·PR·머지는 아직 하지 않았다.

## 방금 완료한 수정 (2026-08-07 Product Design UX 1단계)

- **첫 사용 흐름** — 자산이 없으면 대시보드의 오늘 기록 패널을 숨기고 `첫 자산 등록`을
  유일한 주 행동으로 올렸다. 상태 확인 목록도 자산 등록부터 시작하도록 바꿨다. 자산이
  생기면 기존 오늘 기록 흐름과 `새 자산 등록` 보조 행동이 다시 나타난다.
- **성과 준비 상태** — 검증 평가점이 2개보다 적을 때 TWR·XIRR·벤치마크 결과와 빈
  차트를 먼저 노출하지 않는다. 자산 등록 → 가격·원장 준비 → 첫 날짜 기록 → 다른 날짜
  기록의 4단계 체크리스트와 현재 필요한 한 가지 행동을 보여주고, 계산 조건은 상세
  펼침으로 분리했다. 계산 공식과 성과 데이터 계약은 변경하지 않았다.
- **빈 상태와 상태 용어** — 기록 이력이 없을 때 빈 차트 대신 오늘 기록 안내를,
  거래가 없을 때 오류처럼 보이지 않는 `검사할 거래 없음` 상태를 표시한다. 동기화 문구는
  `이 기기에 저장됨`, `로그인 필요`, `클라우드와 동기화됨`, `충돌 확인 필요`처럼
  저장 위치와 필요한 행동이 드러나도록 정리했다.
- **클라우드·백업 경계** — Google 로그인과 수동 동기화 행동을 설정의 클라우드 카드로
  모았다. 설정에서 주 데이터 위치, 최근 동기화, 가격 상태를 확인할 수 있다. 기본 JSON에
  포함되는 주 데이터와 별도 백업이 필요한 Butler·ETF, 저장하지 않는 원문·AI 입력을
  4개 상태로 명시했다. 클라우드 충돌 교체 버튼도 교체 방향을 문구에 직접 표시한다.
- **접근성과 반응형** — 의미색의 텍스트 토큰을 짙게 보정하고 공통 `:focus-visible`
  링을 추가했다. 모바일 설정 버튼 중복을 제거하고 주요 조작 높이를 최소 44px로 맞췄다.
  설정 카드는 데스크톱 2열, 모바일 1열로 고정했다. 1440px·1280px·430px·390px에서
  대시보드·설정·기간 성과의 가로 넘침, 계층, 터치 영역을 실화면으로 확인했다.
- **검증과 배포 상태** — `check:js`와 의사결정·행동·원장·성과·CSV·외부 데이터·ETF·AI·
  투자·가격·심볼·클라우드·데이터 내구성 테스트는 통과했다. 전체 `npm test`는 로컬
  Python 가격 테스트 의존성 미설치에서 멈췄고, Firestore 에뮬레이터는 Java 런타임이
  없어 별도 실행이 차단됐다. 이번 변경은 해당 엔진·규칙 파일을 건드리지 않았다.
  커밋·푸시·운영 배포는 하지 않았다.

## 방금 완료한 수정 (2026-08-07 투자 기능 5단계 로컬 안전 기반)

- **Butler 수동 기업 데이터** — Butler 공식 화면의 재무정보 표를 사용자가 직접
  복사해 붙여넣는다. `external-data-engine.js`가 연도·분기·4분기누적과 확정치·
  컨센서스를 구분해 허용된 재무 항목만 정규화한다. 출처는 `BUTLER_MANUAL`,
  `USER_SUPPLIED`, `SECONDARY_AGGREGATOR`로 고정한다. 원문은 미리보기 동안만 메모리에
  두고 자동 로그인·세션 재사용·스크래핑·비공개 API 호출은 하지 않는다. 유효한
  `retrievedAt`을 요구하고 5분을 초과한 미래 조회 시각과 조회일보다 미래인 확정치는
  거부하되 미래 컨센서스는 예상치로 허용한다.
- **로컬 저장 경계** — 기업 스냅샷과 ETF 카탈로그는 현재 사용자 저장 키에 연결된
  별도 로컬 저장소에만 둔다. v6 주 상태, Firestore, 클라우드 충돌 fingerprint와
  JSON 내보내기에는 넣지 않는다. 각각 별도 백업·비우기를 제공하고 손상 원본은 복구
  전까지 덮어쓰지 않는다. 다른 탭의 원문 변경은 저장 직전 차단하고 `storage` 이벤트로
  다시 읽는다. 사용자 전환 시 진행 중인 외부·ETF 파일 읽기를 취소하고 로컬 분석
  저장소와 입력·AI 결과 DOM도 함께 전환·초기화한다. 외부 백업 복원·스냅샷 삭제 전
  백업과 ETF 전체 교체 전 백업을 제공한다.
- **ETF 실질노출** — `etf-exposure-engine.js`는 출처·기준일·재배포 조건이 명시된
  `assettrail.etf-holdings.v1`만 받는다. `PHYSICAL_LONG_ONLY`와 `ALLOWED` 또는
  `USER_SUPPLIED`만 허용하며, 직접 보유와 구성종목을 합치되 ETF 포장 자체는 이중
  계산하지 않는다. 현금·기타·미매핑·미보고·미지원, 중첩·순환과 전체 금액 항등식을
  별도로 검사한다. 카탈로그가 없는 ETF 원금도 미지원에 포함하고 확장 25,000단계와
  입력 상한, 보유 ETF 최저 기준일 14일 오래됨을 적용한다. `instrumentKind`가 명시된
  중첩 펀드의 카탈로그가 없거나 주식·펀드 ID가 충돌하면 임의 확장하지 않고
  `UNSUPPORTED` 또는 `LIMITED`로 낮춘다.
- **보안형 보고서** — `ai-report-engine.js`가 절대 금액·원거래·개인 식별자·자유
  메모를 제거하고 상대 비중·수익률·상태와 불투명 근거 ID만 담은
  `ASSETTRAIL_AI_EVIDENCE_V1`을 만든다. 기본 보고서는 결정론 규칙으로 생성해 AI 없이도
  작동한다. 개별 Butler 비율은 카드에만 두고 기업 데이터 가용 상태만 AI에 전달한다.
  사용자가 원할 때만 수동 ChatGPT 전달 JSON을 복사하고, 반환 JSON은 exact fact ID와
  근거 합집합, 결정론/고정 안전 문구, 불확실성·매매 지시 금지 계약으로 검증한다.
  정확한 경계·완전한 평가점과 현금흐름으로 검증된 성과만 수치로 전달하고 최신 평가점이
  7일을 넘으면 AI 근거를 `STALE`로 낮춘다.
- **비용·인증 경계** — 브라우저와 배포물에 모델 API 키, 네트워크 모델 호출과 자동
  주문을 넣지 않았다. ChatGPT Pro는 커스텀 앱 API 인증으로 재사용하지 않으며 별도
  API 비용 방식으로 조용히 전환하지 않는다. 자동 AI는 Auth·App Check·서버 최신
  revision 재검증·Secret Manager와 비용 승인이 갖춰진 callable 백엔드가 생긴 뒤의
  별도 작업이다.
- **US 티커 운영** — `scripts/manage_us_tickers.mjs`로 등록 여부를 먼저 검토하고,
  사유와 `--apply`를 명시한 경우에만 정렬된 `tickers.json`을 원자적으로 갱신한다.
  브라우저 보유정보나 네트워크 조회를 입력으로 사용하지 않는다.
- **검증 범위** — `npm run test:external-data`, `npm run test:etf`,
  `npm run test:ai`, `npm run test:stage5`, `npm test`와 데스크톱·모바일 분석 화면 확인이
  필수다. 실제 명령 결과, 운영 배포와 실사용 데이터 확인 여부는 해당 작업의 최종
  보고를 기준으로 한다.
- **남은 공급자 작업** — OpenDART/SEC 실시간 백엔드는 캐시·속도 제한·마지막 정상
  데이터·장애 상태와 운영 접근 경계가 필요하다. 공식 Butler 자동 API/재배포 권한과
  ETF 공급자 라이선스는 확인되지 않았다. 컨센서스와 자동 모델 호출도 비용·약관을
  승인하기 전에는 추가하지 않는다.

## 방금 완료한 수정 (2026-08-06 투자 기능 4단계)

- **검증 평가점과 v6** — 저장 스키마를 v6으로 올리고 `performanceObservations`에
  당일 NAV, 미결제 금액, 누적 현금흐름, USD/KRW·벤치마크와 원장·가격 evidence·평가점 내용 fingerprint를
  저장한다. 가격표 로드, 원장 변경과 조회 기록 저장 때 같은 날짜의 평가점을 갱신한다.
  기존 단순 `snapshots`는 가격·원장 경계를 검증할 수 없어 수익률로 소급 변환하지
  않는다. 운영 성과는 앞으로 서로 다른 날짜의 완전한 평가점이 쌓인 뒤부터 계산된다.
  현재 원장 prefix와 평가점 내용은 다시 계산해 확인한다. 가격 evidence는 생성 당시의
  128-bit digest 기록이며 과거 시세 원본의 독립 재조회·감사 증명은 아니다.
- **평가점 보존 한도** — 클라우드 주 문서의 900KB 안전 여유를 위해 최대 300개를
  보존한다. 한도에 도달하면 기존 점은 그대로 두고 같은 날짜만 갱신하며, 새 날짜 점은
  만들지 않고 화면에 안내한다. 장기 이력은 별도 하위 컬렉션 구조가 필요하다.
- **TWR·XIRR** — `performance-engine.js`가 장 종료 후 현금흐름 정책으로 TWR을
  기하연결하고 실제 날짜의 투자자 현금흐름으로 XIRR을 계산한다. 입출금일의 완전한
  평가점이 하나라도 없으면 TWR·차트·위험 지표를 차단하지만 XIRR은 실제 날짜를
  계속 사용한다. XIRR의 복수 근·해 없음·반복 한도 초과는 임의 결과 없이 실패로
  표시한다.
- **성과 설명과 위험** — 시작·종료 NAV 차이를 순입출금, 잔여 투자효과(추정), 환율,
  수동평가, 배당·이자, 수수료·세금의 가치변화 브리지로 표시한다. 잔여 투자효과는
  독립적인 종목별 가격 기여도가 아니라 다른 항목을 차감한 값임을 화면에 명시한다. TWR 누적 지수로 최대
  낙폭과 고점·저점·회복 여부·회복 기간을 계산하며, 변동성은 충분한 정규 관측이
  있을 때만 표시한다.
- **벤치마크 방법론** — 가격 생성기에 KOSPI와 S&P 500 가격지수를 추가하고 가격이
  조정 전 종가·배당 제외임을 metadata로 보존한다. 둘 다 배당 제외 비교이며 S&P 500은
  평가일 USD/KRW로 원화 환산한 비헤지 지수다. 날짜·통화·방법론·환율 날짜를 모두
  검증하지 못하면 비교값을 표시하지 않는다.
- **표준 CSV v1** — `broker-csv-engine.js`와 독립 표준 어댑터가 파일 형식·계좌/CASH
  매핑·중복·충돌·행별 오류와 예상 변화를 미리 보여준다. 잘못된 행은 제외하고 유효한
  행만 증분 후보로 유지하며, 적용 직전 JSON 백업과 후보 원장 전체 투영이 성공해야
  저장한다. 동일 원본 ID 또는 경제 fingerprint는 중복 제외하고 같은 원본 ID의 내용
  변경은 충돌로 차단한다.
- **개인정보·용량 경계** — CSV 원문은 미리보기 동안 브라우저 메모리에만 두고 닫을
  때 제거한다. 계좌 참조는 매핑에만 쓰며 원장·오류 로그에 복사하지 않는다. 파일은
  15MB·50,000행, 기존 이벤트를 포함한 전체 원장은 50,000건으로 제한한다. 현재
  내장 형식은 AssetTrail 표준 거래 CSV v1이며 개별 증권사 원본 형식은 후속 어댑터
  또는 사전 변환이 필요하다.
- **검증 범위** — `npm run test:performance`, `npm run test:broker-csv`,
  `npm run test:prices`, `npm run test:price-requests`, v6 데이터·클라우드 회귀와
  `npm test` 전체가 필수 검증이다. 최종 명령 실행 결과와 운영 적용 여부는 해당
  작업의 최종 보고에서 확인한다.

## 방금 완료한 수정 (2026-08-05 투자 기능 3단계)

- **결정론적 원장** — `ledger-engine.js`가 매수·매도, 입출금·배당·이자·수수료·
  세금, 분할·평가조정·FX와 내부 기초잔액·취소 이벤트를 검증하고 포지션 수량,
  평균원가와 CASH 원화 잔액을 투영한다. 같은 계좌의 원본 ID 중복, 기준일 이전
  거래, 초과 매도·음수 현금과 끊어진 자산·CASH 참조를 차단한다.
- **거래·현금흐름 화면** — 매수·매도 시 결제 CASH를 선택하며 거래 자산과 현금
  변화를 하나의 후보 상태로 저장한다. 원장 탭에서 입금·출금·배당·이자·수수료·
  세금과 MANUAL 평가조정을 기록하고 정합성 상태를 확인한다. 수정·취소는 원본을
  덮어쓰거나 삭제하지 않고 정정·취소 이벤트를 추가한다.
- **오등록 복구와 중복 방어** — 기초잔액만 있는 MARKET 티커는 기초잔액 정정
  이벤트로 수정하고, 잘못 만든 자산은 기초잔액 취소 이력을 남겨 정리한다. 후속
  거래가 있는 자산은 해당 거래가 취소됐더라도 계속 잠근다. UI의 같은 자산 재등록과
  가져오기의 중복 자산 identity·컬렉션 ID는 상태 변경 전에 거부한다. 거래 취소는
  연결 실현손익·매매일지 상태와 `CANCEL`을 같은 후보 상태로 검증한다.
- **통화 경계** — US 거래의 native 가격·통화와 거래 당시 환율은 감사 정보로
  보존하고 수수료·세금과 결제 CASH는 원화로 정산한다. 현재 CASH 자산은 원화 단일
  잔액이다. 기존 US 기초잔액에는 알 수 없는 과거 환율을 넣지 않으므로 이전 구간의
  원화 원가와 성과는 미확정으로 남는다.
- **v5 이전과 내구성** — 저장 스키마를 v5로 올리고 기존 자산마다 매수 이력을
  추정하지 않는 기초잔액을 만들었다. 로컬 원본 백업을 쓰고 다시 읽어 검증하며,
  클라우드 이전·강제 충돌 업로드 전에는 변경 불가능한 주 문서 백업을 남긴다.
  기존 `realizedTrades`는 현재 보유에서 이중 차감되지 않도록 SELL 이벤트로 재생하지
  않는다.
- **클라우드 원장 세대** — 이벤트를
  `users/{uid}/financeData/primary/ledgers/{ledgerId}/events/{eventId}`에 저장하고
  주 문서에는 고정 fingerprint와 활성 세대 manifest만 둔다. 주 문서→events→주
  문서를 최대 3회 확인하며, 400건 이하는 자산·CASH·revision과 같은 transaction으로
  저장한다. 400건 초과 교체는 새 세대에 staging한 뒤 manifest를 원자적으로 전환해
  실패한 세대가 활성 원장에 섞이지 않게 한다.
- **검증** — `npm test` 전체와 Firestore Rules 에뮬레이터를 통과했다. Chrome
  1440px·1280px·390px·430px에서 거래 원장, 매수·매도와 현금흐름 폼을 확인해 가로
  오버플로·브라우저 오류가 없고 모바일 주요 컨트롤이 44px 이상임을 확인했다.
- **배포 상태와 다음 작업** — 커밋·푸시·운영 배포는 하지 않았다. 강화한
  `firestore.rules`는 앱보다 먼저 운영 Firebase 프로젝트에 인증 배포하고 접근
  경계를 확인해야 한다. 일상 화면의 SPLIT·FX 직접 입력과 과거 거래 CSV 재구축,
  TWR·XIRR은 4단계 이후 범위다.

## 방금 완료한 수정 (2026-08-05 투자 기능 2단계)

- **신규자금 배분** — `action-engine.js`가 국내·해외·현금·수동 자산군의
  최소·목표·최대 밴드 안에서 최소 부족 → 목표 부족 → 최대 여유 순으로 일회성·월
  정기 신규자금을 원 단위 배분한다. 총액 또는 제약을 충족하지 못하면 부분안을
  만들지 않고 이유를 표시한다. 신규자금은 1원 단위 정수만 허용하고 시장 자산의
  평가금액이 누락되면 불완전 총액으로 계산하지 않는다. 결과는 특정 종목 주문 지시가
  아닌 자산군별 검토 예산이며 가격·수수료·종목 선택을 반영하지 않는다.
- **실질노출·위험 지도** — 자산 상세에 업종·국가·통화·금리·듀레이션·고객·AI
  가치사슬 태그를 추가했다. 같은 시장 티커의 여러 계좌는 공유 프로필과 하나의
  경제적 포지션을 사용한다. 태그에는 포지션 전체 평가금액을 표시하고, 중복 가능한
  비가산 값임을 안내한다. 코어 최소, 위성·AI 구조적 성장·사이클 최대 위험예산과
  태그 누락·오래된 검토·평가 누락 경고를 함께 표시한다.
- **데이터 호환성** — 스키마를 v4로 올리고 `policyProfile.allocationBands`,
  `policyProfile.riskBudgets`, `contributionPlan`, `decisionProfiles.riskTags`를 로컬,
  클라우드, 내보내기·가져오기와 충돌 fingerprint에 포함했다. 버전 없음·v1~v3은
  자동 이전하고 미래 버전 쓰기 차단은 유지한다. 계산 결과는 저장하지 않고 입력과
  정책만 저장한다.
- **검증** — 배분·위험 엔진과 앱 통합 테스트, 기존 의사결정·가격·심볼·클라우드·
  충돌·데이터·Python 가격 품질 테스트를 통과했다. OpenJDK 21을 명시한 Firestore
  Rules 에뮬레이터도 통과했다. Chrome 실화면은 1440/1280/390/430px에서 가로
  오버플로·중복 ID·브라우저 오류가 없고 모바일 제어가 44px 이상임을 확인했다.
  `npm audit --audit-level=high`는 high 이상 0건으로 성공했으며 Firebase CLI
  전이 의존성의 moderate 5건은 강제 하향 설치 없이는 해소되지 않아 남겼다.
- **배포 상태와 다음 작업** — 커밋·푸시·운영 배포는 하지 않았다. 다음 작업은
  `docs/INVESTMENT_FEATURE_TODO.md`의 3단계 거래·현금흐름 원장이다. ETF 구성종목
  자동 투시와 태그별 부분 노출률은 5단계 범위다.

## 방금 완료한 수정 (2026-08-05 투자 기능 1단계)

- **의사결정 모델** — 보유 행 `assetId`, 시장·티커 기반 `instrumentKey`, 공유 판단
  프로필 `subjectKey`, 관심종목 `watchlistItemId`와 향후 원장 `eventId`의 경계를
  분리했다. 같은 시장·티커를 여러 계좌에서 보유하면 하나의 판단 프로필을 공유하고,
  CASH·MANUAL 자산은 개별 자산 ID를 유지한다.
- **데이터 호환성** — 스키마를 v3로 올리고 `decisionProfiles`와 `watchlist`를 로컬,
  클라우드, 가져오기·내보내기, 충돌 fingerprint에 포함했다. v2 자산에 포함된 기존
  의사결정 별칭도 공유 프로필로 자동 이전한다. 동일 종목의 계좌별 기존 판단이
  다르면 모든 원본을 `migrationConflicts`에 보존하고 상세에서 비교하게 한다. v3를
  모르는 구버전 클라이언트와 현재 앱보다 새로운 로컬·원격 스키마는 자동 pull·push를
  중단해 새 컬렉션이나 원본을 조용히 지우지 않는다. 자산 티커를 기존 판단이 있는
  종목으로 변경해도, 이전 판단의 마지막 참조가 사라질 때는 대상 프로필의 비교
  원본으로 보존한다. 다른 계좌가 이전 종목을 계속 보유하면 양쪽 판단은 섞지 않는다.
- **화면과 행동** — 자산 상세에 역할·가설·기대수익 원천·KPI·촉매·무효화·감속
  조건·검토일을 추가했다. 검토기한 초과 항목은 대시보드 최우선 할 일에서 정확한
  자산 판단 폼으로 이동한다. 긴 폼의 미저장 변경은 닫기·다른 작업 전 확인하며,
  저장 후 스크롤·포커스와 드로어 내부 상태 알림을 보존한다.
- **관심종목과 집중도** — 관심종목은 총자산·집중도에서 제외한다. 결정론적
  `decision-engine.js`가 계좌별 동일 종목을 합산해 Top 1, Top 5, HHI, 유효 포지션
  수와 입력 품질 경고를 계산한다. 이미 보유한 종목의 신규 관심종목 등록은 공유
  판단을 실수로 덮지 않도록 차단하고, 전량매도 뒤 남은 판단과 다시 연결할 때는
  기존 내용을 불러올지 선택하게 한다. 새 초안을 유지하면 기존 판단을 나란히
  보여주고 재저장 전까지 어느 쪽도 잃지 않는다. TWR·XIRR·ETF 투시·AI 결론은
  1단계 범위에 포함하지 않았다.
- **검증** — 의사결정 엔진·앱 통합·v2→v3 마이그레이션·클라우드·XSS·중복 티커·
  검토 완료·미저장 이탈 방지 테스트를 통과했다. 기존 전체 JS/Python 테스트와
  Firestore Rules 에뮬레이터 테스트도 통과했고, Chrome 실화면을
  1440/1280/390/430px에서 확인해 가로 오버플로와 런타임 오류가 없었다.
- **배포 상태** — 커밋·푸시·운영 배포는 하지 않았다. 다음 작업은
  `docs/INVESTMENT_FEATURE_TODO.md`의 2단계 신규자금 배분과 수동 실질노출·위험
  태그다.

## 반드시 지킬 제약
- 기존 사용자 데이터·Firestore 사용자별 분리(`storageKeyForUser`) 구조를 깨지 않는다.
- prices.json 기반 KRX/US 평가, CASH/MANUAL 수동평가(amount) 모델을 유지한다.
- Alpha Vantage·환율 수동입력·대량등록은 재추가하지 않는다.
- React/Tailwind 대전환은 단계적 검토 후. 변경은 작은 단위로.
- 수정 후 `npm run check:js` + `npm run test:prices` (가능하면 `npm test`) 실행. `npm test`의 firestore `PERMISSION_DENIED` 로그는 규칙 검증의 정상 출력.

## 방금 완료한 수정 (2026-07-30 안정화 1~5단계)

- **운영 기준선** — 운영 `main`과 대규모 초안 PR #6을 분리해 점검했다. PR #6은
  백엔드 재배포·인증 E2E·보안 검증 전까지 별도로 유지한다.
- **정확성** — 은퇴 프리셋 즉시 저장·재계산, 불완전 가격 스냅샷 차단, US 손익의
  환차손익 제외 표기, 자산·목표 비중·은퇴 입력 범위 검증을 추가했다.
- **데이터 내구성** — `schemaVersion: 2`, compact snapshot, legacy 마이그레이션,
  15MB 가져오기 구조·개수 검증, 교체 전 자동 백업, 저장 실패 노출, 900KB
  클라우드 한도와 revision 충돌 방어를 추가했다. 가져온 데이터를 로컬에 쓰지
  못하면 성공 표시 없이 기존 화면 상태로 되돌린다.
- **동기화 충돌 UX** — 커스텀 대화상자에서 클라우드 가져오기·이 기기 데이터
  올리기·나중에 결정하기를 선택한다. 앞의 두 경로는 로컬 JSON 백업이 성공해야
  진행하고, 나중에 결정한 동안에는 자동 클라우드 쓰기를 멈춘다.
- **가격·배포** — 가격 품질 게이트(7일 이내 KRX 유효 가격 3,000개,
  USD/KRW 범위·실거래일, `tickers.json` US 성공률), 원자적 생성, 재사용 실패 시
  배포 중단을 추가했다. 비신뢰 공유 가격 요청은 앱·생성기에서 제거하고
  `priceRequests/**`를 Rules에서 전면 차단했다.
  `prices.json`과 minified `symbols.json`을 분리해 초기 파일은 운영 데이터 기준
  약 3.18MB→0.76MB로 줄이고 심볼은 자산 입력 때 한 번만 지연 로딩한다.
- **보안·CI** — Firestore 경로를 명시적으로 제한하고 Rules 에뮬레이터 테스트,
  데이터·충돌·심볼 테스트, high 이상 의존성 감사, 최소 Actions 권한, Node 22,
  Dependabot을 CI에 포함했다.
- **접근성·모바일** — 내비·투자기록 roving tabindex, 드로어 포커스 트랩·복귀,
  표 caption/scope, 차트 대체 설명, 모바일 목표 패널 전환, 포트폴리오 분석 접기,
  44px 터치 대상, safe area, 숨김 상태에서 backing store가 커지지 않는 DPR 대응
  히스토리 차트를 반영했다.
- **검증** — JS·Python·Firestore 전체 테스트와 `npm audit --audit-level=high`,
  YAML 파싱, `git diff --check`를 통과했다. Chrome 실화면은 1440/1280/390/430px와
  충돌 대화상자를 확인했고 모든 기준 폭에서 가로 오버플로가 없었다.
- **남은 외부 설정** — 연결된 GitHub 도구가 저장소 ruleset/branch protection
  쓰기 API를 제공하지 않고 로컬 `gh` 인증도 유효하지 않아 `main` required check
  설정은 적용하지 못했다. 로컬 Firebase CLI에도 인증 계정이 없어 강화한 Rules의
  운영 배포는 남아 있다. 코드상 PR·`main` 배포 게이트는 동일한 `test` job이다.

## 방금 완료한 수정 (디자인 3차: 색·크기 토큰 일원화, 커밋 8682441·ed7b402, dev 미푸시)
- **색상 (8682441)** — styles.css의 hex 42곳(20종)을 전부 토큰 참조로 치환, 잔여 hex 0. 흰색 계열 7종→surface 토큰 수렴. 토큰 신설: `--up-200`(#a7f3d0)·`--down-200`(#fecaca)·`--warn-200`(#fde68a)·`--warn-800`(#92400e). 근사 치환(±색조 미세): #fed7aa→warn-200, #f8fbff류→surface-2, #eef2f5/#e5edf7→surface-3, #c7d3df→slate-300. rgba/그라디언트는 범위 제외.
- **크기 (ed7b402)** — font-size 98곳 토큰화. 신설 `--fs-caption-sm`(12px), `--fs-h2` 24→20px(방향 B 기준으로 토큰을 현실에 맞춤). 임의 half값(10.5/11.5/12.5/13.5/14.5)과 10px·16px은 최근접 토큰으로 정규화(최대 1px). **잔여**: 22/24/26/30px 통계 숫자 + hero clamp 2곳 — 통계 스케일 토큰은 추후. font-weight 650/750 비표준 2곳, spacing(--space-*) 일원화도 미착수.
- **캐시 주의**: styles.css의 `@import "./assettrail-tokens.css?v=..."`에 버전 쿼리 추가 — 토큰 파일 갱신 시 이 버전도 같이 올려야 함(index.html의 ?v=와 별개). 현재 `20260710-tokens`.
- **검증**: npm test 전체 통과 + 전 화면 재캡처 육안 비교(시각 회귀 없음).

## 방금 완료한 수정 (디자인 2차: P1 + 데스크톱 밀도 1단계, 커밋 53b6b31~615d0dc, dev 미푸시)
- **모바일 상단바 압축 (53b6b31)** — 720px 이하에서 제목 32→24px, 장식 부제(`.topbar-copy`) 숨김, 상태 표시 세로 쌓기→가로 배치, 버튼 42→38px. 상단바 점유 약 절반으로.
- **조회 기록 날짜 분리 (45091e7)** — `historyDateParts()`로 날짜(YYYY. M. D.)와 시간(HH:MM)을 `.history-when`+`small`로 분리. 데스크톱 한 줄, 모바일은 시간 숨김. 3줄 줄바꿈 해소.
- **일지 삭제 톤 다운 + 문구 (8c4e5e7)** — 일지 카드 삭제 버튼 danger→quiet(확인 창 유지). "포트 분석"→"포트폴리오 분석". 도넛 라벨은 `regionLabel()`(app.js ~1232)이 소스 — "기타"→"현금·수동". **주의: `REGION_LABELS.OTHER`(일지 지역 구분)는 별개라 "기타" 유지.**
- **데스크톱 밀도 1단계 (615d0dc)** — 방향 B 적용: 패널 24→20, 여정카드 18→16, 메트릭 22→18, 히어로 26/28→22/24, h2 23→20px, 표 셀 15/16→12/14. 핵심 숫자(hero-total 등) 크기 유지. 캐시버스터 `20260710-design2`.
- **검증**: 단계별 check:js+관련 테스트, 최종 `npm test` 전체 통과. CDP 헤드리스 재캡처(모바일 대시보드 3,922→3,622px, 데스크톱 자산 표 밀도 확인).
- **다음 라운드 후보(P2)**: 토큰 일원화(하드코딩 색 61개·크기 20종), 접근성 패스(label for·필수 표시·인라인 오류·scope), 파비콘, alert→토스트, 모바일 포트폴리오 도넛 밀도.

## 방금 완료한 수정 (디자인 1차: 모바일 P0 + 결정 2건, 커밋 fb34ba4~449a70c, dev 미푸시)
- **디자인 방향 결정(사용자)**: B(데이터 밀도형) 채택, 다크모드 보류, 가격 상태 줄은 정상 시 회색 유지, 설정은 내비 탭으로.
- **모바일 자산 카드 압축 (fb34ba4)** — `renderAssetCard` 재구성: 값 없는 항목(티커/수량/손익)과 비활성 잠금 버튼 제거, 손익을 평가금액 옆 인라인(`.asset-card-gain`), 메타는 칩 flex, 버튼 4개 가로 1줄(flex). 카드 gap 14→10, padding 16→14. 자산 화면 전체 높이 6,482→4,446px.
- **모바일 조회 기록 표 (d56922f + 449a70c)** — 720px 이하에서 직전 대비·메모 열 숨김(nth-child 3·5), 글자 12.5px. **주의: 전역 `table { min-width: 1120px }`(styles.css ~1077)가 모든 표를 밀어내는 원인이었음** — `.history-table table { min-width: 0 }`으로 해제해야 열이 보임. 남은 다듬기: 날짜가 3줄로 줄바꿈됨(시간 부분을 span으로 분리해 모바일에서 숨기면 해결).
- **빈 상태 목표 모듈 (3df39c8)** — `retirementConfigured()`(기본값과 숫자 비교)가 false면 goal-card에 `.goal-unset` 클래스 + 안내 문구(`#dashboardGoalGuide`) 표시, 진행률·남은 금액 숨김. 기본값과 동일하게 입력한 사용자는 미입력으로 간주되는 한계 있음.
- **설정 탭 추가 (d52866a)** — `.app-nav`에 6번째 버튼(data-nav-view="SETTINGS"). `els.appNavButtons`가 `[data-nav-view]` 전체 수집이라 자동 배선. 상단 톱니는 지름길로 유지.
- **가격 상태 줄 회색화 (c7f5e1d)** — `renderOpsStatus`에 has-issues 판정(오류>0, 가격표/환율 3일 초과, 누락) 추가, `.ops-status` 기본 회색 + `.has-issues`만 앰버. 캐시버스터 `20260710-mobile`.
- **검증**: 단계별 check:js+test:prices, 최종 `npm test` 전체 통과. CDP 헤드리스(390px 모바일 에뮬레이션 + 시드 데이터)로 자산·목표·대시보드 빈 상태 재캡처 육안 확인.
- **디자인 문서**: 전체 진단(P0~P2, 방향 A/B/C)은 이 세션 대화에 있음. 다음 라운드 후보: 모바일 상단바 압축(P1-1), 일지 삭제 버튼 톤 다운(P1-3), "포트 분석" 문구·도넛 "기타" 라벨(P1-4), 방향 B 밀도를 데스크톱에 확장.

## 방금 완료한 수정 (공식 프롬프트 자산 추가)
- `prompts/`를 공식 프로젝트 자산으로 보고, AssetTrail 내보내기 JSON과 함께 쓰는 프롬프트 2개를 추가.
- `prompts/포트폴리오-리뷰.md`: 자산배분, 집중도, 보유 자산 역할, 투자 행동과 성과 연결, 리밸런싱 우선순위 점검.
- `prompts/은퇴가정-점검.md`: FIRE 관점의 은퇴 시점, 월 지출, 기대수익률, 물가, 인출률, 현금흐름 취약점 점검.
- `prompts/README.md` 목록에 두 프롬프트를 공식 항목으로 추가.
- 검증: `npm run check:js` 통과. 앱 코드 변경이 아니라 전체 테스트는 생략.

## 방금 완료한 수정 (성능·Firestore 비용 최적화 8단계, 커밋 e94de0b~2bb0782, 미푸시)
- **키 입력당 클라우드 저장 버그 수정 (e94de0b)** — `addEventListener("input", render)`로 InputEvent가 `syncCloud` 인자에 들어가 은퇴·목표 비중 입력의 키 입력 1회 = setDoc 1회이던 버그. input→`render(false)`, change→`render()`로 분리.
- **pushCloudData dirty-check (46047ee)** — `dataFingerprint` 비교로 동일 데이터면 setDoc 스킵(`upload` 방향은 강제). `syncPriceRequests`도 티커 목록 비교 스킵. 캐시는 `cloud.lastPushedFingerprint`/`lastSyncedPriceTickers`, 로그인 전환 시 리셋·pull 후 세팅.
- **push debounce 2초 + flush (dce302e)** — `render`의 즉시 push → `scheduleCloudPush()`. `window.assetTrailCloudPushDelayMs`로 테스트 오버라이드(cloud-sync 테스트에 0 설정). visibilitychange(hidden)·pagehide·로그아웃·수동 동기화 직전 `flushCloudPush()`, 계정 전환 시 `cancelCloudPush()`. localStorage `persist()`는 즉시 유지.
- **렌더-저장 분리 (aa3a977)** — `renderRetirement`→`saveRetirementInputs`, `renderRebalanceSummary`→`savePortfolioTargets` 호출 제거, 입력 핸들러에서 명시 호출. `syncAssetsBtn`도 값 변경 후 명시 저장. `currentRetirementScenarioInput`은 state만 읽음.
- **필터/검색 뷰 단위 렌더 (85a2fde)** — 자산 검색·필터 7종→`renderAssets()`, historyRange→`renderHistory()`, realizedYear→`renderRealized()`, journalFilter→`renderJournal()`. persist 불필요(uiState는 저장 대상 아님).
- **지연 렌더링 (dab6ddf)** — `VIEW_RENDERERS` 맵 + `dirtyViews` Set. `render()`는 활성 뷰만 즉시, 나머지는 `setActiveView` 진입 시. 부팅은 `renderAllViews()` 전체 1회. **테스트 계약 변경**: 숨겨진 뷰 DOM 검증엔 해당 뷰 전환 클릭 필요 — 4개 jsdom 테스트에 `[data-nav-view="X"].click()` 추가 + `HTMLElement.prototype.scrollIntoView` 목(jsdom 미구현).
- **Intl 포매터 호이스팅 (e07ff7b)** — `money` 등 10곳의 매 호출 `new Intl.*` → 모듈 상수 10종(KRW_FORMATTER 등).
- **중복 통합 (d307196, ac66c00, 2bb0782)** — `bucketTotals()`+`PORTFOLIO_BUCKETS`(합산 3곳→1곳, 순회 12→1회), 날짜 함수 7종의 검사 로직→`toDate`/`formatWithDateFormatter`, 매도·추가매수 폼 리셋→`resetTradeForm`.
- **검증**: 각 단계마다 관련 테스트 + 최종 `npm test` 전체(7종) 통과. 브라우저 육안 검증(1440/1280/390/430)은 미실시 — 다음 확인 권장.
- **스킵**: Phase 9(chartPalette getComputedStyle 캐시) — 지연 렌더링 후 효과 미미로 계획대로 생략.
- **커밋 분리 주의**: 이번 8커밋은 `app.js`+`tests/`만. 기존 미커밋 변경(AGENTS.md·CLAUDE.md·이 문서·prompts/)은 의도적으로 미포함, 푸시도 안 함.

## 방금 완료한 수정 (UI/UX 다듬기 5건, 커밋 4ae7cd2 배포됨)
- **뷰별 상단 제목/부제** — 모든 화면이 "나의 자산 대시보드"로 고정되던 문제. `index.html` H1/부제에 `#pageTitle`/`#pageSubtitle` 부여, `app.js` `VIEW_HEADINGS` 맵 추가 + `setActiveView`에서 갱신. `render()`→`setActiveView` 경로라 초기·딥링크·뒤로가기 모두 반영.
- **히어로 "오늘"→"직전 대비"** — `index.html` `hero-chip-label`. 계산(`renderSummary`, 현재 총액 − 마지막 스냅샷)은 불변, 라벨만 정정(조회 히스토리 표 "직전 대비"와 용어 일치).
- **자산 행/카드 액션 정리** — `renderAssets`(표 행)·`renderAssetCard`에서 수정·삭제 인라인 제거하고 `data-action="detail"` "상세" 버튼으로 통합(상시 노출 빨강 삭제 제거). `handleAssetAction`에 `detail`→`openAssetDetail` 분기 추가(상세 드로어에 추가매수·매도·일지·수정·삭제 5액션 이미 존재). 시장자산=추가매수·매도·일지·상세, 현금/수동=일지·상세.
- **포트폴리오 목표 차이 색 분리** — `renderRebalanceSummary` tone을 `positive/negative`(초록/빨강) → `on-target`/`off-target`로. `styles.css` `.composition-value.off-target`(앰버 `--amber`)/`.on-target`(`--muted`) 추가. 부족/초과 모두 앰버라 손익 색(초록/빨강)과 분리. 대시보드 `renderDashboardComposition`은 원래 무색이라 변경 없음.
- **자산 고급필터 접기** — `index.html` `ledger-toolbar`를 검색+`#ledgerFilterToggle`("필터")+카운트 / `#ledgerAdvancedFilters`(유형·계좌·상태·손익·정렬 5 selects, `hidden`)로 분리. `styles.css` `.ledger-toolbar` 3칸 그리드 + `.ledger-advanced`(auto-fit) + `.filter-toggle`(펼침/적용 시 파란 강조), 중간폭 그리드 오버라이드(1100/900)에서 `.ledger-toolbar` 제외, 모바일(720) flex-wrap + `.ledger-advanced` 2칸. `app.js` els 2개 + 토글 핸들러(hidden/aria-expanded) + `updateLedgerFilterIndicator`("필터 · N", `renderAssets`에서 호출).
- 캐시버스터 `20260628-journal`→`20260628-uxfix`(`styles.css`, `app.js` 두 곳).
- **검증**: `check:js` + `test:prices`/`test:price-fallback`/`test:cloud`/`test:cloud-prices`/`test:price-requests` 통과. 시드 데모 + 헤드리스 Chrome로 데스크톱 1440 / 모바일 390(CDP `Emulation.setDeviceMetricsOverride`) 재캡처 육안 확인 — 자산(제목·액션·필터 접힘/펼침), 포트폴리오(제목·앰버), 대시보드(직전 대비).
- **실행 못한 검증**: `test:firestore` 생략(Rules·데이터 범위 미변경 + 에뮬레이터/Java 필요). 빈 상태·로그인 후 상태는 시드 데모로만 봐서 별도 미검증.
- **커밋 분리 주의**: 이 커밋은 `app.js`/`index.html`/`styles.css`만. 작업 중 `deploy-pages.yml`·`AGENTS.md`·`CLAUDE.md`·`tests/app-cloud-prices`·`tests/app-cloud-sync`·`tests/app-prices`·`prompts/`가 다른 손(동시 도구/이전 세션)으로 미커밋 변경되어 있었고, 의도적으로 미포함.

## 방금 완료한 수정 (투자기록 개편 + 대시보드 박스 넘침, 커밋 7e89616 배포됨)
- **매매일지 카드 개편** — 좌측 색 띠 제거(`.journal-card.review/.done` border-left 규칙 삭제, padding 16px 18px). 상태 배지를 `.journal-badge.status` 단일 → `.status-open`(파랑)/`.status-review`(주황)/`.status-done`(초록)로 분리. `renderJournal`이 `status-${status.toLowerCase()}` 클래스 출력. 매수/매도 배지는 중립(`--surface-3`). 이유·리스크·복기는 `<p><strong>` → `.journal-note > .journal-note-label + p`(키커+본문, 3줄 clamp). 빈 상태는 `.empty-state`(아이콘+안내+작성 유도)로 교체.
- **실현손익 표 11→5열 통합** — `index.html` thead 5개(매도일·종목 / 수량·매도가 / 매도금액 / 실현손익 / 일지), `emptyRealizedTemplate` colspan 11→5. `renderRealizedRows`가 5 `<td>` 출력(종목+`.realized-sub`로 날짜·티커·계좌 묶음, 실현손익 ▲/▼ 부호·색). `styles.css` 끝에 `.journal-note*`/`.realized-sub`/`.realized-date`/`.realized-account`/`.realized-table table{min-width:640px}` 추가.
- **대시보드 "최근 기록" 박스 넘침 해결** — `.dashboard-module`(그리드 아이템이자 그리드 컨테이너)에 `min-width:0`+`grid-template-columns:minmax(0,1fr)`, `.recent-record-list`에 `grid-template-columns:minmax(0,1fr)` 추가. 암시적 auto 트랙이 max-content로 부풀어 텍스트 ellipsis가 안 먹던 문제 해결. 1440px moduleScrollW 526≤528, 390px 가로 스크롤 없음 실측.
- 검증: `npm run check:js` 통과. 프리뷰(1440/390)에서 일지 카드·실현 표 헤더(5열)·최근 기록 클리핑 확인. 배포 성공 후 작업 파일 `app1.js`/`index1.html`/`styles1.css` 삭제. 캐시버스터 `20260628-journal`.

## 방금 완료한 수정 (P0, `app.js`)
1. **대시보드 "최근 투자 기록" 카드가 항상 "자산"으로 표시** — `recentEntry.assetName`/`recentTrade.assetName` → `name`(저장 객체의 실제 필드). app.js 1251/1254. 화면으로 `매수 · 삼성전자` 정상 표시 확인.
2. **자산 화면에서 "일지" 클릭 시 무반응** — `handleAssetAction`의 journal 분기에 `setActiveView("JOURNAL", { scroll: true })` 추가. 숨겨진 JOURNAL 섹션에 폼이 열리던 문제 해결. app.js ~3135.

## 완료한 수정 (P1-3, `app.js`)
- **뷰 상태 URL/History 연동** — 해시 기반 라우팅 도입(GitHub Pages 정적 호스팅이라 path pushState는 새로고침 404 → 해시 선택). `viewHash()`/`viewFromHash()` 헬퍼(app.js ~54), `setActiveView`에 `updateHash` 옵션(같은 뷰면 중복 항목 X, `render()`의 호출은 히스토리 미오염), 유저 네비 2곳에 `updateHash:true`, 부트스트랩에서 해시→activeView 복원 + `replaceState` + `popstate`/`hashchange` 리스너. 검증: 최초 `#dashboard`, 네비 클릭 시 해시/히스토리 갱신, 뒤로가기 복귀, 딥링크 새로고침 복원, 잘못된 해시는 대시보드 폴백. 헤드리스 실측 통과. (커밋 d8c8ffa, 배포됨)

## 완료한 수정 (P1-2)
- **토픽바 과밀 → 운영 액션을 설정으로 실제 이동** — 토픽바는 가격/클라우드 상태 표시 + Login/Logout만 남기고, 가격갱신(`priceRefreshBtn` "최신 가격 확인")·동기화(`cloudSyncBtn` "지금 동기화", 로그인 시 노출)·내보내기(`exportBtn`)·가져오기(`importInput`/import-label)를 설정 패널의 클라우드/가격표/데이터 카드 안 **실제 컨트롤**로 이동. 기존 설정의 프록시 버튼(중복) 제거 + `app.js`의 죽은 `data-focus-control`/`data-trigger-control` 핸들러 삭제. 핸들러가 ID로 바인딩(`els.X = querySelector("#X")`)이라 DOM 이동해도 배선 유지. `styles.css` `.import-label` 스코프를 토픽바 한정에서 전역으로 일반화. 검증: 1440/390 헤드리스 — 토픽바 슬림화, 설정 3카드(로컬 저장/가격표/백업과 복원)에 컨트롤 정상 렌더. `check:js`/`test:prices`/`npm test` 통과.

## 완료한 수정 (P1-1)
- **데스크톱 대시보드 밀도** — 여정카드4 아래에 2모듈 행(`.dashboard-modules`, 3fr 2fr) 추가. 좌측 **포트폴리오 비중 가로막대**(국내/해외/현금/수동: 현재% 막대 + 목표 위치 마커 + "목표 초과/부족 N%p" 라벨, `renderDashboardComposition` app.js ~1281), 우측 **최근 기록 리스트**(매매일지+실현매도 병합·날짜 내림차순 최대 5건, `renderDashboardRecentList`). `index.html` dashboard-panel에 마크업, `styles.css`에 `.dashboard-modules`/`.composition-*`/`.recent-record-list` 추가(720px에서 1열로 collapse). 1440/390 헤드리스 + 빈 상태 검증 통과.

베이스라인: `check:js` / `test:prices` / `npm test` 모두 통과(exit 0).

## 완료한 정리 (AI 작업 구조)
- **AI 작업 문서 구조 개편** — `AGENTS.md`, `CLAUDE.md`, `docs/ARCHITECTURE.md`, `docs/TESTING.md`, `docs/DESIGN_REVIEW_GUIDE.md` 추가. 기존 상세 문서는 `docs/archive/`로 이동. 세션 요약 규칙과 첫 기록은 `docs/sessions/2026-06-27-ai-folder-reorg.md`에 추가. 문서 본문은 한국어 중심으로 정리. 검증: 오래된 활성 문서 경로 참조 없음, `npm run check:js` 통과.

## 이어서 할 일 (우선순위)

### P1
- ~~**데스크톱 대시보드 밀도**~~ — 완료(위 "완료한 수정 P1-1" 참고).
- ~~**토픽바 과밀 → 설정으로 실제 이동**~~ — 완료(위 "완료한 수정 P1-2" 참고).
- ~~**뷰 상태 URL/History 연동**~~ — 완료(위 "완료한 수정 P1-3" 참고).

### P2
- ~~카드 radius 토큰 통일~~ — 완료. `--radius-xl: 28px` 추가, 토픽바는 xl(28)로 위계 유지, 나머지 주요 카드(app-nav 20→24, journey/settings 22→24, metric/panel + 24px 카드 9종)는 `--radius-lg`(24)로 통일. 모바일 오버라이드도 토큰화(app-nav 도킹 상단 라운드 lg, topbar lg, journey md). `styles.css` :root + 각 카드.
- ~~히스토리 차트 디자인 토큰화~~ — 완료. `app.js`에 `CHART_FONT`(Pretendard 스택)·`chartPalette()`(--line/--muted/--slate/--green/--red를 `getComputedStyle`으로 읽음)·`hexToRgba()` 헬퍼 추가. drawChart/drawXAxisLabels/drawChartBadge의 하드코딩 `#dbe2dc`/`#65716a`/`#657386`/`rgba(101,113,106,*)`/`#44524a`/녹·적 라인색·`Segoe UI` 폰트를 전부 토큰 기반으로 교체. 시드 스냅샷 12건으로 1280 헤드리스 렌더 검증.
- ~~뷰 전환 접근성 보완~~ — 완료. `setActiveView`: 비활성 네비는 `aria-current="false"` 대신 속성 제거(활성만 `page`). 사용자 네비게이션(네비 클릭/일지 분기/popstate/hashchange)에 `focus:true` 추가 → 활성 뷰의 첫 섹션·헤딩(`h1/h2/h3` 폴백은 섹션)에 `tabindex=-1` 부여 후 `focus({preventScroll:true})`로 포커스 이동, `#viewAnnounce`(`role=status`/`aria-live=polite`, sr-only)로 "{뷰명} 화면" 안내. `render()`의 호출(1222)은 `focus` 미설정이라 매 렌더 포커스 가로채기 없음. `styles.css`에 프로그래매틱 포커스 아웃라인 제거 규칙 + `VIEW_LABELS` 맵 추가. 헤드리스로 aria-current/포커스/announce/뒤로가기 검증.
- ~~비-자산 뷰 빈 `.workspace` 죽은 여백~~ — 완료. `.workspace`는 ASSETS 패널만 감싸는 단일 래퍼인데 `display:grid`라 안쪽 패널만 `hidden`되면 래퍼의 `margin-bottom:20px`가 남았음. `data-app-section="ASSETS"`를 안쪽 `.panel.ledger-panel` → `.workspace` 래퍼로 이동해, 비-자산 뷰에서 전역 `[hidden]{display:none!important}`로 래퍼째 제거. 포커스 타깃은 래퍼 하위 `자산 원장` h2를 그대로 탐색. `index.html` ~124.
- ~~포트폴리오 목표 비중 막대화~~ — 완료(사용자 결정: 목표 비교만 막대로, 도넛 4개는 유지). 검토 결론: PORTFOLIO 도넛 4개는 계좌 분류/계좌별/상품 유형/국내·해외의 **다차원 분석**이라 막대로 통째 교체하면 정보 손실. 문서 권고 "가로 막대+목표 대비 차이"는 목표-실제 비교에 해당하므로, 목표 입력 아래 `renderRebalanceSummary`를 대시보드와 동일한 `.composition-*` 막대(현재%바 + 목표 마커 + 초과/부족 금액 톤 라벨 + "현재%·목표%·평가액" 메타)로 전환. 도넛 4종은 그대로. dead `.rebalance-row` CSS 제거(`.sensitivity-item`와 분리), `.rebalance-summary` gap 14px. 임시 prices.json + 4버킷 시드로 1280 헤드리스 검증(국내 초과/해외 부족 등 톤·마커·너비 확인).

### 시각 부채 (다음에 정리)
- "포트 분석" → "포트폴리오 분석" 카피(`index.html` PORTFOLIO 패널 h2).
- 자산 화면 알림 배너 2개(US 가격 대기 + 가격표 상태)를 한 줄 상태바로 통합.
- 모바일 목표 화면 조회 히스토리 표: 값 열(총자산·직전 대비·변동률)이 가로 스크롤 뒤로 숨어 날짜만 먼저 보임.
- 모바일 자산 카드 길이 압축(종목당 카드가 길어 9종목 리스트가 매우 김).

### 디자인 검토 방식 (Figma 금지)
시드 데이터 + Chrome 헤드리스 스크린샷으로 PC(1440/1280)/모바일(390/430) 실화면 검토. 큰 변경 전엔 정적 preview HTML로 먼저 시안.

**모바일 폭 함정**: 헤드리스 `--window-size 390 ...`은 폭을 **500px로 강제 레이아웃한 뒤 390으로 잘라** 캡처한다 → 가짜 우측 클리핑·"하단 내비 탭 누락"처럼 보인다. 진짜 모바일 폭은 CDP `Emulation.setDeviceMetricsOverride({width:390, mobile:true, deviceScaleFactor:2})` + `Page.captureScreenshot({captureBeyondViewport:true})`로 봐야 정확하다.
