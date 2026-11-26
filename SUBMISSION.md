# Official Devpost Submission Form (1:1 Copy-Paste Draft) — VaultDesk (`#BuildHybridAI 2026`)

> **개발 병행 초안 (Synced with `SPEC.md` & `docs/official-rules-checklist.md`)**: 구현·검증·배포가 진행될수록 실제 수치와 URL만 자동 업데이트되며, 제출 시 아래 항목을 Devpost 폼에 그대로 복사-붙여넣기합니다.

---

## 1. Elevator pitch
Zero-leak multimodal hybrid AI workbench: scan sensitive doc photos & redact PII offline with Chrome Gemini Nano 4, escalate sanitized text via Firebase AI Logic + App Check.

---

## 2. About the project (Markdown + LaTeX)

### Inspiration
Every day, students, freelancers, and professionals paste confidential contracts, medical summaries, and financial statements directly into cloud AI chats—risking irreversible PII leaks and losing access completely whenever they go offline. We asked a simple architectural question: **what if sensitive data physically never had to leave the browser, while complex multi-clause reasoning still got the full power of cloud Gemini?**

Firebase AI Logic's hybrid inference model made this exact privacy boundary possible inside a single client SDK.

### What it does
**VaultDesk** is a privacy-first hybrid document workbench designed for sensitive real-world documents (contracts, medical notes, financial statements—strictly for informational triage, not legal/medical/financial advice):
1. **Local Privacy Firewall & Offline Triage (`InferenceMode.PREFER_ON_DEVICE`)**: Runs best-effort deterministic PII detection (international email, phone, SSN, Luhn-checked cards, IBAN/account patterns) + **manual redaction overrides** + Chrome Built-in AI (**Gemini Nano 4** multimodal text & JPEG/PNG) directly on-device. Even with Wi-Fi completely turned off, VaultDesk masks identifiers (`[PERSON_1]`, `[ACCOUNT_1]`) and generates an instant local summary with **0 bytes of raw images or detected PII leaving the device**.
2. **Human-in-the-Loop Outbound Payload Inspector**: Before any cloud request fires, users inspect the exact sanitized JSON payload side-by-side against the original text, can manually mask custom terms automated patterns might miss, and explicitly approve escalation—never silently transmitting data.
3. **App-Check-Protected Cloud Escalation (`InferenceMode.PREFER_IN_CLOUD`)**: For complex risk scoring and negotiation counter-proposals beyond small on-device context, VaultDesk escalates *only* the compile-time branded `SanitizedPayload` text through **Firebase AI Logic (`GoogleAIBackend`)**, protected by **Firebase App Check** and dynamically tuned via **Firebase Remote Config**, validates the structured JSON response with **Zod**, and re-hydrates original context locally in-browser.
4. **Live Hybrid Telemetry HUD & AI Provenance Export**: Displays the real SDK-reported `result.response.inferenceSource` (`ON_DEVICE` vs `IN_CLOUD`), latency (ms), App Check status, and leaked-byte counter (`0 B`), labels every output as AI-generated with non-advice disclaimers (aligned with EU AI Act Art. 50 & Korea AI Basic Act Art. 31), and exports machine-readable provenance audit reports (JSON/Markdown) plus one-click memory wipe.

### How I built it
- **Verifiable Language & Defensive Architecture**: Built in **strict TypeScript** (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, zero `any`/`@ts-ignore`), **Zod** runtime boundary validation (uploads, env, AI JSON outputs), typed discriminated-union `Result<T, AppError>` error handling with timeouts, file magic-byte verification, and a React Error Boundary.
- **Frontend**: Responsive 3-Pane Workbench (Vite + React + Tailwind CSS) engineered for real daily use with WCAG 2.1 AA keyboard navigation, color-blind-safe badges, 1-click synthetic sample documents + synthetic receipt PNG, and zero login friction.
- **Hybrid AI Layer (`firebase/ai` v12.5+/v13+)**: Configured `getAI(app, { backend: new GoogleAIBackend() })` on the **Firebase Spark Free Tier** with separate `getGenerativeModel` instances for `InferenceMode.PREFER_ON_DEVICE` (single-turn local text & JPEG/PNG triage via Chrome Prompt API / Gemini Nano 4) and `InferenceMode.PREFER_IN_CLOUD` (structured JSON risk analysis via `inCloudParams` + `responseSchema`).
- **Security, Compliance & Verification**: Integrated **Firebase App Check** (reCAPTCHA v3/Enterprise for production, dev-only debug token never bundled in prod) and **Firebase Remote Config**. Built with **Google Antigravity** under a formal `COMPLIANCE.md` governance gate and an automated verification suite (`npm run verify`) covering 0-byte PII leak tests, exception/boundary tests, strict TypeScript checks, production bundling, and static SDK/compliance audits.

### Challenges I ran into
- **On-device vs. cloud API parity**: Chrome's on-device Prompt API supports single-turn generation and structured output differently from cloud chat APIs, requiring clean separation of `onDeviceParams` and `inCloudParams` inside `hybridRouter.ts`.
- **Graceful degradation across browsers**: Not every judge's machine has Gemini Nano 4 pre-downloaded. We engineered VaultDesk so the deterministic PII firewall always runs locally at 0ms while `PREFER_ON_DEVICE` seamlessly falls back to `IN_CLOUD` with crystal-clear `inferenceSource` telemetry instead of failing silently.

### Accomplishments that I'm proud of
- Turning hybrid inference from a "nice-to-have fallback" into a **verifiable privacy architecture** where on-device execution and cloud escalation each solve a problem the other cannot.
- Proving 100% Spark Free Tier operation with zero server infrastructure and a one-command automated verification suite (`npm run verify`).

