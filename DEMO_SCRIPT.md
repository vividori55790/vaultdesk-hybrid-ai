# VaultDesk Demo Video Script (<= 2:50, English, 15-Second Hook)

> **Compliance & Official Rules Check**:
> - Max length: **<= 3:00** (script targets **2:35** so there is zero risk of cutoff).
> - Language: English narration + crisp on-screen callouts.
> - Only synthetic dummy data shown (RFC 2606 `example.com`, `555-01xx`, invalid SSN `000-00-0000`, synthetic receipt PNG).
> - Never make overstated regulatory certification or absolute leakage-prevention claims; emphasize best-effort deterministic firewall + human Payload Inspector + explicit cloud gate.

---

## [0:00 – 0:15] 15-Second Wow Hook (Offline On-Device Proof)
- **Visual**: Split screen — Chrome DevTools Network tab set to **Offline** on the right; VaultDesk Workbench on the left.
- **Action**: Click **"Load Sample: Freelance Contract"** (synthetic dummy data), then click **"Run Local Redact & Triage"**.
- **HUD Callout**: Telemetry HUD lights up `AI-Generated · ON_DEVICE` (or `LOCAL_DETERMINISTIC_ONLY` if Nano unavailable), `Raw PII Sent to Cloud: 0 B`, `Image Bytes Sent: 0 B`, `0ms network egress`.
- **Narration**:
  > "Every day, people paste confidential contracts, medical notes, and receipts into cloud AI chats—losing privacy and failing completely offline. This is **VaultDesk**, built with Firebase AI Logic Hybrid Inference. Watch: our browser is completely offline. With one click, VaultDesk redacts sensitive identifiers locally and runs Gemini Nano right on-device—zero bytes leave the browser."

---

## [0:15 – 0:55] Multimodal Offline Scan + Manual Redaction Override
- **Visual**: Load the built-in **Synthetic Receipt PNG** (or drag-and-drop a JPEG/PNG). Show magic-byte & size validation badge and token budget meter (`9,216` on-device limit).
- **Action**:
  1. Run local multimodal triage (`InferenceMode.PREFER_ON_DEVICE`).
  2. Switch to the **Outbound Payload Inspector** (center pane) showing side-by-side raw vs. sanitized text (`[PERSON_1]`, `[EMAIL_1]`, `[IBAN_1]`).
  3. Demonstrate **Manual Redaction Override**: type a custom project codename (`Project Borealis`) into Custom Redact Term and toggle an individual token.
- **Narration**:
  > "VaultDesk supports both text and JPEG/PNG document images locally via Chrome's Prompt API and Gemini Nano. Because automated regex is best-effort, our Payload Inspector shows you the exact sanitized JSON side-by-side and lets you add manual redaction overrides before anything can leave your machine."

---

## [0:55 – 1:45] Explicit Cloud Escalation + Firebase App Check & Remote Config
- **Visual**: Uncheck **Offline** in DevTools. Point out the disabled/gated state until user explicitly clicks **"Approve & Escalate Sanitized Text to Cloud"**. Show Telemetry HUD updating with `AI-Generated · IN_CLOUD`, `inferenceSource: IN_CLOUD`, `App Check: Active`, `Remote Config: Synced`.
- **Action**:
  1. Click **"Approve & Escalate Sanitized Text to Cloud"**.
  2. Show structured Risk Audit Cards returned from `firebase/ai` (`GoogleAIBackend`, `InferenceMode.PREFER_IN_CLOUD`, `responseSchema` + Zod validation).
  3. Toggle **Local Rehydration** ON/OFF to restore `[PERSON_1]` context locally in-browser without ever sending raw PII to the cloud.
- **Narration**:
  > "Now suppose we need deep multi-clause risk analysis beyond a small local context window. We restore the network, verify in the Payload Inspector that zero raw PII or image bytes are attached, and explicitly approve cloud escalation. Firebase AI Logic routes the compile-time branded `SanitizedPayload` to Cloud Gemini, protected by Firebase App Check and configured via Remote Config. The structured JSON response is validated with Zod and re-hydrated locally inside the browser."

---

## [1:45 – 2:20] Transparency, Compliance & Power User Features
- **Visual**: Highlight AI output labels, non-advice disclaimer banner, Privacy Notice modal, Export Audit Report (JSON/Markdown), and **"Wipe Session"** button.
- **Narration**:
  > "Every card clearly displays its `inferenceSource` and non-advice disclaimer. Users can export a machine-readable audit report with AI provenance metadata—or wipe all in-memory session state in one click, with zero server storage."

---

## [2:20 – 2:35] Closing & Tech Summary
- **Visual**: Quick architecture slide / `npm run verify` terminal output passing (`tsc --noEmit`, Vitest 0-byte leak tests, Vite build, static compliance audit).
- **Narration**:
  > "VaultDesk turns Firebase AI Logic hybrid inference into a verifiable privacy boundary on the Firebase Spark free tier. Built with strict TypeScript, Zod, and Google Antigravity. Thank you!"
