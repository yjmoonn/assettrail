# 독립 Firebase Hosting 검증 구성 (외부 공개 전)

이 구성을 만드는 것만으로 외부 공개나 배포를 승인하지 않는다. 현재 개인용 GitHub Pages 주소, 기존 Firebase 프로젝트와 데이터, 기본 클라이언트 구성과 Pages 배포 절차는 유지한다. 외부 사용자 서비스는 **별도 Firebase 프로젝트와 전용 HTTPS 출처**에서 먼저 합성 데이터로 검증한다. 개인용 프로젝트의 UID, 서비스 계정, 토큰, 백업, 투자 기록 또는 운영 데이터는 가져오지 않는다.

## 1. 실수로 개인용 프로젝트에 배포하지 않기

- 저장소 루트 `firebase.json`의 기본 Hosting은 미연결 대상 `assettrail-isolated-disabled`, 없는 생성물 디렉터리 `dist/hosting-disabled`로 의도적으로 비활성화한다. 전체 저장소를 공개 디렉터리로 지정하지 않는다. 기존 Functions 및 Firestore 설정은 유지한다.
- 이 작업에서는 루트의 `.firebaserc`를 수정하지 않는다. 루트에서 `firebase deploy`를 실행하거나 기본 프로젝트를 외부 사용자용 프로젝트로 전환하지 않는다.
- 아래 빌더는 별도 출력 경로에 Hosting 전용 `firebase.hosting.json`과 `public/`을 생성할 뿐이다. 실제 Firebase 설정 변경, 인증, Rules·Functions 배포, 운영 데이터 읽기·쓰기 또는 실제 가격 데이터 생성은 수행하지 않는다.
- 생성물의 파일 목록은 GitHub Pages의 `STATIC_SITE_FILES` 허용 목록과 동일해야 한다. 개인용 `firebase-config.js`, 운영 가격 파일은 복사하지 않고 새 검증용 파일로 만든다. 소스, 문서, 테스트, Firebase 규칙, 배포 설정, 백업, 비밀값 등을 웹 루트에 복사하지 않는다.

## 2. 로컬에서 합성 검증용 사이트 만들기

의존성은 이 저장소에 이미 설치된 잠금 버전을 사용한다. 출력 디렉터리는 새 경로를 지정한다. 기존 생성물을 덮어쓰거나 자동 삭제하지 않는다.

```sh
node scripts/prepare_static_site.mjs --synthetic --output dist/hosting-local-test
cd dist/hosting-local-test
../../node_modules/.bin/firebase emulators:start --only hosting \
  --project demo-assettrail-hosting --config firebase.hosting.json
```

위 예시는 `demo-assettrail-hosting`이라는 가상 프로젝트, 루프백 Hosting Emulator만을 대상으로 한다. 클라이언트 Firebase 인증을 비워 로컬 기록 모드로만 동작시키며 외부 네트워크 연결을 CSP에서 허용하지 않는다. 가격·환율·종목은 명확히 표시된 가상 fixture이다. 실제 개인정보나 금융정보를 입력하지 않는다.

자동 검증:

```sh
node tests/hosting-static.test.mjs
node tests/hosting-emulator.test.mjs
```

첫 테스트는 산출물 목록, 별도 프로젝트 검증, 파일 제외, header 구성과 기본 Hosting 비활성화를 확인한다. 두 번째는 임시 디렉터리·가상 프로젝트·임의 루프백 포트에서 실제 Firebase Hosting Emulator를 실행해 루트, HTML, 개인정보 안내, 설정 JS, 가격 fixture, 로컬 폰트·Firebase SDK의 HTTP 응답과 보안 헤더 적용을 확인한다. 실계정 인증을 실행하지 않으며 검증이 끝나면 에뮬레이터를 종료한다.

## 3. 별도 프로젝트에서 실제 OAuth 검증을 준비하는 절차

프로젝트 관리 권한 및 별도 환경 확인을 완료한 운영자만, 독립 외부 프로젝트의 웹 앱에서 발급된 **공개 브라우저용 Firebase 설정 JSON**을 사용한다. 서비스 계정 JSON, 관리자 자격증명 또는 GitHub 토큰을 입력하지 않는다. 필요한 값은 `apiKey`, `authDomain`, `projectId`, `appId`이며 일반 웹 설정의 `messagingSenderId`, `storageBucket`, `measurementId`도 입력으로 인식하되 앱에서 사용하지 않는 필드는 산출물에 포함하지 않는다. 별도 프로젝트에 App Check를 등록한 검증용 빌드에서는 공개 reCAPTCHA Enterprise 웹 사이트 키인 `appCheckSiteKey`를 추가할 수 있다(영문·숫자·하이픈·밑줄 20~128자). 이 값은 공개 사이트 식별자이며 서버 비밀 키나 App Check debug token을 사용하지 않는다. 개인 프로젝트 ID, 타 프로젝트 인증 도메인 및 알 수 없는 구성 필드는 거부한다.

