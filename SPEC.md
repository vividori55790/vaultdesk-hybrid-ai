# Gate 2 Product & Architecture Spec — VaultDesk (`#BuildHybridAI 2026`)

- **Project Dir**: `build-hybrid-ai-2026`
- **Target Track(s)**: `Best Web/Chrome App` (\$3,000) + `1st/2nd Runner Up` (\$7,000 / \$4,000)
- **Deadline**: 2026-12-01 07:00 KST (Nov 30 14:00 PST) | **Target Ship**: **2026-11-29 KST**
- **Compliance Audit**: `./COMPLIANCE.md` (`Compliance Verdict: PASS` — PIPA/GDPR/AI 기본법 제31조/EU AI Act 제50조/비자문 면책/FTC 과장금지/WCAG 2.1 AA 반영 필수)
- **Verifiable Language & Zero-Cost Stack (\$0 Hard Cap)**: **TypeScript Strict** (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noFallthroughCasesInSwitch`) + **Zod** 런타임 경계 검증 + Vite + React + Tailwind CSS + `firebase/app` + `firebase/ai` (`GoogleAIBackend`, Spark Free Plan, Chrome Gemini Nano 4) + `firebase/app-check` (reCAPTCHA v3/Enterprise; dev-only debug token) + `firebase/remote-config` (Spark Free Plan) + Vitest + Apache-2.0 `LICENSE` + `PRIVACY.md`

---

## 1. CEO Quality Bar, Real-User Frontend & Winning Concept — **VaultDesk (Privacy-First Hybrid Document Workbench)**

- **Why This Is NOT AI Slop (CEO & HQ 에이전트가 직접 인정할 엔지니어링 차별점)**:
  - 단순 챗봇이나 텍스트 폼이 아니라, **“민감 문서(텍스트 + 영수증/계약서 사진 JPEG·PNG)의 이미지 판독과 로컬 PII 마스킹은 기기 내부(`PREFER_ON_DEVICE`, Chrome Gemini Nano 4 멀티모달)에서 처리하고, 고난도 다중 조항 리스크 추론만 사용자가 Payload Inspector에서 직접 검수·수동 보강한 익명화 텍스트로 클라우드(`PREFER_IN_CLOUD`) 에스컬레이션”**하는 **검증 가능한 하이브리드 프라이버시 워크벤치**입니다.
  - 원본 이미지와 탐지된 Raw PII가 클라우드로 0바이트 전송됨을 **Outbound Payload Inspector**와 SDK 공식 속성 `result.response.inferenceSource`로 투명하게 검증합니다.
  - *(Compliance 정직성 원칙)*: "HIPAA 준수"나 "100% 완벽 차단 보장" 같은 허위 주장을 절대 하지 않고, **Best-Effort 결정론적 마스킹 + 인간 검수/수동 마스킹 오버라이드 + 명시적 동의 게이트**라는 현실적이고 신뢰할 수 있는 보안 경계를 구현합니다.
- **Real-User Frontend Philosophy (실제 사용자가 매일 쓰는 제품 기준)**:
  - 실제 프리랜서·직장인·환자·학생이 민감 문서를 안전하게 검토할 때 필요한 워크플로우를 **실사용 프로덕션 UX**로 완성합니다: 데스크톱 3-Pane 및 모바일/태블릿 탭 전환 반응형, 드래그앤드롭 파일 검증(크기·MIME·매직바이트), **수동 PII 추가 마스킹/토큰 토글**, Chrome Nano 다운로드 진행률·오프라인·미지원 브라우저 안내 배너, 원클릭 **Wipe Session(메모리 즉시 초기화)**, AI 출처 메타데이터 포함 **감사 리포트 내보내기(JSON/Markdown)**, WCAG 2.1 AA 키보드·스크린리더·색맹 대응.
- **15-Second Wow Moment (데모 오프닝 훅)**:
  1. **(0:00~0:08)** 브라우저 **네트워크를 Offline으로 차단**한 상태에서 합성 더미 PII가 포함된 **계약서/영수증 샘플 이미지(PNG) 또는 텍스트**를 로드 → `ON_DEVICE (Gemini Nano 4)` 배지와 함께 **오프라인 즉시 판독 + PII 마스킹 + 1차 요약 + `0 B detected PII / 0 B image sent` 텔레메트리** 실시간 출력.
  2. **(0:08~0:15)** 네트워크 복구 후 **Outbound Payload Inspector**에서 `[PERSON_1]`, `[ACCOUNT_1]`로 마스킹된 순수 텍스트 JSON(이미지 0B)을 검수(필요 시 수동 추가 마스킹) → **"Approve & Escalate Sanitized Text to Cloud"** 클릭 → App Check 토큰과 함께 `PREFER_IN_CLOUD` 구조화 리스크 카드 반환 + 로컬 복원 토글.

---

## 2. Judge Persona & Judging Criteria 1:1 Mapping

- **Target Judge Personas**: Firebase 엔지니어링 팀(Cynthia Jiang 등) 및 개발자 생태계 심사위원(Ankita Saxena 등)

| Judging Criterion | Weight | How VaultDesk Maximizes Score |
| --- | :---: | --- |
| **Technological Implementation** | 25% | `firebase/ai` (`getAI`, `GoogleAIBackend`, `InferenceMode.PREFER_ON_DEVICE` / `PREFER_IN_CLOUD`, `result.response.inferenceSource`) + `firebase/app-check` + `firebase/remote-config` 정석 구현 + Strict TypeScript/Zod/Result 방어 설계 |
| **Design** | 25% | 실제 업무 도구 수준의 3-Pane 반응형 워크벤치, WCAG 2.1 AA 접근성, 수동 Redaction 오버라이드, 실시간 Telemetry HUD, 원클릭 합성 샘플 3종 + 샘플 PNG |
| **Potential Impact** | 25% | AI 개인정보 유출·오프라인 단절 문제를 한국 AI 기본법/EU AI Act 투명성·비자문 면책·인간 검수 게이트까지 갖춘 실무 신뢰 수준으로 해결 |
| **Quality of the Idea** | 25% | "로컬은 프라이버시 방화벽·멀티모달 판독, 클라우드는 익명 텍스트 심층 추론"이라는 **하이브리드 AI가 필연적인 설계** |

---

## 3. Architecture, Verifiable Stack, Exception Handling & Compliance

- **Core Sponsor API / SDK Role (`firebase/ai` v12.5+/v13+ + `firebase/app-check` + `firebase/remote-config`)**:
  - **필수 참조 공식 문서**: `./docs/web-hybrid-get-started.md`, `./docs/web-hybrid-config.md`, `./docs/web-hybrid-structured.md`, `./docs/app-check.md`, `./docs/official-rules-checklist.md`, `./COMPLIANCE.md`
  - `src/lib/firebaseClient.ts`: `initializeApp` + `initializeAppCheck` (프로덕션은 reCAPTCHA v3/Enterprise, `FIREBASE_APPCHECK_DEBUG_TOKEN`은 오직 `import.meta.env.DEV`에서만 조건부 활성 — 프로덕션 번들 미포함!) + `getRemoteConfig` + `getAI(app, { backend: new GoogleAIBackend() })` (**Spark 무료 전용, Vertex/Blaze 절대 금지**).
  - `src/lib/hybridRouter.ts`:
    - `initializeOnDeviceModel()` — 사용자 클릭(user activation) 후 `model.initializeDeviceModel(progressCb)` 호출 및 다운로드 진행률(%) 상태 반영.
    - `runLocalTriage()` — `InferenceMode.PREFER_ON_DEVICE` (텍스트 및 JPEG/PNG 인라인 이미지 판독 — 9,216 토큰 상한 사전 추정 및 초과 시 안전 절단/안내).
    - `runCloudEscalation()` — `InferenceMode.PREFER_IN_CLOUD` (`responseMimeType: 'application/json'`, `responseSchema`, 반환 JSON을 **Zod**로 엄격 파싱). 타입 시그니처 상 **`SanitizedPayload` 브랜드 타입만 인자로 허용**하여 원본 텍스트·원본 이미지 전송을 컴파일 타임 + 런타임 이중 차단!
- **Verifiable Language & Exhaustive Exception Handling Contract**:
  - **TypeScript Strict (`tsconfig.json`)**: `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `noImplicitReturns: true`, `noFallthroughCasesInSwitch: true`. `any`, `as any`, `@ts-ignore`, `@ts-nocheck`, 빈 `catch {}` 전면 금지(`runner.py` 및 `npm run verify` 자동 차단).
  - **Zod Boundary Validation (`src/lib/schemas.ts`)**: Firebase env 검증, 파일 업로드(최대 4MB, JPEG/PNG 매직바이트 검증, `.txt/.md` UTF-8 크기 상한), Cloud AI JSON 출력 스키마 검증, Remote Config 파라미터 검증.
  - **Typed `Result<T, AppError>` (`src/lib/errors.ts`)**:
    - 구조화 에러 코드: `OFFLINE_CLOUD_BLOCKED`, `NANO_UNAVAILABLE`, `NANO_DOWNLOADING`, `MODEL_TIMEOUT`, `RATE_LIMITED`, `APP_CHECK_FAILED`, `AI_SCHEMA_INVALID`, `FILE_TOO_LARGE`, `UNSUPPORTED_MIME`, `MAGIC_BYTES_MISMATCH`, `TOKEN_LIMIT_EXCEEDED`, `FIREBASE_NOT_CONFIGURED`, `UNEXPECTED_ERROR`.
    - 모든 비동기 추론 호출에 타임아웃(`AbortController`/race timeout) + 재시도/우아한 폴백(예: Firebase 미설정·오프라인 시에도 로컬 결정론적 PII 방화벽 + 휴리스틱 트리아지가 깨지지 않고 정직한 `LOCAL_DETERMINISTIC_ONLY` 배지로 동작!).
    - **React Error Boundary (`src/components/ErrorBoundary.tsx`)**: 렌더 크래시 시 안전한 복구 화면 제공(Raw PII/스택 시크릿 미노출).
- **Mandatory Compliance Controls (from `./COMPLIANCE.md`)**:
  - 사전 AI 고지 배너(한국 AI 기본법 제31조 / EU AI Act 제50조) + 상시 비자문 면책 고지(법률·의료·금융 자문 아님).
  - 모든 AI 카드에 `AI-Generated · ON_DEVICE` / `IN_CLOUD` 라벨 표시 + 감사 리포트 내보내기(JSON/Markdown)에 `aiGenerated: true`, `inferenceSource`, `model`, `generatedAt`, `disclaimer` 기계판독 메타데이터 포함.
  - "HIPAA Compliant" / "100% Guaranteed" 표현 0건.
  - 샘플 문서 3종(프리랜서 계약서·진료 요약서·법인카드 지출내역) + 내장 합성 샘플 PNG 1종은 100% 합성 더미 데이터.
  - 루트 전체 원문 **Apache-2.0 `LICENSE`** + 자체 **`PRIVACY.md`** + UI Privacy Notice 모달 & **"Wipe Session"** 버튼.
- **Clean Module Map (핵심 7개 모듈)**:
  1. `src/lib/errors.ts` & `src/lib/schemas.ts` — `Result<T, AppError>` 계약 + Zod 스키마 + 파일 매직바이트/토큰 가드
  2. `src/lib/firebaseClient.ts` — Spark 무료 Firebase + App Check(prod-safe) + Remote Config + `GoogleAIBackend`
  3. `src/lib/piiFirewall.ts` — 결정론적 국제 PII 탐지(이메일·국제/KR전화·SSN·카드 Luhn·IBAN/계좌·이름 패턴) + **수동 마스킹 오버라이드** + `SanitizedPayload` 브랜드 타입 + `rehydrate` + 유출 0B 검증기
  4. `src/lib/hybridRouter.ts` — `PREFER_ON_DEVICE` / `PREFER_IN_CLOUD` 라우터, Nano 다운로드 모니터링, 타임아웃·Zod 복구, `inferenceSource` 계측
  5. `src/components/TelemetryHud.tsx` — 추론 소스·지연(ms)·App Check·Remote Config·`0 B detected PII/image` HUD + AI 투명성 배지
  6. `src/components/ErrorBoundary.tsx` & `src/components/ComplianceModal.tsx` — 크래시 방어 + Privacy Notice / 비자문 면책 / 세션 메모리 초기화
  7. `src/App.tsx` — 반응형 3-Pane 워크벤치(입력·샘플·이미지 드롭 / PII 방화벽 & 수동 편집 Diff / 클라우드 리스크 감사 & 리포트 내보내기)

---

## 4. Concentric Development Plan (Core-First → Outward Periphery)

- **Ring 0 (Core Engine)**:
  - `errors.ts`, `schemas.ts`, `piiFirewall.ts` (`SanitizedPayload` 브랜드 타입 + Luhn/국제 패턴 + 0B 유출 검증기), `firebaseClient.ts`, `hybridRouter.ts` 구현 및 핵심 Vitest 단위 테스트 통과.
- **Ring 1 (Defensive Hardening & Compliance)**:
  - 파일 매직바이트·크기·토큰 상한 가드, 타임아웃, Zod 파싱 실패 복구, 오프라인/미설정/미지원 브라우저 폴백, React `ErrorBoundary`, `./COMPLIANCE.md` 전 통제(사전 AI 고지, 비자문 면책, AI 출처 라벨, `PRIVACY.md`, Apache-2.0 `LICENSE`, prod-safe App Check) 구현 및 경계/예외 테스트 통과.
- **Ring 2 (Real-User Frontend Polish)**:
  - 데스크톱 3-Pane + 모바일/태블릿 반응형 탭, WCAG 2.1 AA 키보드 탐색·ARIA live regions·색맹 안전 배지·`prefers-reduced-motion`, 원클릭 합성 샘플 3종 + 내장 합성 영수증 PNG, 로딩/빈상태/오프라인/에러 복구 UX, 콘솔 에러 0 검증.
- **Ring 3 (Peripheral Expansion — Ring 0~2 통과 후 확장)**:
  - **수동 PII 마스킹 오버라이드 & 커스텀 민감어 규칙**(정규식이 놓친 고유명사·프로젝트명·내부코드 직접 추가 마스킹 + 토큰별 개별 토글),
  - **원클릭 감사 리포트 내보내기(JSON / Markdown)** — 기계판독 AI 출처 메타데이터(`aiGenerated: true`, `inferenceSource`, `redactedCount`, `disclaimer`) 포함,
  - **실시간 토큰 예산 추정기**(Chrome Nano 9,216 토큰 한도 게이지) + **로컬 복원(Rehydrate) 하이라이트 Diff 뷰어**,
  - **원클릭 "Wipe Session" 메모리 완전 초기화**.
- **Explicitly Out of Scope**:
  - 로그인/회원가입/서버 DB(심사 마찰 제거 & 프라이버시 최소화), PDF/DOCX 바이너리 파서, 유료 Blaze/Vertex API.

---

## 5. Verification & Anti-Slop Quality Gate

- **One-Command Verify (`npm run verify`)**:
  1. `tsc --noEmit`: Strict TypeScript 타입 에러 0
  2. `vitest run`: `piiFirewall` 0B 유출/Luhn/국제 패턴/수동 오버라이드 테스트 + `hybridRouter` 라우팅·타임아웃·Zod 복구·오프라인 폴백 테스트 + 파일 매직바이트/크기/에러코드 경계 테스트
  3. `vite build`: 프로덕션 번들 무오류 생성
  4. `node scripts/verify-rules.mjs`: `firebase/ai` (`PREFER_ON_DEVICE`, `PREFER_IN_CLOUD`, `inferenceSource`) + `firebase/app-check` + `firebase/remote-config` 실호출 확인, Vertex/Blaze 금지어 0, "HIPAA Compliant" 과장문구 0, `any`/`@ts-ignore`/빈 `catch` 0, `LICENSE`(Apache-2.0) & `PRIVACY.md` & `COMPLIANCE.md` 존재 확인
- **HQ Direct Anti-Slop Audit (러너 완료 후 HQ 에이전트 직접 수행)**:
  - 핵심 모듈 코드·예외처리 정밀 리뷰 + 로컬 개발 서버 기동 후 실제 브라우저에서 오프라인 트리아지·수동 마스킹·Payload Inspector·반응형·콘솔 에러 0 직접 확인.
