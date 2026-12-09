import { validatePublicReleaseEvidence } from './check_public_release.mjs';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

// This is intentionally only callable after completed operator evidence. The
// source privacy.html is always a draft and is not silently promoted.
export function renderPublicPrivacy(evidence, context) {
  const validation = validatePublicReleaseEvidence(evidence, context);
  if (!validation.ok) throw new Error(`Privacy publication blocked: ${validation.errors.join(', ')}`);
  const e = escapeHtml;
  const { operator, privacy, mode } = evidence;
  const processors = privacy.processors.map((p) => `<li><strong>${e(p.name)}</strong><p>처리 목적: ${e(p.purpose)}<br>처리 정보: ${e(p.data)}<br>처리 지역: ${e(p.processingRegions)}</p></li>`).join('\n');
  return `<!doctype html>
<html lang="ko" data-theme="light">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'">
<meta name="referrer" content="no-referrer">${mode === 'pilot' ? '<meta name="robots" content="noindex, nofollow">' : ''}
<title>개인정보 처리 안내 · AssetTrail</title><link rel="icon" href="assettrail-mark.svg" type="image/svg+xml"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="privacy.css"></head>
<body><main class="privacy-page">
<header class="privacy-header"><a class="privacy-back" href="./index.html#settings">← AssetTrail로 돌아가기</a><div class="privacy-brand"><img src="assettrail-mark.svg" width="28" height="28" alt=""><span>AssetTrail</span></div><h1>개인정보 처리 안내</h1><p class="privacy-intro">운영자: ${e(operator.publicName)} · 시행일: ${e(privacy.effectiveDate)}</p><p>비공개 개인정보 및 보안 문의: <a href="mailto:${e(operator.contactEmail)}">${e(operator.contactEmail)}</a></p></header>
${mode === 'pilot' ? '<aside class="privacy-release-notice"><strong>초대 기반 시험 운영</strong><p>초대받은 사용자만 클라우드 기능을 이용할 수 있습니다.</p></aside>' : ''}
<section class="privacy-section"><h2>1. 처리하는 정보와 목적</h2><ul>
<li>Google 로그인에서 제공하는 사용자 식별자(UID), 이메일과 인증 세션: 본인 확인, 계정별 기록 구분 및 보호.</li>
<li>사용자가 입력한 자산·계좌 별칭·종목·수량·금액·거래·현금흐름·자산 기록·투자 메모·은퇴 가정: 자산 관리, 평가, 복원 및 시뮬레이션.</li>
<li>개인정보를 직접 기입할 필요가 없는 계좌 별칭이나 메모에는 실제 계좌번호, 비밀번호, 주민등록번호 또는 다른 사람의 개인정보를 쓰지 마세요.</li>
<li>CSV/JSON 가져오기 자료는 브라우저에서 처리되며 저장을 선택한 부분은 기록에 포함됩니다.</li>
<li>서비스 오류 및 접속·보안 관련 기록: 장애 대응, 사용량 및 보안 관리. 인증 정보와 금융 원문을 운영 로그에 기록하지 않도록 제한합니다.</li>
<li>Google reCAPTCHA Enterprise를 이용한 App Check: 정상 앱 연결과 악용 방지 확인. 서비스 제공처에서 브라우저·기기·접속 정보 및 인증 관련 쿠키·기술적 신호를 처리할 수 있습니다. 실제 위탁·처리 정보 및 지역은 아래 제공처 내용에 따릅니다.</li>
</ul></section>
<section class="privacy-section"><h2>2. 저장 위치와 외부 서비스</h2><p>로그인하지 않아도 브라우저에 기록이 남을 수 있습니다. 로그인 상태에서는 사용자별 Firestore 저장소와 동기화됩니다. Firestore 위치: ${e(privacy.firestoreRegion)}, 서버 함수 위치: ${e(privacy.functionsRegion)}.</p><p>외부 시장 데이터 조회 시 종목과 조회 날짜가 가격 공급자에게 전달될 수 있지만 계좌명·거래 수량·사용자 이메일은 가격 요청 대상이 아닙니다. 공개 가격표는 사용자 기록과 독립된 자료입니다.</p><ul>${processors}</ul></section>
<section class="privacy-section"><h2>3. 보유·파기 기간과 개인정보 삭제</h2><ul>
<li>계정을 사용하고 있는 동안 클라우드 금융 기록 및 앱 내부 백업을 보관하며 사용자는 기록을 수정하고 내보낼 수 있습니다.</li>
<li>본인 확인 후 계정 삭제를 완료하면 현재 서버에 저장된 본인 금융정보, 앱 내부 백업과 인증 계정이 삭제됩니다. 완료된 계정의 서버 삭제 보호 표식은 24시간 경과 후 만료 대상으로 처리되며, 실패 상태는 안전하게 해결될 때까지 별도로 관리합니다.</li>
<li>운영 복구용 사본 보유기간: ${privacy.serviceBackupDays === 0 ? '별도 운영 사본을 보유하지 않음' : `${privacy.serviceBackupDays}일`}. 삭제 요청 이후에도 해당 기간 동안 복구용 사본이 존재할 수 있으며 만료 정책에 따라 파기합니다.</li>
<li>일반 앱 운영 로그 보유기간: ${privacy.applicationLogDays}일. 서비스 제공자의 필수 보안·감사 기록: ${e(privacy.requiredAuditRetention)}.</li>
<li>기기 저장 정보는 사용자가 삭제하거나 브라우저 저장소가 정리되기 전까지 남을 수 있습니다. 같은 브라우저의 다른 탭과 다른 기기를 확인하고 별도 다운로드, 클립보드, 외부 서비스에 넘긴 자료를 직접 관리하세요.</li>
</ul></section>
<section class="privacy-section"><h2>4. 로그인 및 AI/백업 자료 관리</h2><p>기본 세션 로그인, 신뢰 기기 선택, 15분 유휴 화면 잠금을 지원합니다. 로그아웃은 클라우드 데이터나 다운로드 파일의 삭제와 다릅니다. 기기 저장소와 내보낸 파일이 앱 자체의 암호화로 보호되는 것은 아닙니다.</p><p>AI 점검 파일은 계좌명과 내부 ID를 가명으로 대체하지만 정확한 종목·수량·금액을 포함할 수 있습니다. 매매일지 복사 전에 내용을 확인·수정할 수 있습니다. 앱은 AI에 자동으로 전송하지 않습니다. 사용자가 직접 외부 AI에 제출한 자료는 해당 서비스의 처리·보존 정책에 따르며 앱에서 회수할 수 없습니다.</p></section>
<section class="privacy-section"><h2>5. 정보주체 권리와 문의</h2><p>사용자는 앱에서 자신의 기록을 열람·수정·내보내고 계정 삭제를 요청할 수 있습니다. 오류 정정, 처리 제한, 이용 중단, 개인정보 침해 의심 또는 문의는 <a href="mailto:${e(operator.contactEmail)}">${e(operator.contactEmail)}</a>로 알려주세요. 비밀번호·인증 코드·전체 금융 기록을 메일에 첨부하지 마세요. 본인 확인이 필요한 요청은 안전한 별도 절차로 처리합니다.</p><p>개인정보 보호 절차와 운영 설정은 변경 시 이 안내에서 갱신합니다. 기기나 로그인 계정의 탈취 등 모든 위험이 사라지는 것은 아닙니다.</p></section>
<footer class="privacy-footer"><a class="privacy-back" href="./index.html#settings">설정으로 돌아가기</a></footer></main></body></html>\n`;
}
