# Official Devpost Submission Form (1:1 Copy-Paste Draft) — VaultDesk (`#BuildHybridAI 2026`)

> **개발 병행 초안 (Synced with `SPEC.md` & `docs/official-rules-checklist.md`)**: 구현·검증·배포가 진행될수록 실제 수치와 URL만 자동 업데이트되며, 제출 시 아래 항목을 Devpost 폼에 그대로 복사-붙여넣기합니다.

---

## 1. Elevator pitch
Zero-leak multimodal hybrid AI workbench: scan sensitive docs & redact PII offline with Chrome Built-in AI (Gemini Nano / Gemma 4), escalate sanitized text via Firebase AI Logic + App Check.

---

## 2. About the project (Markdown + LaTeX)

### Inspiration
Every day, students, freelancers, and professionals paste confidential contracts, medical summaries, and financial statements directly into cloud AI chats—risking irreversible PII leaks and losing access completely whenever they go offline. We asked a simple architectural question: **what if sensitive data physically never had to leave the browser, while complex multi-clause reasoning still got the full power of cloud Gemini?**

Firebase AI Logic's hybrid inference model made this exact privacy boundary possible inside a single client SDK.

### What it does
**VaultDesk** is a privacy-first hybrid document workbench designed for sensitive real-world documents (contracts, medical notes, financial statements—strictly for informational triage, not legal/medical/financial advice):
1. **Strict Two-Path Architecture (Local Direct `1 → 3` vs. Cloud via Mandatory Firewall `1 → 2 → 3`)**:
   - **Local Direct Path (`0 B` network)**: Runs deterministic PII masking + Chrome Built-in AI (**Gemini Nano / Gemma 4** on-device GPU with live 4-stage progress & token streaming) directly inside the browser—working completely offline with `allowCloudFallback: false` locked in code.
   - **Cloud Deep Audit Path**: Never directly callable from Step 1; always routed through **Step 2 (Cloud Privacy Firewall)** first.
2. **Step 2 Outbound Privacy Firewall, De-Specificity Shield & Human Review Gate**:
   - Combines best-effort deterministic detection (international email/phone, SSN/RRN, Luhn-checked cards, IBAN/ABA routing, AWS keys/secrets, DB URIs, passports/TIN/SWIFT/IPv4), **De-Specificity Shield** (meaning-preserving generalization of identifying verbs, exact dates, and exact figures with local restoration), a **chunked on-device value-only AI mask scanner** (`✨ AI Suggest Masks`), and **Tap-Word Highlighter Sweep** batch redaction (`[CUSTOM]`).
   - Avoids overstating `"0 B Leak"`—displays honest `"Verify First"` / `"0 B Known PII"` indicators and requires an **explicit Human Review Sign-off checkbox** (which auto-resets if the document changes) before Cloud escalation unlocks.
3. **App-Check-Protected Cloud Escalation (`InferenceMode.PREFER_IN_CLOUD`)**:
   - Escalates *only* the compile-time branded `SanitizedPayload` text through **Firebase AI Logic (`GoogleAIBackend`)** using Spark-free GA models (`gemini-3.5-flash-lite` with `gemini-3.8-flash` / `gemini-4-hydrogen` fallback chain), protected by **Firebase App Check** (12s attestation preflight + reCAPTCHA Enterprise in production) and **Firebase Remote Config**.
   - Streams structured JSON live in Step 3's unified 4-stage pipeline (`Verify App Check → Send Masked Text → Cloud Gemini Audit → Validate & Restore`), validates with **Zod**, and re-hydrates original identifiers strictly in browser memory.
4. **Live Hybrid Telemetry Bar & AI Provenance Export**:
   - Compact 1-line bottom Engine Status Bar (`Firewall → On-Device AI → Cloud AI`) reporting honest connectivity (`CONNECTED` / `OFFLINE` / `NOT CONNECTED`), live SDK `inferenceSource` (`ON_DEVICE` vs `IN_CLOUD`), latency (ms), and App Check status, plus Swiss Editorial Privacy Charter modal, JSON/Markdown provenance export, and 1-click **Wipe Session**.

