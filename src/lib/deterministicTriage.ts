import { type LocalTriageOutput } from './schemas';
import { type FirewallSession } from './piiFirewall';

/**
 * Genuine deterministic fallback analyzer used ONLY when Chrome Gemini Nano is unavailable
 * and cloud escalation is offline or unapproved. Never pretends to be LLM output:
 * UI and reports transparently label it `LOCAL_DETERMINISTIC_ONLY`.
 */
export function runDeterministicTriage(
  session: FirewallSession,
  hasImage: boolean,
): LocalTriageOutput {
  const text = session.sanitizedPayload.sanitizedText;
  const lower = text.toLowerCase();

  let documentType = 'General Sensitive Document';
  if (/(agreement|indemnity|contractor|termination|non-compete|intellectual property)/i.test(text)) {
    documentType = 'Contract / Legal Agreement';
  } else if (/(patient|physician|consultation|blood pressure|outpatient|symptoms)/i.test(text)) {
    documentType = 'Clinical / Medical Note';
  } else if (/(expense|cardholder|duplicate charge|receipt|invoice|settlement|reimbursement)/i.test(text)) {
    documentType = 'Financial / Expense Statement';
  } else if (hasImage) {
    documentType = 'Document Image Scan';
  }

  const observations: string[] = [];

  if (session.sanitizedPayload.redactionCount > 0) {
    const activeCats = Object.entries(session.sanitizedPayload.categories)
      .filter(([, count]) => count > 0)
      .map(([cat, count]) => `${cat} (${count})`)
      .join(', ');
    observations.push(
      `Local firewall redacted ${session.sanitizedPayload.redactionCount} sensitive span(s) across: ${activeCats}.`,
    );
  } else {
    observations.push('No standard PII regex patterns detected; inspect text manually before cloud escalation.');
  }

  if (/(unlimited|indemnify|without any liability cap|withhold|offset|non-compete)/i.test(lower)) {
    observations.push('Detected high-risk contractual phrasing (indemnity, unilateral offset, or non-compete).');
  }
  if (/(duplicate charge|unapproved|missing itemized receipt|auto-renew)/i.test(lower)) {
    observations.push('Detected financial policy/anomaly markers (potential duplicate charge or unapproved renewal).');
  }
  if (/(urgent|sudden vision|numbness|fever|follow-up)/i.test(lower)) {
    observations.push('Detected clinical follow-up or urgent escalation triggers in note text.');
  }
  if (hasImage) {
    observations.push(
      'Image artifact held locally in browser memory (0 bytes transmitted to cloud). Enable Chrome Gemini Nano for on-device multimodal OCR.',
    );
  }

  const hasHighTrigger =
    /(unlimited|indemnify|without any liability cap|duplicate charge|unapproved|sudden vision|numbness)/i.test(
      lower,
    );
  const urgency: LocalTriageOutput['urgency'] = hasHighTrigger
    ? 'high'
    : session.sanitizedPayload.redactionCount > 0
      ? 'medium'
      : 'low';

  const summary = `Deterministic local scan classified this input as "${documentType}" with ${session.sanitizedPayload.redactionCount} locally redacted identifier occurrence(s) (${session.rawPiiSentBytes} B raw PII leaked).`;

  const recommendedNextStep =
    'Inspect the sanitized JSON in the Outbound Payload Inspector, add any manual redaction overrides if needed, and approve Cloud Escalation for deep clause-level reasoning.';

  return {
    documentType,
    summary,
    urgency,
    keyObservations: observations.slice(0, 6),
    recommendedNextStep,
  };
}
