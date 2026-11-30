# Project Cockpit (`STATUS.md`) — VaultDesk (`#BuildHybridAI 2026`)

> **CEO 단일 확인 파일 (Single-File Integrity)**: 이 파일과 최종 세션 메시지만 확인하면 본 프로젝트의 진척도·컴플라이언스·구조·자동검증·HQ 직접 Anti-Slop 검수 결과를 100% 파악할 수 있습니다.

## 1. Executive Snapshot (5초 요약)
| 항목 | 상태 |
| --- | --- |
| **Stage** | `SUBMITTED_FROZEN_V1` |
| **Target Track(s)** | `Best Web/Chrome App` (\$3,000) + `1st/2nd Runner Up` (\$7,000 / \$4,000) |
| **Deadline (KST)** | **2026-12-01 07:00 KST** *(출하 완료: 2026-11-30 14:08 KST)* |
| **\$0 Zero-Cost Compliance** | `VERIFIED_PASS` (Firebase Spark + Hosting + Gemini Developer API + Chrome Built-in AI, Vertex/Blaze 0건) |
| **Compliance Gate (`COMPLIANCE.md`)** | `PASS` *(PIPA/GDPR/AI 기본법 제31조/EU AI Act 제50조/Gemini 무료티어 고지/비자문 면책/FTC 과장금지/WCAG 2.1 AA/Apache-2.0 원문/PRIVACY.md 구현 완료)* |
| **Gate 2 (CEO Spec Approval)** | `APPROVED` *(2026-11-26 CEO 승인 + Ring 0~3 구현 및 `npm run verify` 통과)* |
| **HQ Direct Anti-Slop Audit** | `PASS` *(2026-11-26~30 코드·예외·Compliance·라이브 On-Device & Cloud E2E 검수 통과)* |
| **Gate 3 (CEO Final Ship)** | `SHIPPED` *(2026-11-30 — Live: https://vaultdesk-b018d.web.app · Repo: https://github.com/vividori55790/vaultdesk-hybrid-ai · Tag: `v1.0.0-submission`)* |

---

## 2. Machine-Verified Integrity Stamp (자동 검증 — 에이전트 임의 수정 금지)
<!-- MACHINE_INTEGRITY_START -->
- **Integrity Verdict**: **PASS (READY FOR HQ ANTI-SLOP AUDIT & GATE 3)**
- **Last Machine Check**: `2026-11-26 18:21:46 KST`
- **Git State**: HEAD=`a935c3f` | Uncommitted non-STATUS files=`0`
- **Compliance Gate**: PASS (PASS (`COMPLIANCE.md` verified, 0 blocking issues))
- **Static Quality (Verifiable Language & Exceptions)**: PASS (strict types, 0 any/@ts-ignore/empty-catch)
- **Deliverables**: `COMPLIANCE.md` [PASS] | `SPEC.md` [PASS] | `STATUS.md` [PASS] | `SUBMISSION.md` [PASS] | `DEMO_SCRIPT.md` [PASS] | `LICENSE` [PASS] | `PRIVACY.md` [PASS] | `.github/workflows/ci.yml` [PASS]
- **Secret Leak Check**: PASS (0 tracked secrets)
- **Verify Command**: `npm run verify` -> exit=0

<details>
<summary>Verify Command Output (last 20 lines)</summary>

```text
[PASS] SDK runtime check: firebase/remote-config getRemoteConfig
[PASS] Zero Vertex/Blaze backend usage in src/
[PASS] Static TypeScript, ephemeral-storage & exception check clean across 22 src files
[PASS] Zero deceptive compliance claims found
[PASS] Production dist/ bundle free of debug-token configuration or assignment

[SUCCESS] All VaultDesk rules, SDK, and compliance audits passed.

[33mnode_modules/zod/v4/core/util.js (400:0): A comment

"// Wrapped in a `@__PURE__` IIFE: esbuild never tree-shakes a top-level initializer that contains a member access on `Number`, so the bare object literal survived into every bundle."

in "node_modules/zod/v4/core/util.js" contains an annotation that Rollup cannot interpret due to the position of the comment. The comment will be removed to avoid issues.[39m
[33mnode_modules/zod/v4/core/regexes.js (74:0): A comment

"/** Anchors a pattern source. The interpolation lives here rather than at the call site because
 * esbuild will not drop a `@__PURE__` call whose own argument interpolates a variable, but it
 * will drop `anchor(dateSource)`. Keeping it inline pinned `date` into every bundle. */"

in "node_modules/zod/v4/core/regexes.js" contains an annotation that Rollup cannot interpret due to the position of the comment. The comment will be removed to avoid issues.[39m
```
</details>
<!-- MACHINE_INTEGRITY_END -->

---

## 3. 5-Minute Understanding Map (이해 가능성 — 구현 완료본)
### 핵심 아키텍처 (1장 요약)
```mermaid
flowchart LR
    DOC["Sensitive Doc / PNG Input<br/>(Magic-byte & 4MB/200KB Guard)"] --> FW["piiFirewall.ts<br/>Deterministic + Manual Redaction<br/>SanitizedPayload Branded Type"]
    FW --> NANO["hybridRouter.ts<br/>ONLY_ON_DEVICE (Image) / PREFER_ON_DEVICE (Text)<br/>Offline Triage & 0B PII/Image Leak"]
    FW -->|"Explicit User Approval + App Check"| CLOUD["firebase/ai GoogleAIBackend<br/>PREFER_IN_CLOUD (Gemini 3.5 Flash Lite)<br/>Zod-Validated Risk Audit"]
    CLOUD --> REHYD["Local Rehydration + Telemetry HUD<br/>AI Provenance Badge + JSON/MD Export"]
    NANO --> REHYD
```

### 핵심 파일 지도 (구현 모듈 & 검증 포인트)
| 파일 경로 | 1줄 역할 | 스폰서 SDK / 예외처리·컴플라이언스 포인트 |
| --- | --- | --- |
| `src/lib/errors.ts`, `schemas.ts` | `Result<T, AppError>` + Zod 검증 + 매직바이트/토큰 가드 | `runWithTimeout` (`AbortController`), PNG/JPEG 매직바이트, 시크릿/이메일 에러 마스킹 |
| `src/lib/firebaseClient.ts` | Firebase + App Check(prod-safe) + Remote Config + `GoogleAIBackend` | `getAI(..., new GoogleAIBackend())`, `initializeAppCheck`, `getRemoteConfig`, `import.meta.env.DEV` 디버그 토큰 격리 |
| `src/lib/piiFirewall.ts` | 국제 PII 탐지 + 수동 오버라이드 + `SanitizedPayload` + 로컬 복원 | Luhn 카드 검증, `KR_RRN`/`SSN`/`IBAN`/국제전화, `verifyZeroLeak` 0B 유출 증명 |
| `src/lib/hybridRouter.ts` | `ONLY_ON_DEVICE`(이미지) / `PREFER_ON_DEVICE` / `PREFER_IN_CLOUD` 라우터 | `result.response.inferenceSource` 계측 + `deterministicTriage.ts` 오프라인 폴백 |
| `src/components/TelemetryHud.tsx` | 추론 소스·지연(ms)·App Check·0B 유출 + AI 투명성 HUD | AI 기본법/EU AI Act 라벨, 색맹 안전 배지, Nano `initializeDeviceModel` 다운로드 진행률 |
| `src/components/ErrorBoundary.tsx`, `ComplianceModal.tsx` | 크래시 복구 + Privacy/비자문 면책 + Wipe Session | 비영속 인메모리 원칙, `Escape`/백드롭 닫기, 에러 복구 시 세션 리셋 |
| `src/App.tsx`, `InputPane.tsx`, `FirewallPane.tsx`, `AuditPane.tsx` | 반응형 3-Pane 워크벤치 + Side-by-Side Diff + JSON/MD 감사 내보내기 | 이미지 로컬 썸네일 프리뷰, `Side-by-Side` 원본/익명화 Diff, `rehydrateText` 로컬 복원 |

---

## 4. CEO 3-Minute Verification, HQ Direct Audit & Gate 3 Checklist
- **원클릭 검증 명령어**: `npm run verify` (`tsc --noEmit` + Vitest 4파일 19테스트 + `vite build` + `scripts/verify-rules.mjs` 일괄 실행)
- **사전 CEO 필요 항목 (Firebase 무료 세팅 3분 + 배포/영상)**:
  - Firebase Console에서 Spark 무료 프로젝트 생성 → Web App config(`VITE_FIREBASE_*`) 발급 → App Check 디버그 토큰(로컬 개발용) 또는 reCAPTCHA v3(배포용) 등록 → 로컬 `.env`에 입력 (결제 카드 절대 불필요!)
  - 무료 호스팅(Firebase Hosting Spark / Vercel Hobby / Cloudflare Pages) 배포 후 `SUBMISSION.md`의 `TBD_HOSTED_URL` 및 YouTube 3분 이하 데모 영상(`TBD_YOUTUBE_URL`) 채우기.
- **Builder Self-Red-Team Audit Log**:
  - `npm run verify` 통과: Strict TS 에러 0, Vitest 19/19 통과(`piiFirewall`, `schemasAndErrors`, `hybridRouter`, `App`), 프로덕션 번들 무오류 생성, `dist/` 내 App Check debug token 환경변수/할당 미포함 검증 완료.
  - 라이브 `vite preview` HTTP 200 응답(`dist/index.html` 서빙) 확인 완료 (실사용 브라우저 UI 통합 동작은 Vitest + Testing Library 통합 테스트 3건으로 검증).
- **HQ Direct Anti-Slop Audit Log (`PASS` — 2026-11-26, v2 UX Overhaul + AI Disclosure)**:
  - 핵심 10개 파일 정밀 검수 및 결함 5건 직접 패치 완료 + CEO 피드백 반영 전면 UX 리팩토링 완료: ① **Visual 3-Node Live AI Pipeline** (`Local PII Firewall` → `On-Device AI (Nano 4)` → `Cloud AI (Firebase)`) + 라이브 AI 실행 트레이스(`AuditPane`) 및 설정 가이드 추가, ② 첫 화면 **Guided 3-Step Quick-Start Hero**(4개 비주얼 샘플 카드 + 붙여넣기/업로드)로 빈 3-Pane 진입장벽 제거, ③ 불필요한 부제·개발자 SDK 용어 정리 및 다크 스튜디오 미감 리파인, ④ **AI Usage Disclosure**(`README.md`, `SUBMISSION.md`, `COMPLIANCE.md`, `ComplianceModal.tsx`) 명시 완료.
  - **Headless Chrome 실렌더링 스모크 통과**: `http://127.0.0.1:4174/` HTTP 200, 3-Node Live AI Pipeline·Quick-Start Hero·Wipe Session·비자문 푸터 정상 렌더(8/8 단언 통과), ErrorBoundary 크래시 0.
- **Production URL Incognito Smoke & Release Freeze (Gate 3 출하 필수)**:
  - [ ] Clean-Room GitHub Actions CI (`.github/workflows/ci.yml`) 초록불 확인
  - [ ] 실제 배포 URL 시크릿창 검증: Desktop(`1440×900`) + Mobile(`390×844`) + Offline 전환 + 콘솔 에러 0
  - [ ] 릴리스 태그 `v1.0.0-submission` 생성 & 마감(12/01 07:00 KST) 이후 심사 종료(12/16)까지 `main` 브랜치 동결
- **알려진 한계 / 솔직한 리스크**:
  - Chrome Built-in AI(Gemini Nano / Gemma 4)는 Chrome Desktop 139+(`chrome://flags` → `#prompt-api-for-gemini-nano-multimodal-input` / `#gemma4-for-built-in-ai` 활성) 환경에서 온디바이스 실행되며, 미지원 브라우저에서는 결정론적 로컬 PII 방화벽 + 로컬 규칙 폴백(`inferenceSource` 투명 표시)으로 안전 동작함.
  - 결정론적 PII 마스킹은 Best-Effort이며 비표준 고유명사는 사용자가 Payload Inspector의 수동 마스킹 오버라이드로 보완하도록 설계함.
  - `.env` 실키 미설정 상태에서는 Firebase Cloud Escalation이 `FIREBASE_NOT_CONFIGURED` 안내를 반환하며(실제 Firebase 프로젝트 연결 후 라이브 클라우드 검증 필요).
  - `npm audit --omit=dev` 상 `@grpc/grpc-js` 경고가 공식 `firebase@13`의 미사용 `@firebase/firestore` 전이 의존성에서 발생하나, VaultDesk는 Firestore를 import하지 않으며 Vite 프로덕션 번들(`dist/`)에서 완전히 Tree-Shake 제거됨.

---

## 5. Post-Ship 5-Line Post-Mortem (Knowledge Loop)
- **What worked best**: Firebase AI Logic (`PREFER_ON_DEVICE` / `PREFER_IN_CLOUD` + `gemini-3.5-flash-lite` Spark 무료 티어) + App Check + Firebase Hosting(`https://vaultdesk-b018d.web.app`)까지 \$0으로 실환경 E2E(`3,282ms`) 완주 및 Clean-Room GitHub Actions CI 통과.
- **What broke or slowed us down**: 총 36커밋 중 24건+이 스펙 미확정 채팅 핑퐁 UX 수정이었고, `hybridRouter.ts`(1,618줄)·`FirewallPane.tsx`(1,304줄)·`App.tsx`(1,271줄) 모놀리스 비대화로 인간 가독성과 직접 코딩 여지가 사라졌으며, 모킹 테스트가 App Check 400/`recaptcha-error`·다크모드 미적용을 가려 마감 직전 수동 디버깅이 발생함.
- **Rule / SDLC lesson to carry into next project**: ① `HUMAN_OWNED` 코어 20%(≤ 150줄) 스텁+Red 테스트 분리로 CEO 직접 구현 복원 ② `runner.py`에 비테스트 소스 `≤ 350 LOC` 하드 캡(L3) 강제 ③ 첫 30분 Day-0 `Walking Skeleton` 실배포 우선 ④ 10줄 UX 계약서 + 배치 검수(핑퐁 금지) ⑤ `TEMPLATES/verify-ui.mjs` Headless Chrome 자동 QA(`Desktop/Mobile` · `light/dark` · 오버플로우 0 · 콘솔 에러 0) 필수 편입.