### How I built it
- **Verifiable Language & Defensive Architecture**: Built in **strict TypeScript** (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, zero `any`/`@ts-ignore`), **Zod** runtime boundary validation (uploads, env, AI JSON outputs), typed discriminated-union `Result<T, AppError>` error handling with timeouts, file magic-byte verification, and a React Error Boundary.
- **Frontend**: Responsive 3-Pane Workbench (Vite + React + Tailwind CSS) engineered for real daily use with WCAG 2.1 AA keyboard navigation, color-blind-safe badges, 1-click synthetic sample documents + synthetic receipt PNG, and zero login friction.
- **Hybrid AI Layer (`firebase/ai` v12.5+/v13+)**: Configured `getAI(app, { backend: new GoogleAIBackend() })` on the **Firebase Spark Free Tier** with separate `getGenerativeModel` instances for `InferenceMode.PREFER_ON_DEVICE` (single-turn local text & JPEG/PNG triage via Chrome Prompt API — Gemini Nano / Gemma 4) and `InferenceMode.PREFER_IN_CLOUD` (structured JSON risk analysis via `inCloudParams` + `responseSchema`).
- **Security, Compliance & Verification**: Integrated **Firebase App Check** (reCAPTCHA v3/Enterprise for production, dev-only debug token never bundled in prod) and **Firebase Remote Config**. Built with **Google Antigravity** under a formal `COMPLIANCE.md` governance gate and an automated verification suite (`npm run verify`) covering 0-byte PII leak tests, exception/boundary tests, strict TypeScript checks, production bundling, and static SDK/compliance audits.

### Challenges I ran into
- **On-device vs. cloud API parity**: Chrome's on-device Prompt API supports single-turn generation and structured output differently from cloud chat APIs, requiring clean separation of `onDeviceParams` and `inCloudParams` inside `hybridRouter.ts`.
- **Graceful degradation across browsers**: Not every judge's machine has Chrome Built-in AI (Gemini Nano / Gemma 4) pre-downloaded. We engineered VaultDesk so the deterministic PII firewall always runs locally at 0ms while local triage transparently falls back to deterministic local rules (`allowCloudFallback: false`) and Cloud Deep Audit always requires Step 2 Firewall approval with crystal-clear `inferenceSource` telemetry.

### Accomplishments that I'm proud of
- Turning hybrid inference from a "nice-to-have fallback" into a **verifiable privacy architecture** where on-device execution and cloud escalation each solve a problem the other cannot.
- Proving 100% Spark Free Tier operation with zero server infrastructure and a one-command automated verification suite (`npm run verify`).

### What I learned
- Combining `InferenceMode.PREFER_ON_DEVICE`, `result.response.inferenceSource`, and `Firebase App Check` eliminates the need to embed Gemini API keys in web clients while unlocking genuine offline + privacy-preserving UX.

### AI Usage Disclosure
- **Runtime AI**: Uses Chrome Built-in AI (Gemini Nano) for optional on-device triage and Firebase AI Logic (`GoogleAIBackend` Gemini models) for explicit user-approved cloud risk analysis on sanitized text only; every result surfaces its live `inferenceSource` badge and machine-readable provenance metadata.
- **Development Process**: Developed with AI coding assistance (**Google Antigravity** & **Google Gemini**); all architecture decisions, security boundaries, strict TypeScript/Zod contracts, automated tests (`npm run verify`), and UI reviews were directed and verified by the author.

### What's next
- Expanding on-device multimodal image redaction (JPEG/PNG receipt & ID masking via Chrome Built-in AI image input) and a Chrome Extension side-panel mode for redacting sensitive text before pasting into any web app.

---

## 3. Built with (Tags, <= 25)
firebase, firebase-ai-logic, gemini-nano, gemini, firebase-app-check, firebase-remote-config, chrome-built-in-ai, hybrid-ai, typescript, react, vite, tailwindcss, vitest, privacy, google-antigravity

---

