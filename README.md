# VaultDesk — Zero-Leak Privacy-First Hybrid AI Document Workbench

> Built for **#BuildHybridAI 2026** (`Best Web/Chrome App` + Grand Prize tracks) using **Firebase AI Logic (`firebase/ai`)**, **Firebase App Check**, **Firebase Remote Config**, **Chrome Built-in AI (Gemini Nano)**, **Strict TypeScript**, and **Zod**.

## Overview

VaultDesk separates **privacy-critical document inspection** from **cloud reasoning** inside a single client-side workbench:

1. **Local Privacy Firewall & Offline Triage (`InferenceMode.PREFER_ON_DEVICE`)**:
   - Runs best-effort deterministic PII detection (emails, international/KR phone numbers, SSNs, Korean RRNs, Luhn-checked payment cards, IBAN/bank accounts, contextual person names) + **Manual Redaction Overrides** strictly in-memory.
   - Processes text and magic-byte-verified PNG/JPEG document images on-device via Chrome Gemini Nano (`PREFER_ON_DEVICE`), falling back honestly to `LOCAL_DETERMINISTIC_ONLY` when offline without Nano.
2. **Human-in-the-Loop Outbound Payload Inspector**:
   - Displays side-by-side redacted diffs and exact outbound JSON (`0 B` raw PII, `0 B` images) with per-token toggle switches before any cloud call can execute.
3. **App-Check-Protected Cloud Escalation (`InferenceMode.PREFER_IN_CLOUD`)**:
   - Accepts only the compile-time branded `SanitizedPayload` type, invokes Cloud Gemini via `GoogleAIBackend` (Firebase **Spark Free Tier** — no Vertex/Blaze billing required), validates structured JSON responses with **Zod**, and supports in-browser **Local Rehydration**.
4. **Compliance, Transparency & Audit Export**:
   - Ephemeral in-memory processing with one-click **Wipe Session**, advance AI usage notices, `inferenceSource` telemetry badges, non-advice disclaimers, and machine-readable JSON/Markdown provenance report export.

## Quick Start ($0 Cost)

```bash
npm install
cp .env.example .env   # Optional: add Firebase Spark Web config + App Check debug token
npm run dev
```

### One-Command Verification

```bash
npm run verify
```

Runs:
1. `tsc --noEmit` (Strict TypeScript: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noFallthroughCasesInSwitch`)
2. `vitest run` (PII firewall 0-byte leak tests, boundary/magic-byte/timeout/Zod tests, hybrid router tests, UI integration tests)
3. `vite build` (Production bundle)
4. `node scripts/verify-rules.mjs` (SDK runtime checks, zero Vertex/Blaze check, zero `any`/empty `catch` check, production debug-token leak check, compliance deliverables check)

## Key Modules

- `src/lib/errors.ts` & `src/lib/schemas.ts` — Typed `Result<T, AppError>` + Zod boundary validation + PNG/JPEG magic-byte & token budget guards
- `src/lib/firebaseClient.ts` — Firebase Spark (`GoogleAIBackend`), prod-safe App Check, Remote Config
- `src/lib/piiFirewall.ts` — Deterministic + manual PII redaction, `SanitizedPayload` branded type, 0 B leak verification, local rehydration
- `src/lib/hybridRouter.ts` — `PREFER_ON_DEVICE` / `PREFER_IN_CLOUD` router + `inferenceSource` telemetry
- `src/components/TelemetryHud.tsx` — Live HUD (`inferenceSource`, latency, 0 B leak counter, App Check, Remote Config, Nano warmup)
- `src/components/ErrorBoundary.tsx` & `src/components/ComplianceModal.tsx` — Crash recovery & Privacy/AI Transparency controls
- `src/App.tsx` & `src/components/{InputPane,FirewallPane,AuditPane}.tsx` — Responsive 3-pane workbench

## AI Usage Disclosure

- **Runtime AI Models**: VaultDesk uses **Chrome Built-in AI (Gemini Nano)** on-device (`InferenceMode.PREFER_ON_DEVICE`) for local document triage and **Firebase AI Logic (Google AI Gemini Developer API)** (`InferenceMode.PREFER_IN_CLOUD`) for explicit user-approved cloud risk analysis on sanitized text only. Every AI output is clearly labeled with its `inferenceSource`.
- **AI-Assisted Development**: Architecture refinement, TypeScript/React implementation, tests, and documentation were developed with AI coding assistance (**Google Antigravity** & **Google Gemini**) and reviewed, tested, and verified by the author.

## License & Privacy

- **License**: [Apache-2.0](./LICENSE)
- **Privacy Policy**: [PRIVACY.md](./PRIVACY.md)
- **Disclaimer**: Informational risk triage only — NOT legal, medical, or financial advice.
