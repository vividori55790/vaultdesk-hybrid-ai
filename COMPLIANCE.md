# Compliance & Social/Legal Governance Audit — VaultDesk (`#BuildHybridAI 2026`)

> **Workflow Gate**: `runner.py`가 빌드 실행 및 Gate 3 출하 전에 반드시 검증하는 법령·규제·사회적 제도·플랫폼 정책 검수 문서입니다.

- **Project Dir**: `build-hybrid-ai-2026`
- **Audited At**: `2026-11-26 KST`
- **Compliance Verdict**: `PASS`
- **Blocking Unresolved Issues**: `0`

---

## 1. 법령 및 규제 검수 (Legal & Regulatory)

| 영역 | 적용 법령 / 기준 | 식별된 리스크 | 필수 구현 통제 (Code / UI Controls) | 상태 |
| --- | --- | --- | --- | :---: |
| **개인정보 보호** | 개인정보보호법(PIPA, KR), GDPR(EU), CCPA/CPRA(US) | 사용자가 민감 문서(계약서·진료요약·재무내역)를 붙여넣거나 이미지를 업로드할 때 의도치 않은 서버 전송 또는 브라우저 잔존 위험 | ① 기본 **비영속(In-Memory Only)** 처리(원문 `localStorage`/서버 DB 저장 금지) + 원클릭 **"Clear Session / Wipe Memory"** 버튼 제공<br>② **명시적 Cloud Escalation 동의 게이트**: Outbound Payload Inspector 확인 + 사용자 명시적 클릭 전에는 클라우드 API 절대 호출 금지<br>③ 내장 샘플 문서 3종·샘플 PNG는 100% 합성/더미 데이터(RFC 2606 `example.com`, `555-01xx`, 무효 SSN `000-00-0000` 등)만 사용 | `[x]` |
| **AI 투명성·고지** | 한국 **AI 기본법 제31조**(2026 시행: 사전고지·결과물 표시), **EU AI Act 제50조**(기계판독 메타데이터) | 생성형 AI(온디바이스/클라우드) 사용 사실 및 AI 생성 리스크 분석 결과임을 사용자가 오인할 위험 | ① **사전 고지(Advance Notice)**: 워크벤치 상단/온보딩에 "Chrome Gemini Nano(온디바이스) + 선택적 Firebase AI Logic(클라우드) 생성형 AI 사용" 명시<br>② **결과물 표시(Output Labeling)**: 모든 요약·리스크 카드에 `AI-Generated · ON_DEVICE` / `AI-Generated · IN_CLOUD` 배지 표시<br>③ **기계판독 메타데이터**: JSON/Markdown 감사 리포트 내보내기 시 `aiGenerated: true`, `inferenceSource`, `model`, `generatedAt`, `disclaimer` 필드 자동 삽입 | `[x]` |
| **전문직 비자문 면책** | 변호사법/UPL(무자격 법률자문 금지), 의료법, 자본시장·금융자문 규정 | 계약서 리스크 조항·진료 요약·지출 내역 분석 결과를 법적·의학적·재무적 공식 자문으로 오인할 위험 | UI 상시 노출 및 내보내기 리포트 하단에 **명확한 비자문 면책 고지** 배치: *"Informational risk triage only — NOT legal, medical, or financial advice. Always consult a qualified professional."* | `[x]` |
| **허위/기만 표시 방지** | FTC Act Section 5, 표시·광고의 공정화에 관한 법률, HIPAA BAA 주의 | 미인증 상태에서 "HIPAA 준수(HIPAA Compliant)" 또는 "100% 유출 불가능 보장" 같은 과장·기만 문구 사용 시 법적 리스크 및 심사위원 신뢰 하락 | ① **"HIPAA Compliant" / "100% Guaranteed Zero-Leak" 표현 전면 금지**<br>② 기술적 경계를 정직하게 표현: *"Best-effort local deterministic PII redaction + mandatory human Payload Inspector gate before optional cloud escalation. Automated patterns may miss uncommon formats—review and manually redact before escalating."*<br>③ 사용자가 놓친 PII를 직접 추가 마스킹할 수 있는 **수동 마스킹 오버라이드(Manual Redaction)** 필수 제공 | `[x]` |
| **지식재산권·라이선스** | 오픈소스 라이선스(Apache-2.0), 서드파티 패키지 호환성 | `#BuildHybridAI 2026` 공식 요강상 오픈소스 라이선스 누락 시 실격 위험 | 루트에 전체 원문이 포함된 **Apache-2.0 `LICENSE`** 배치(GitHub About 감지 가능) + 자체 **`PRIVACY.md`** 작성 | `[x]` |

---

## 2. 플랫폼 및 해커톤 규정 검수 (Platform & Contest Policy)

