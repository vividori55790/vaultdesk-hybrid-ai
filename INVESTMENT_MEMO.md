# Gate 1 Investment Memo — #BuildHybridAI 2026

- **Project Dir**: `build-hybrid-ai-2026`
- **Devpost URL**: https://firebasehybridaihackathon.devpost.com/
- **Deadline**: Nov 30, 2026, 2:00 PM PST (Dec 1, 2026, 07:00 KST) — **D-4 URGENT**
- **Scouted At**: 2026-11-26

## 1. Executive Verdict
- **Recommendation**: `GO (A-Priority)` *(Wave 0 긴급 착수 — 11/29 KST 출하 목표)*
- **EV Score**: `76 / 100`
- **One-line Rationale**: \$30,000 전액 현금 + Firebase AI Logic Hybrid Inference SDK·App Check 기술 장벽으로 허수 경쟁이 걸러지며, Spark 무료 플랜 + Chrome Gemini Nano로 \$0 완주 가능하여 D-4 긴급 공략 가치 충분.

## 2. Hard Constraint Check (Pass / Fail)
- **Korea + Solo + Univ Student Eligible?**: `YES` — 공식 규정(`/rules`)상 거주국 성년(만 19세+) 개인/팀/기관 참가 가능. 제외 국가는 Belarus, Brazil, Crimea, Cuba, Iran, Italy, North Korea(DPRK), Quebec, Russia, Sudan, Syria이며 **대한민국(South Korea) 및 1인 솔로 참가 완전 가능**.
- **\$0 Zero-Cost Feasible?**: `YES (주의사항 있음)` — **Firebase AI Logic (Gemini Developer API 백엔드)**는 신용카드 등록 없이 **Firebase Spark 무료 플랜**의 텍스트 추론 무료 쿼터로 사용 가능. 온디바이스 추론(Chrome Built-in AI / Gemini Nano)은 로컬 \$0 실행. 필수 요구사항인 **Firebase App Check**도 Spark 플랜에서 무료(규정상 디버그 토큰도 허용).
  - **Red Flag 주의**: *Vertex AI(Agent Platform Gemini API)* 백엔드나 Cloud Storage 등 Blaze 전용 제품을 절대 활성화하지 말 것(카드 등록 요구). 착수 첫 30분 내 Spark 플랜 기준 Hybrid SDK 호출을 로컬/배포 환경에서 검증할 것.
- **Hardware / Emulator Check**: `NO_HW_NEEDED` — Web/Chrome 플랫폼 단독 타겟 시 Windows PC + Chrome(Gemini Nano Built-in AI + 클라우드 폴백)만으로 100% 개발·실행·시연 가능.

## 3. Competition & Prize Structure (Alpha Analysis)
- **Registered Participants**: `5,486명` *(2026-11-26 Devpost API 실측)* (추정 유효 제출작 수: `~300–550개`, Hybrid SDK + App Check + Chrome Prompt API 세팅 장벽으로 완주율 ~6–10% 추정)
- **Total Cash Prize vs Credits**: 현금 `\$30,000` / 비현금(크레딧·굿즈) `\$0` *(Grand Prize 부상: Firebase 팀 인터뷰, 공식 블로그 피처, SNS 샤라웃)*
- **Full Prize Breakdown** (합계 `\$30,000`):
  - Grand Prize (1팀): `\$10,000` *(멀티플랫폼 구현 강력 우대)*
  - 1st Runner Up (1팀): `\$7,000`
  - 2nd Runner Up (1팀): `\$4,000`
  - Best Web/Chrome App (1팀): `\$3,000`
  - Best Android App (1팀): `\$3,000`
  - Best iOS App (1팀): `\$3,000`
- **Best Low-Competition Target Tracks**:
  1. **[Best Web/Chrome App]** — 상금 `\$3,000` | 선정 이유: iOS/Android 실기기 제약 없이 Windows PC만으로 최고 품질의 Chrome Built-in AI(Gemini Nano) ↔ Gemini Cloud 하이브리드 라우팅을 실증 가능.
  2. **[1st / 2nd Runner Up]** — 상금 `\$7,000 / \$4,000` | 선정 이유: Grand Prize는 멀티플랫폼(Web+Mobile)에 가산점이 있으나, 단일 Web/Chrome PWA라도 "오프라인·프라이버시·초저지연 로컬 추론 + 고난도 클라우드 자동 에스컬레이션"의 완성도가 압도적이면 종합 순위권 진입 가능.
