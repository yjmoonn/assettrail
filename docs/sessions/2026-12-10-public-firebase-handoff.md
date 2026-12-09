# AssetTrail 외부 프로젝트 운영 검증 인수인계

2026-12-10 KST · 작업 브랜치 `dev-security-p0` · [PR #88](https://github.com/yjmoonn/assettrail/pull/88)

## 목적

기존 개인용 AssetTrail의 데이터와 배포를 보호하면서, 별도 Firebase 프로젝트 `assettrail-public`에서 외부 사용자 공개를 준비한다. 다른 PC에서도 이 문서와 저장소로 작업을 이어갈 수 있다.

## 핵심 결정

- 모든 설정과 검증은 `assettrail-public`에서 수행한다. Spark 무료 요금제를 유지하며 `main` 병합과 개인 운영 환경 변경은 금지한다.
- 실제 사용자 대신 별도 테스트 계정과 합성 자산을 사용한다. 외부 사용자 모집은 전체 계정 삭제를 포함한 공개 조건 검증 이후로 보류한다.
- 정상 App Check 토큰이 있어도 Firestore 접근에는 별도의 서버 측 승인과 데이터 소유자 확인이 필요하다.

## 변경

- `assettrail-public`에 서울(`asia-northeast3`) Standard 기본 Firestore를 생성했다. 활성 규칙은 소스 커밋 `25664d2d301c9db31bb1fe17c975886dd785cdd5`에서 [외부 전용 생성 스크립트](../../scripts/prepare_public_rules.mjs)로 만들었다. 게시 후 콘솔의 전체 본문과 일치함을 확인했다. Windows 체크아웃에서 생성기가 줄바꿈 차이로 거부하면 같은 커밋의 원래 LF 규칙 본문으로 다시 실행한다.
- Google OAuth 지원 주소를 설정하고 Firebase Google 제공자를 활성화했다. 설정에 사용한 임시 OAuth 편집 권한을 회수했다. Hosting 기본 사이트는 준비됐으며 첫 앱 출시는 보류 중이다.
- 결제 계정 연결 없이 reCAPTCHA Enterprise API를 활성화하고, `localhost` 전용 점수 기반 키로 웹앱을 등록했다. Cloud Firestore App Check 강제 적용이 켜져 있다. 실제 Hosting 도메인용 키는 별도로 준비한다.
- 접근 정책은 `PILOT`이며 활성 승인 계정은 없다. 합성 검증 문서와 비활성 승인 문서는 외부 프로젝트에 남아 있다.

## 검증

| 항목 | 확인한 결과 |
| --- | --- |
| Firebase 로그인 | 로컬 검증 앱에서 별도 Google 계정의 실제 로그인, 로그아웃, 새로고침 후 세션 종료를 확인했다. 인증 뒤 Firestore 권한이 없을 때 앱이 데이터 읽기 오류를 로그인 실패로 표시하는 경우가 있다. |
| 저장·복원 | 테스트 계정 한 명만 임시 승인했다. 운영 Firestore에 합성 자산을 저장하고, 앱 저장소가 비어 있는 별도 로컬 출처에서 다시 로그인해 동일한 자산과 금액을 복원했다. |
| App Check | 같은 테스트 계정과 같은 합성 문서를 사용했다. 강제 적용 전 토큰 포함·미포함 요청이 모두 성공했고, 적용 전파 후 정상 App Check 토큰이 있는 요청만 성공했다. 토큰 없는 요청은 `permission-denied`로 차단됐다. |
| 접근 회수 | 테스트 승인 값을 `false`로 설정한 뒤 정상 App Check 토큰이 있어도 다시 조회하면 차단되는 것을 확인했다. 두 검증 앱에서 로그아웃했고 콘솔에서 Spark를 확인했다. |

실제 Hosting 도메인의 App Check, 브라우저 HTTPS 헤더, Firebase Authentication 자체의 App Check 강제 적용, 인증된 두 별도 계정 간 운영 데이터 격리, 전체 계정 삭제, 운영 백업·복구는 미검증이다. 앱 공개 배포와 외부 사용자 모집도 시작하지 않았다.

## 다음 작업

1. 새 PC에서 이 브랜치를 받고 운영 관리자 계정으로 [외부 Firebase 콘솔](https://console.firebase.google.com/project/assettrail-public/overview)에 로그인한다. [Firestore](https://console.firebase.google.com/project/assettrail-public/firestore), [Authentication](https://console.firebase.google.com/project/assettrail-public/authentication/providers), [App Check](https://console.firebase.google.com/project/assettrail-public/appcheck)에서 현재 상태를 확인한다. 로컬 산출물과 로그인 세션은 새 PC에서 재준비한다.
2. [Hosting 검증 절차](../HOSTING_RELEASE.md)에 따라 외부 웹앱의 브라우저용 설정을 콘솔에서 읽고 검증 전용 산출물을 재생성한다. 전용 HTTPS 도메인에 제한된 App Check 키, OAuth 로그인·로그아웃, 실제 HTTPS 보안 헤더, 별도 테스트 계정 두 명의 데이터 격리와 접근 회수를 검증한다. Firebase Authentication App Check는 Identity Platform 요건과 Spark 제한을 먼저 확인한다.
3. [백엔드 계약](../BACKEND_SECURITY_CONTRACT.md)과 [보안 확인표](../SECURITY_RELEASE_CHECKLIST.md)에 따라 전체 계정 삭제, 운영 백업·복원, 보존·파기, 개인정보 문의, 관리자 권한·MFA, 사용량 및 사고 대응을 검증한다. 현재 계약의 Cloud Functions 배포와 Firestore 관리 백업·복원은 결제가 필요한 항목이다. Spark에서 같은 보안 수준과 삭제 범위를 검증할 대안이 마련되기 전까지 해당 출시 조건은 미충족이다.
4. [외부 공개 계획](../PUBLIC_RELEASE_PLAN.md)에 따라 필수 운영 증거를 확보한 후 별도 승인으로 최대 5명 시험 운영을 시작한다. 최소 7일간 운영하고 재검증한 뒤 일반 공개 여부를 검토한다.