## 4. Demo video URL
- **Allowed platforms**: YouTube (**Public** — required by Official Rules §6, no password, **<= 3 min**, English or English subtitles, no third-party logos/trademarks or copyrighted music)
- **URL**: `TBD_YOUTUBE_URL`

---

## 5. Image gallery (3:2 ratio, <= 5 MB, JPG/PNG/GIF)
1. `docs/gallery/01-vaultdesk-00m04s-00m10s.gif` — Frameless 3D Privacy Hero & Editorial Light/Dark Showcase (1.48 MB)
2. `docs/gallery/02-vaultdesk-00m10s-00m17s.gif` — Dropzone-First Document Load & Local Private Triage Entry (1.40 MB)
3. `docs/gallery/03-vaultdesk-00m17s-00m32s.gif` — Step 2 Cloud Privacy Firewall, De-Specificity Shield & Tap-Word Highlighter Batch (1.42 MB)
4. `docs/gallery/04-vaultdesk-00m32s-01m16s.gif` — On-Device Value-Only AI Mask Scanner & Mandatory Human Review Gate (1.00 MB)
5. `docs/gallery/05-vaultdesk-01m16s-02m02s.gif` — App-Check-Protected Cloud Deep Audit (`IN_CLOUD`), 4-Stage Live Progress & Local Rehydration (2.39 MB)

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
2. **`src/lib/hybridRouter.ts`** uses **`getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, ... })`** to execute privacy-preserving local document triage on Chrome's Built-in AI (**Gemini Nano / Gemma 4**, working even offline), and **`InferenceMode.PREFER_IN_CLOUD`** with structured JSON output (`inCloudParams`) to escalate *only* locally-sanitized text to cloud Gemini (`gemini-3.5-flash-lite`) for deep clause risk analysis.
3. **`src/components/TelemetryHud.tsx`** reads the official **`result.response.inferenceSource`** property (`ON_DEVICE` vs `IN_CLOUD`) on every request to verify hybrid routing live in the UI.

---

## 8. Working demo URL & Testing instructions
- **Working demo URL**: `https://vaultdesk-b018d.web.app`
- **Testing instructions** *(no secrets or private credentials required)*:
  1. Open the hosted URL in **Chrome Desktop (v139+)** (no sign-in required) and accept the first-use **Privacy & AI Notice** modal.
  2. Click **"Try Sample Contract (1-Click)"** (or drag a sample card / drop a `.txt`, `.md`, `.png`, `.jpg` file onto the Step 1 dropzone — synthetic dummy PII only).
  3. **Test Offline On-Device Mode (Step 1 → Step 3)**: Open Chrome DevTools → Network → check **Offline** → click **"Run Local Private Triage"**. Watch the 4-stage On-Device GPU progress cards and live stream finish with `AI-Generated · ON_DEVICE` (or transparent local deterministic fallback if Nano/Gemma 4 is not downloaded) and `Raw PII Sent: 0 B · Image Sent: 0 B`.
  4. **Test Cloud Escalation (Step 1 → Step 2 Firewall → Step 3)**: Re-enable network → click **"Continue to Cloud Firewall (Step 2)"** → optionally run **`✨ AI Suggest Masks`** (on-device value-only scan) or sweep words with **`Tap-Word Pick`** → tick the mandatory **Human Review Sign-off checkbox** → click **"Approve Masked Text & Run Cloud Deep Audit"**. Watch Step 3's 4-stage Cloud live progress (`Verify App Check → Send Masked Text → Cloud Gemini Audit → Validate & Restore`) complete with `IN_CLOUD` structured risk cards and toggle **"Local Rehydration"** ON/OFF.
  5. *(Optional local verification)*: Clone the repo, copy `.env.example` to `.env` with your Firebase Spark Web config + App Check debug token, and run `npm install && npm run verify`.

---

## 9. Open-source license URL
- **Public GitHub Repo**: `https://github.com/vividori55790/vaultdesk-hybrid-ai`
- **Open-Source License File URL (Apache-2.0)**: `https://github.com/vividori55790/vaultdesk-hybrid-ai/blob/main/LICENSE`
