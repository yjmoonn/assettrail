# 외부 프로젝트 스테이징 기능 통합 검증

## 실행

저장소 루트에서 Node.js, Chromium, Java 21, Firebase Emulator용 캐시와
`npm ci`, `npm ci --prefix functions`로 설치된 잠금 의존성이 준비되어 있어야 한다.

```sh
CHROMIUM_PATH=/usr/bin/chromium node tests/run-emulator-integration.mjs
```

런처는 임시 디렉터리에 `buildStagingSite()`의 검증 전용 정적 산출물과
`derivePublicRules()`의 외부 사용자 규칙, 현재 Functions 코드를 준비한다.
`demo-assettrail-public-e2e` 프로젝트의 Auth·Firestore·Functions 에뮬레이터를
각각 별도 루프백 포트로 시작한다. 현재 개인용 프로젝트의 Firebase 설정,
인증 계정, 금융정보, 배포 산출물은 사용하지 않는다. 관련 없는 가격 갱신 함수의
설정에는 임시 더미 값만 넣으며 함수를 호출하거나 외부 가격·GitHub API에
요청하지 않는다. 실행 종료 시 에뮬레이터와 임시 디렉터리를 정리한다.

`app-firebase-emulator.test.mjs`는 격리 Chromium으로 스테이징 파일과 실제 vendored
Firebase Web SDK를 불러온다. 테스트 HTTP 응답에서만 CSP의 네트워크 허용 범위를
임시 에뮬레이터 주소로 변경하고 SDK 에뮬레이터 연결을 주입한다. 실제 Google OAuth
팝업 대신 테스트 계정의 이메일/비밀번호 SDK 로그인 및 재인증을 사용한다. 브라우저
네트워크 요청은 이 테스트의 루프백 HTTP 출처만 허용한다. 실제 운영 CSP/Hosting
헤더의 검증은 별도 검사에서 다룬다.

## 검증하는 정상 사용 흐름

- 외부 프로젝트용 PILOT 설정과 합성 가입 계정 두 명을 로컬 에뮬레이터에 준비한다.
- 로그인 후 UI에서 합성 현금자산을 추가하고 원장 이벤트와 조회 히스토리를 저장한다.
- 로컬 Firestore에 저장된 자산·원장·히스토리를 확인하고 일반 로그아웃 후 로컬 사본이
  유지되는지 검증한다.
- 캐시 없는 별도 브라우저 context에서 다시 로그인해 백업 없는 클라우드 복원,
  조회 이력과 로컬 IndexedDB 활성 히스토리를 확인한다.
- 명시적 계정 삭제 동의, 동일 계정 재인증, 실제 ID 토큰을 사용하는 Functions
  callable 호출을 통해 서버 계정 삭제와 현재 context의 데이터 정리를 검증한다.
- 삭제 계정의 주 데이터·원장 이벤트·조회 히스토리·가입정보·Auth 계정 및 현재
  기기 범위의 localStorage/IndexedDB가 지워졌는지 확인한다. 다른 합성 계정의
  데이터, 히스토리, 가입정보 및 Auth 계정은 보존된다.

## 결과와 한계

2026-12-08, Firebase Web SDK 12.19.0, Java 21, Chromium, 실제 Auth·Firestore·Functions
에뮬레이터의 PILOT 정상 흐름 및 스테이징 산출물 기반 재실행을 **종료 코드 0**으로
통과했다. Functions 에뮬레이터는 소스에서 요구한 Node.js 22 대신 검사 환경의
Node.js 24를 사용한다는 경고를 출력했다. 따라서 운영 Node.js 22 실환경 호환성,
Google OAuth 동의·리디렉션, 실제 배포의 IAM·App Check·백업/TTL, 가격 공급자와
Hosting 응답 헤더의 호환성을 보장하지 않는다. 운영 서비스에 대한 요청·변경,
침투 테스트 또는 실제 사용자 자료는 사용하지 않았다. 외부 공개 전 체크리스트의
운영 환경 확인 및 승인 절차가 별도로 필요하다.