```sh
node scripts/prepare_static_site.mjs \
  --staging-config /안전한/경로/독립프로젝트-공개웹설정.json \
  --output dist/hosting-staging-test
```

이 모드도 **검증 전용**이다. 합성 가격 fixture만 생성하고 페이지에서 검증 환경임을 표시하며 `noindex, nofollow`를 설정한다. 검색 제외는 접근 제한이 아니며 프로젝트의 실제 소유권과 인증 제공자 상태를 증명하지 않는다. 출력 구성의 `hosting.site`와 명시할 별도 프로젝트가 일치하는지 운영자가 확인해야 한다.

생성물에서 허용되는 애플리케이션 HTTP 연결 대상은 해당 Firebase 프로젝트의 인증 도메인과 Functions 지역 호스트, 필요한 Google/Firebase 서비스, 자기 출처뿐이다. `appCheckSiteKey`를 제공한 경우에만 별도 공개 브라우저 변수와 아래 App Check/reCAPTCHA 경로가 추가된다. 기존 개인 Pages의 가격 파일 경로로 자동 fallback되는 것은 검증 모드에서 허용하지 않는다.

실제 별도 환경을 만들거나 배포하려면 운영 설정과 변경 계획에 대한 별도 승인 및 인증된 관리 수단이 필요하다. 이 문서는 실제 배포를 수행하지 않는다.

### 별도 백엔드와 검증 계정

- 별도 프로젝트용 Rules는 `scripts/prepare_public_rules.mjs`에서 도출하고 검토한다. Hosting 생성 구성에는 Firestore/Functions 배포 항목을 넣지 않는다. 개인용 Rules를 그대로 외부 프로젝트에 배포하지 않는다.
- 초기 외부 프로젝트는 승인된 합성 사용자만 사용하는 제한된 검증 상태로 둔다. 승인되지 않은 사용자 및 설정 누락 상태에서 접근이 거부되는지 확인한다. 실제 사용자 계정 또는 금융 자료가 없는지 확인한다.
- 인증 도메인과 Google OAuth 제공자, 브라우저 공개 키의 허용 범위, IAM, Functions 버전·지역, 비용 한도와 경보, 로그와 복구 정책을 확인한다. 개인용 가격 최신화 권한 및 GitHub 토큰을 복사하지 않는다.
- 외부 프로젝트에 등록된 실제 App Check/reCAPTCHA Enterprise 웹 앱과 도메인 제한을 확인하고, 합성 계정의 실제 토큰 발급·정상 요청과 토큰이 없는 요청의 방어를 검증한 후 해당 프로젝트의 운영 강제 적용을 승인한다. 설정 파일의 사이트 키 형식 검사를 실제 프로젝트 등록이나 App Check 통과의 증거로 간주하지 않는다. Google reCAPTCHA 처리 범위와 사용자 안내를 정식 개인정보 처리 안내에 포함한다.
- 별도 프로젝트의 사용자별 동기화, 로그아웃 및 기기 데이터 삭제, 전체 계정 삭제, 충돌 처리, 백업 및 오류 복구를 합성 데이터로 검증한다.

## 4. HTTP 응답 헤더와 Google 로그인

생성된 Hosting config는 실제 정적 페이지의 HTTP 응답에 다음을 적용한다.

| 헤더 | 검증 구성 |
| --- | --- |
| Content-Security-Policy | 페이지별 제한 정책 + `frame-ancestors 'none'` |
| X-Frame-Options | `DENY` |
| X-Content-Type-Options | `nosniff` |
| Referrer-Policy | `no-referrer` |
| Strict-Transport-Security | `max-age=31536000` |
| Cross-Origin-Opener-Policy | `same-origin-allow-popups` |
| Permissions-Policy | 카메라, 마이크, 위치, 결제, USB 기본 거부 |
| Cache-Control | `no-store` |
| X-Robots-Tag | `noindex, nofollow` (검증용) |

메타 CSP와 헤더 정책은 일치하며, meta 태그에서 동작하지 않는 `frame-ancestors`는 실제 HTTP 헤더에서만 추가한다. Firebase SDK 및 폰트는 잠금된 로컬 정적 파일을 사용한다. Google 로그인에 필요한 Google API 스크립트는 별도 프로젝트 인증 모드에서만 허용한다.