### What I learned
- Combining `InferenceMode.PREFER_ON_DEVICE`, `result.response.inferenceSource`, and `Firebase App Check` eliminates the need to embed Gemini API keys in web clients while unlocking genuine offline + privacy-preserving UX.

### AI Usage Disclosure
- **Runtime AI**: Uses Chrome Built-in AI (Gemini Nano) for optional on-device triage and Firebase AI Logic (`GoogleAIBackend` Gemini models) for explicit user-approved cloud risk analysis on sanitized text only; every result surfaces its live `inferenceSource` badge and machine-readable provenance metadata.
- **Development Process**: Developed with AI coding assistance (**Google Antigravity** & **Google Gemini**); all architecture decisions, security boundaries, strict TypeScript/Zod contracts, automated tests (`npm run verify`), and UI reviews were directed and verified by the author.

### What's next
- Adding on-device multimodal image redaction (JPEG/PNG receipt & ID masking via Chrome Gemini Nano 4 image input) and a Chrome Extension side-panel mode for redacting sensitive text before pasting into any web app.

---

## 3. Built with (Tags, <= 25)
`firebase`, `firebase-ai-logic`, `gemini-nano`, `gemini`, `firebase-app-check`, `firebase-remote-config`, `chrome-built-in-ai`, `hybrid-ai`, `typescript`, `react`, `vite`, `tailwindcss`, `vitest`, `privacy`, `google-antigravity`

---

## 4. Demo video URL
- **Allowed platforms**: YouTube (**Public** — required by Official Rules §6, no password, **<= 3 min**, English or English subtitles, no third-party logos/trademarks or copyrighted music)
- **URL**: `TBD_YOUTUBE_URL`

---

## 5. Image gallery (3:2 ratio, <= 5 MB, JPG/PNG)
1. `docs/gallery/01-offline-redaction-hud.png` — Offline `ON_DEVICE` mode + `0 B raw PII leaked` HUD
2. `docs/gallery/02-payload-inspector-diff.png` — Side-by-side raw doc vs sanitized outbound JSON
3. `docs/gallery/03-cloud-risk-audit.png` — `IN_CLOUD` structured risk cards + local rehydration
4. `docs/gallery/04-architecture.png` — Hybrid Privacy Firewall architecture diagram

---

## 6. Submitter & Eligibility Fields
- **Submitter type**: `Individual`
- **Submitter country of residence**: `Korea Republic of`
- **Organization name (if applicable)**: *(Leave blank — Individual)*
- **What date did you start this project? (MM-DD-YY)**: `11-26-26`
- **Is your project new, or did it exist before Nov 11, 2026**: `New. This project did not exist before Nov 11, 2026`
- **Which Platform(s) did you use to build your project?**: `Web (Chrome)`

---

## 7. Explain how your project meets the main technology requirement
VaultDesk directly integrates **Firebase AI Logic (`firebase/ai`)** with **`GoogleAIBackend`**, **Firebase App Check (`firebase/app-check`)**, and **Firebase Remote Config (`firebase/remote-config`)** at runtime on the Web (Chrome) platform:
1. **`src/lib/firebaseClient.ts`** initializes the Firebase app, activates **Firebase App Check** (reCAPTCHA v3 / debug token for judging), initializes **Firebase Remote Config**, and binds `getAI(app, { backend: new GoogleAIBackend() })`.
2. **`src/lib/hybridRouter.ts`** uses **`getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, ... })`** to execute privacy-preserving local document triage on Chrome's built-in **Gemini Nano 4** model (working even offline), and **`InferenceMode.PREFER_IN_CLOUD`** with structured JSON output (`inCloudParams`) to escalate *only* locally-sanitized text to cloud Gemini for deep clause risk analysis.
3. **`src/components/TelemetryHud.tsx`** reads the official **`result.response.inferenceSource`** property (`ON_DEVICE` vs `IN_CLOUD`) on every request to verify hybrid routing live in the UI.

---

## 8. Working demo URL & Testing instructions
- **Working demo URL**: `TBD_HOSTED_URL`
- **Testing instructions** *(no secrets or private credentials required)*:
  1. Open the hosted URL in **Chrome Desktop (v139+)** (no sign-in required).
  2. Click **"Freelance Contract"** under *1-Click Synthetic Demo Samples* (synthetic dummy PII — no real personal data).
  3. **Test Offline On-Device Mode**: Open Chrome DevTools → Network → check **Offline** (or disconnect Wi-Fi) → click **"Run Local Redact & Triage (PREFER_ON_DEVICE)"**. Observe deterministic PII masking + on-device summary and `AI-Generated · ON_DEVICE` (or `LOCAL_DETERMINISTIC_ONLY` fallback if Nano is not downloaded) and `Raw PII Sent: 0 B · Image Sent: 0 B` in the Telemetry HUD.
  4. **Test Cloud Escalation**: Re-enable network → inspect the **"Side-by-Side"** or **"Outbound JSON"** view in Pane 2 to confirm zero raw PII exists in the payload → click **"Approve & Escalate Sanitized Text to Cloud (PREFER_IN_CLOUD)"**. Observe Firebase App Check + `IN_CLOUD` structured risk cards and toggle **"Local Rehydration"** to map results back to local context.
  5. *(Optional local verification)*: Clone the repo, copy `.env.example` to `.env` with your Firebase Spark Web config + App Check debug token, and run `npm install && npm run verify`.

---

## 9. Open-source license URL
- **Public GitHub Repo**: `https://github.com/vividori55790/build-hybrid-ai-2026` *(TBD: confirm exact repo name on push)*
- **Open-Source License File URL (Apache-2.0)**: `https://github.com/vividori55790/build-hybrid-ai-2026/blob/main/LICENSE`
