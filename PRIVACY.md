# Privacy Notice & Data Handling Policy — VaultDesk

Last Updated: 2026-11-26

VaultDesk is an open-source, privacy-first hybrid AI document triage workbench designed to minimize external data exposure while giving users explicit, auditable control over what leaves their browser.

## 1. Ephemeral In-Memory Processing (Zero Server Storage)
- **No VaultDesk backend database**: VaultDesk does not store, log, or retain your documents, uploaded images, detected identifiers, or AI outputs on any application server.
- **No persistent browser storage of document content**: Sensitive document text, uploaded JPEG/PNG bytes, and redaction token mappings are held strictly in volatile React/JavaScript memory during your active session and are not written to `localStorage`, `sessionStorage`, or `IndexedDB`.
- **One-click Wipe Session**: Clicking **Wipe Session** immediately clears all document text, uploaded image buffers, token maps, and AI responses from memory. Closing or refreshing the browser tab also discards all session state.

## 2. On-Device vs. Optional Cloud Escalation
- **Local Privacy Firewall**: Deterministic PII detection (emails, international/KR phone numbers, SSNs, Luhn-checked payment card numbers, IBAN/account patterns) and manual redaction overrides run 100% locally in your browser.
- **On-Device AI (`PREFER_ON_DEVICE`)**: When Chrome Built-in AI (**Gemini Nano**) is available, local document triage and image reading execute inside your browser without sending document content or images to external servers.
- **Explicit Cloud Escalation Gate (`PREFER_IN_CLOUD`)**: Cloud Gemini requests through **Firebase AI Logic (`GoogleAIBackend`)** are **never** triggered silently for sensitive documents without your review. You must inspect the sanitized JSON payload in the **Outbound Payload Inspector** and click **Approve & Escalate Sanitized Text** before any cloud request is sent.
- **Zero-Image Cloud Guarantee for Escalation**: Uploaded images are processed only during local triage and are never attached to cloud escalation payloads.

## 3. Third-Party Services Used When Cloud Escalation Is Enabled
When configured with a Firebase Spark project and triggered by your explicit consent:
- **Firebase AI Logic (Gemini Developer API)**: Receives only the sanitized text payload you approved (or, if on-device Nano is unavailable during `PREFER_ON_DEVICE` triage and you opt in to cloud fallback, the explicitly approved sanitized text). Subject to Google/Firebase terms and privacy policies.
- **Firebase App Check**: Verifies authentic app requests using reCAPTCHA v3/Enterprise in production (or a local debug provider during development only) to protect the API from abuse.
- **Firebase Remote Config**: Fetches non-personal feature flags and model thresholds (e.g., cloud model name, token budget limits, timeout settings).

## 4. Honest Security Boundaries & Limitations
- Automated deterministic pattern matching is **best-effort** and cannot guarantee detection of all domain-specific secrets, non-standard names, or visual PII inside images.
- **Human Review Required**: Always inspect the Outbound Payload Inspector and apply **Manual Redaction Overrides** for any remaining sensitive terms before approving cloud escalation.
- VaultDesk is not a certified HIPAA, SOC 2, or legal compliance product and does not replace qualified legal, medical, or financial counsel.

## 5. AI Transparency & Non-Advice Notice
- In alignment with **Korea AI Basic Act Art. 31** and **EU AI Act Art. 50**, VaultDesk displays advance notice of generative AI usage, labels every AI output with its exact `inferenceSource` (`ON_DEVICE`, `IN_CLOUD`, or `LOCAL_DETERMINISTIC_ONLY`), and embeds machine-readable provenance metadata in exported reports.
- All outputs are for **informational risk triage only** and do not constitute legal, medical, or financial advice.

## 6. Contact & Deletion Requests
Because VaultDesk stores no personal data on any server, there is no server-side profile to delete. Use the in-app **Wipe Session** control or close your browser tab to erase all in-memory session state immediately.
