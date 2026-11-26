import { type CloudEscalationResult, type LocalTriageResult } from './hybridRouter';
import { type FirewallSession } from './piiFirewall';
import { NON_ADVICE_DISCLAIMER } from './schemas';

export interface ProvenanceAuditReport {
  readonly schemaVersion: '1.0.0';
  readonly tool: 'VaultDesk';
  readonly generatedAt: string;
  readonly aiGenerated: boolean;
  readonly inferenceSource: string;
  readonly model: string;
  readonly disclaimer: string;
  readonly privacySummary: {
    readonly redactionCount: number;
    readonly activeTokenCount: number;
    readonly categories: FirewallSession['sanitizedPayload']['categories'];
    readonly rawPiiSentToCloudBytes: number;
    readonly imageBytesSentToCloud: 0;
  };
  readonly sanitizedTextPreview: string;
  readonly localTriage: {
    readonly inferenceSource: string;
    readonly model: string;
    readonly aiGenerated: boolean;
    readonly latencyMs: number;
    readonly output: LocalTriageResult['output'];
  } | null;
  readonly cloudAudit: {
    readonly inferenceSource: string;
    readonly model: string;
    readonly aiGenerated: boolean;
    readonly latencyMs: number;
    readonly audit: CloudEscalationResult['audit'];
  } | null;
}

export function buildProvenanceReport(
  session: FirewallSession,
  localTriage: LocalTriageResult | null,
  cloudAudit: CloudEscalationResult | null,
): ProvenanceAuditReport {
  const primaryResult = cloudAudit ?? localTriage;
  const aiGenerated = Boolean(localTriage?.aiGenerated || cloudAudit?.aiGenerated);

  return {
    schemaVersion: '1.0.0',
    tool: 'VaultDesk',
    generatedAt: new Date().toISOString(),
    aiGenerated,
    inferenceSource: primaryResult ? primaryResult.inferenceSource : 'local_deterministic_only',
    model: primaryResult ? primaryResult.modelName : 'Deterministic Local Privacy Firewall',
    disclaimer: NON_ADVICE_DISCLAIMER,
    privacySummary: {
      redactionCount: session.sanitizedPayload.redactionCount,
      activeTokenCount: session.sanitizedPayload.activeTokenCount,
      categories: session.sanitizedPayload.categories,
      rawPiiSentToCloudBytes: session.rawPiiSentBytes,
      imageBytesSentToCloud: 0,
    },
    sanitizedTextPreview: session.sanitizedPayload.sanitizedText,
    localTriage: localTriage
      ? {
          inferenceSource: localTriage.inferenceSource,
          model: localTriage.modelName,
          aiGenerated: localTriage.aiGenerated,
          latencyMs: localTriage.latencyMs,
          output: localTriage.output,
        }
      : null,
    cloudAudit: cloudAudit
      ? {
          inferenceSource: cloudAudit.inferenceSource,
          model: cloudAudit.modelName,
          aiGenerated: cloudAudit.aiGenerated,
          latencyMs: cloudAudit.latencyMs,
          audit: cloudAudit.audit,
        }
      : null,
  };
}

export function formatReportAsMarkdown(report: ProvenanceAuditReport): string {
  const lines: string[] = [
    '# VaultDesk Provenance & Risk Triage Report',
    '',
    `- **Generated At**: ${report.generatedAt}`,
    `- **AI Generated**: ${report.aiGenerated ? 'true' : 'false'}`,
    `- **Primary Inference Source**: \`${report.inferenceSource}\``,
    `- **Model**: ${report.model}`,
    `- **Raw PII Sent to Cloud**: ${report.privacySummary.rawPiiSentToCloudBytes} bytes`,
    `- **Image Bytes Sent to Cloud**: ${report.privacySummary.imageBytesSentToCloud} bytes`,
    `- **Redactions Applied**: ${report.privacySummary.redactionCount} (${report.privacySummary.activeTokenCount} unique active tokens)`,
    '',
    `> **Disclaimer**: ${report.disclaimer}`,
    '',
  ];

  if (report.localTriage) {
    lines.push('## Local Triage Output');
    lines.push(`- **Source**: \`${report.localTriage.inferenceSource}\` (${report.localTriage.latencyMs} ms)`);
    lines.push(`- **Document Type**: ${report.localTriage.output.documentType}`);
    lines.push(`- **Urgency**: ${report.localTriage.output.urgency.toUpperCase()}`);
    lines.push(`- **Summary**: ${report.localTriage.output.summary}`);
    lines.push('- **Key Observations**:');
    for (const obs of report.localTriage.output.keyObservations) {
      lines.push(`  - ${obs}`);
    }
    lines.push('');
  }

  if (report.cloudAudit) {
    lines.push('## Cloud Escalation Risk Audit (Sanitized Input Only)');
    lines.push(`- **Source**: \`${report.cloudAudit.inferenceSource}\` (${report.cloudAudit.latencyMs} ms)`);
    lines.push(`- **Overall Risk**: ${report.cloudAudit.audit.overallRisk.toUpperCase()} (${report.cloudAudit.audit.riskScore}/100)`);
    lines.push(`- **Executive Summary**: ${report.cloudAudit.audit.executiveSummary}`);
    lines.push('');
    lines.push('### Clause Breakdown');
    for (const clause of report.cloudAudit.audit.clauses) {
      lines.push(`#### ${clause.clauseTitle} [${clause.severity.toUpperCase()}]`);
      lines.push(`- **Finding**: ${clause.summary}`);
      lines.push(`- **Negotiation / Verification Tip**: ${clause.negotiationTip}`);
      if (clause.redactedTokensReferenced.length > 0) {
        lines.push(`- **Sanitized Tokens Referenced**: ${clause.redactedTokensReferenced.join(', ')}`);
      }
      lines.push('');
    }
  }

  lines.push('## Sanitized Payload Snapshot');
  lines.push('```text');
  lines.push(report.sanitizedTextPreview);
  lines.push('```');

  return lines.join('\n');
}