- **Student / Special Prizes**: 없음.

## 4. Judging Criteria, Judges Persona & Mandatory Requirements
- **Official Judges Persona (확인된 심사위원 배경)**:
  - Google / Firebase 엔지니어링 팀 및 개발자 생태계 전문가 (예: **Cynthia Jiang** — Firebase 팀 Build Session 진행, **Ankita Saxena** — 공식 심사위원 등 Firebase 엔지니어·DevRel 중심 패널)
  - **심사위원이 높게 평가하는 것**: 단순 기술 PoC나 챗봇이 아닌 **"완성된 제품 경험(Cohesive Product)"**, 그리고 **하이브리드 추론(On-Device ↔ Cloud)이 진짜 필연적인 유스케이스** + Firebase AI Logic SDK·App Check의 정석적·안전한 구현
  - **심사위원이 감점하는 것**: 온라인에서도 굳이 로컬을 쓸 이유가 없는 억지 연동, App Check 미연동, 미완성 PoC UI
- **Judging Criteria (Pass/Fail 완성도 검수 후 4항목 동일 가중치 — 각 25%)**:
  - **Technological Implementation (25%)**: Firebase AI Logic Hybrid Inference SDK를 활용한 온디바이스 ↔ 클라우드 라우팅의 실효성과 완성도
  - **Design (25%)**: 직관적이고 상용 수준의 UI/UX 및 하이브리드 추론 상태 가시성
  - **Potential Impact (25%)**: 실사용자 문제 해결력(오프라인/프라이버시/비용 절감 가치)
  - **Quality of the Idea (25%)**: 하이브리드 추론이 "꼭 필요한" 독창적 유스케이스
- **Mandatory Tech / SDK / APIs**:
  - **Firebase AI Logic Hybrid Inference SDK** (`PREFER_ON_DEVICE` 등 로컬 우선 + 클라우드 자동 폴백 코드 실제 호출 필수)
  - **Firebase App Check** 필수 연동 (개발/심사용 debug token 허용)
  - 지원 플랫폼 최소 1개: Web (Chrome), Android (Gemini Nano), iOS (Apple Foundation Models)
  - *(권장 보너스)* Firebase Hosting / Firestore / Remote Config / Auth 중 Spark 무료 범위 내 선택 연동
- **Required Deliverables**:
  - [ ] Public GitHub/GitLab Repo (**오픈소스 라이선스 필수**, MIT/Apache-2.0 — Firebase AI Logic 실제 import 및 호출 코드 포함)
  - [ ] Live Demo URL (심사위원이 직접 테스트 가능한 배포 URL)
  - [ ] Demo Video (**최대 3분**, YouTube 공개 업로드, 영어 또는 영어 자막 필수 — 3분 초과분 미심사)
  - [ ] Devpost Writeup / Architecture Diagram (신규 프로젝트 또는 대폭 업데이트된 기존 앱 모두 허용)

## 5. Recommended Winning Angle (Judge Psychology)
- **15-Second Hook Idea**: 데모 시작 5초 만에 **브라우저 네트워크를 Offline으로 끊는 장면(DevTools/Wi-Fi Off)**을 보여주며, 민감한 데이터(예: 개인 의료·재무·문서 초안)가 **0ms 대기·데이터 유출 0%로 Chrome Gemini Nano 온디바이스에서 즉시 처리**되는 실시간 Telemetry HUD(`ON-DEVICE` 배지 + 토큰/비용 절감 카운터)를 노출 → 15초 시점에 네트워크를 복구하며 복잡한 멀티모달/심층 분석 버튼 클릭 시 **Firebase AI Logic SDK가 자동으로 Cloud Gemini로 매끄럽게 폴백/에스컬레이션**되는 대비를 시각화한다.
- **Estimated Build Effort**: `1d–1.5d` *(D-4 긴급 일정: 11/26 Spec 확정 → 11/27–28 Build/Deploy → 11/29 영상·제출 완료로 마감 24–36시간 전 안전 출하)*