- **Firebase & Google Gemini API Terms (링크된 부속 약관 검수 완료)**:
  - **Spark 무료 플랜 전용 (`GoogleAIBackend`)**: Vertex AI / Blaze 전용 API 절대 금지.
  - **Gemini API Additional Terms (무료 티어 학습/검토 조항 고지 필수!)**: 무료 티어(Unpaid Quota, EEA/UK/CH 제외)로 클라우드에 전송된 입력·출력은 Google 제품 개선·모델 학습 및 인적 검토에 사용될 수 있음. 따라서 **Cloud Escalation 버튼 직전에 이 사실을 명시 고지**하고, 반드시 Payload Inspector에서 모든 민감정보가 마스킹되었는지 사용자가 확인한 뒤에만 클라우드 전송을 허용한다(이 조항 자체가 VaultDesk 온디바이스 방화벽의 존재 이유!).
  - **Generative AI Prohibited Use Policy 준수**: 악성코드·유해 콘텐츠·자동화된 고위험 의료 진단 금지.
  - **Firebase App Check 보안 준수**: `self.FIREBASE_APPCHECK_DEBUG_TOKEN`은 **개발(`import.meta.env.DEV`) 또는 명시적 로컬 개발 환경변수에만 한정**하고, 프로덕션 빌드에는 절대 디버그 토큰을 하드코딩·포함하지 않는다. 프로덕션 배포는 reCAPTCHA v3/Enterprise 사이트 키 경로를 지원한다.
  - **비제휴 고지**: Google/Firebase 공식 보증·제휴를 암시하는 문구 금지.
- **`#BuildHybridAI 2026` 공식 규칙 (`./docs/official-rules-checklist.md`)**:
  - `firebase/ai` (`getAI`, `GoogleAIBackend`, `InferenceMode.PREFER_ON_DEVICE`, `InferenceMode.PREFER_IN_CLOUD`, `result.response.inferenceSource`) + `firebase/app-check` + `firebase/remote-config` 런타임 실호출 필수.
  - 레포·제출서·테스트 가이드에 프로덕션 시크릿·실제 PII 커밋 0.
  - 마감(2026-12-01 07:00 KST) 이후 커밋 금지, 데모 영상 3분 이하(영어/영자막), 갤러리 이미지 3:2 비율.

---

## 3. 사회적 제도·윤리·접근성 검수 (Social, Ethical & Accessibility)

- **접근성 (WCAG 2.1 AA)**:
  - 3-Pane 워크벤치 전 기능 키보드 조작 가능 (`Tab`, `Enter`/`Space`, 포커스 링 가시화).
  - 추론 상태 변화·에러·마스킹 결과에 `aria-live="polite"` / `role="alert"` 적용.
  - 색맹 친화적 디자인: `ON_DEVICE` / `IN_CLOUD` / `OFFLINE` / 위험도(High/Medium/Low)를 색상 단독이 아닌 **아이콘 + 텍스트 라벨 + 테두리 스타일**로 병기.
  - `prefers-reduced-motion` 존중.
- **문화적·국제적 공정성**:
  - 미국식 패턴(SSN, US 전화)뿐 아니라 국제 이메일, E.164/한국 전화번호, 카드번호(Luhn 검증), IBAN/계좌 패턴을 폭넓게 지원하고, 정규식이 놓칠 수 있는 비서구권 인명·고유명사를 사용자가 직접 마스킹할 수 있는 **Manual Redaction Override**를 제공한다.
- **다크패턴 금지**:
  - 클라우드 전송 버튼은 사전 검수(Payload Inspector) 없이 자동 실행되지 않으며, 오프라인/미지원 브라우저 폴백 시 실제 추론 경로(`ON_DEVICE` vs `IN_CLOUD` vs `LOCAL_DETERMINISTIC_ONLY`)를 거짓 없이 투명하게 표시한다.

---

## 4. 구현 시 필수 반영 체크리스트 (Builder Mandatory Controls)
- [x] UI 헤더/온보딩에 AI 사전 고지(한국 AI 기본법 제31조 / EU AI Act 제50조) 및 비자문 면책 문구 상시 표시
- [x] `README.md`, `SUBMISSION.md`, UI Privacy/AI 모달에 런타임 AI 모델 및 개발 과정 AI 활용(Google Antigravity / Gemini) 투명 명시
- [x] 모든 AI 출력 카드에 `AI-Generated` + `inferenceSource` 라벨 표시 및 내보내기 리포트에 기계판독 메타데이터 삽입
- [x] "HIPAA Compliant" / "100% Guaranteed" 과장 문구 0건 + 수동 PII 추가 마스킹 기능 구현
- [x] 샘플 문서 3종 + 샘플 PNG에 100% 합성 더미 데이터만 사용 (실제 개인정보 0)
- [x] `PRIVACY.md` 및 루트 전체 원문 Apache-2.0 `LICENSE` 생성 + UI 내 Privacy Notice 링크 연결
- [x] `FIREBASE_APPCHECK_DEBUG_TOKEN` 프로덕션 번들 미포함 + 에러/콘솔 로그에 Raw PII·시크릿 노출 0
- [x] `npm run verify`에 컴플라이언스/정적타입(`strict`, `noUncheckedIndexedAccess`, 0 `any`/empty `catch`) 자동 감사 통합