`appCheckSiteKey`를 설정한 경우에만 앱 문서 CSP에 아래 경로를 정확히 추가한다. 키를 제공하지 않는 검증 모드 및 스크립트가 없는 개인정보 안내에는 이 권한을 부여하지 않는다.

- `script-src`: `https://www.google.com/recaptcha/`, `https://www.gstatic.com/recaptcha/` (Enterprise 로더 및 위젯 코드)
- `frame-src`: `https://www.google.com/recaptcha/`, `https://recaptcha.google.com/recaptcha/`
- `connect-src`: `https://www.google.com/recaptcha/`, `https://content-firebaseappcheck.googleapis.com/v1/` (잠금 SDK의 토큰 교환 경로)

Hosting Emulator는 가짜 사이트 키를 사용해 이 조건부 응답 헤더와 별도 공개 변수의 전달만 확인한다. 실제 reCAPTCHA 스크립트 호출이나 인증·App Check 토큰 발급은 수행하지 않는다. 독립 HTTPS 검증 환경에서 실제 제공자 흐름과 정책 호환성을 확인하기 전에는 권한 적용 완료로 표시하지 않는다.

Firebase의 예약된 `/__/auth/` 인증 보조 페이지는 자체 iframe 및 팝업 협약이 필요하므로 애플리케이션의 엄격한 문서 헤더를 무조건 적용하는 방식은 피한다. 검토된 정적 파일과 루트 경로에만 정확히 헤더를 매핑한다. 운영 Firebase Hosting의 플랫폼 기본 헤더와 예약 경로의 실제 응답은 운영자가 별도 프로젝트에서 확인할 사항이다.

로컬 HTTP Emulator는 헤더 전달을 검증하지만 TLS/HSTS 처리, OAuth 팝업 및 리디렉션, 실제 Firebase Auth 도메인, Google 제공자 흐름의 성공을 보증하지 않는다. 전용 HTTPS 환경에서 실제 인증 도메인을 승인한 검증 계정으로 정상 로그인·로그아웃·세션 복원 및 최신 Safari/Chromium 등에서의 팝업·리디렉션을 확인한다. 제3자 쿠키 차단에 영향이 있는지 확인하고, 기본적으로 프로젝트와 일치하는 Firebase 인증 출처를 사용한다. 변경 전후 실제 header를 확인하되 운영 서비스 침투 테스트는 하지 않는다. OAuth 때문에 프레임·스크립트 전체 정책을 무조건 완화하지 않는다.

## 5. 출처와 실제 공개 조건

브라우저 데이터 저장소는 웹 출처 단위이고 Firebase 인증·데이터는 프로젝트 단위이다. 독립 외부 프로젝트를 사용하므로 현재 개인 기록의 데이터 이동이 필요하지 않다. 기존 개인 Pages 주소 및 Firebase 데이터는 그대로 둔다. 별도 앱에서 동일 Google 계정으로 로그인하더라도 프로젝트의 별도 사용자 데이터 경계를 유지한다. 실제 개인 기록을 검증 프로젝트나 새 출처에 가져오지 않는다.

외부 공개에는 운영자와 문의처·개인정보 처리 안내의 확정, 보존·파기 및 삭제 검증, 실제 별도 백엔드·비용·OAuth·HTTP 보안 헤더 검증 등 `docs/SECURITY_RELEASE_CHECKLIST.md`와 운영 검증 증거가 필요하다. 공개 조건이 충족된 이후에만 검증 표시와 합성 가격 자료를 별도 승인된 공개용 구성으로 교체한다.

향후 공개용 가격표를 분리할 경우 기존의 공개된 정적 시장 가격 자료인 `https://yjmoonn.github.io/assettrail/prices.json`, `symbols.json` 경로만 명시적으로 허용할 수 있다. 이 자료가 사용자 데이터를 포함하지 않는 공개 자료임을 확인하고, 신선도·출처·가용성을 검증한 뒤 승인된 공개용 빌드에서만 사용한다. 검증 빌더는 이를 자동 허용하지 않는다. 개인용 Firebase 프로젝트로 연결하거나 개인용 금융기록을 공유하지 않는다.

이 검증용 빌더의 실제 공개용 실행 모드는 없다. `--release` 옵션은 거부한다. 별도 `scripts/prepare_public_release.mjs`는 [외부 공개 운영 계획](PUBLIC_RELEASE_PLAN.md)의 같은 커밋·별도 프로젝트·운영 증거·확인된 App Check 사이트 키를 검증한 뒤에만 고정 공개 시장 자료를 읽어 Hosting 전용 산출물을 만든다. 이 명령도 실제 배포하지 않는다. 공개 검증 증거가 완성될 때까지 외부 사용자를 모집하지 않는다.
