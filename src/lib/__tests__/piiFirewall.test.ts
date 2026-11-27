import { describe, expect, it } from 'vitest';
import { buildFirewallSession, isValidLuhn, rehydrateText } from '../piiFirewall';
import { SYNTHETIC_SAMPLES } from '../samples';

describe('piiFirewall', () => {
  it('validates Luhn card numbers accurately and rejects non-Luhn digit strings', () => {
    expect(isValidLuhn('4111111111111111')).toBe(true);
    expect(isValidLuhn('4111111111111112')).toBe(false);
    expect(isValidLuhn('123456')).toBe(false);
  });

  it('redacts 100% of detected PII across all three synthetic samples with 0 bytes leaked', () => {
    for (const sample of SYNTHETIC_SAMPLES) {
      const session = buildFirewallSession(sample.content, [sample.suggestedManualTerm]);
      expect(session.leakedActiveCount).toBe(0);
      expect(session.rawPiiSentBytes).toBe(0);
      expect(session.sanitizedPayload.redactionCount).toBeGreaterThan(0);
      expect(session.sanitizedPayload.imageBytesIncluded).toBe(0);
      expect(session.sanitizedPayload.sanitizedText).not.toContain(sample.suggestedManualTerm);
    }
  });

  it('detects international phones, Korean RRN, SSN, IBAN, Luhn cards, and contextual names', () => {
    const input = [
      'Client: Alex Taylor',
      '성명: 박지민',
      'Email: alex.taylor@example.com',
      'Phone: +1-555-014-8821 / 010-0000-0101',
      'SSN: 000-00-0000',
      'RRN: 990101-1234567',
      'Card: 4111-1111-1111-1111',
      'IBAN: DE89370400440532013000',
      'Tracking ID: 1234567890123456', // fails Luhn, should NOT be flagged as CARD
    ].join('\n');

    const session = buildFirewallSession(input);
    expect(session.leakedActiveCount).toBe(0);
    expect(session.rawPiiSentBytes).toBe(0);
    expect(session.sanitizedPayload.sanitizedText).toContain('[PERSON_1]');
    expect(session.sanitizedPayload.sanitizedText).toContain('[EMAIL_1]');
    expect(session.sanitizedPayload.sanitizedText).toContain('[SSN_1]');
    expect(session.sanitizedPayload.sanitizedText).toContain('[KR_RRN_1]');
    expect(session.sanitizedPayload.sanitizedText).toContain('[CARD_1]');
    expect(session.sanitizedPayload.sanitizedText).toContain('[IBAN_1]');
    expect(session.sanitizedPayload.sanitizedText).toContain('1234567890123456');
  });

  it('supports manual redaction overrides and per-token enable/disable toggling', () => {
    const raw = 'Project Borealis for alex.taylor@example.com on Project Borealis.';
    const sessionAll = buildFirewallSession(raw, ['Project Borealis']);
    expect(sessionAll.sanitizedPayload.sanitizedText).toBe('[CUSTOM_1] for [EMAIL_1] on [CUSTOM_1].');
    expect(sessionAll.leakedActiveCount).toBe(0);

    const disabled = new Set<string>(['[CUSTOM_1]']);
    const sessionToggled = buildFirewallSession(raw, ['Project Borealis'], disabled);
    expect(sessionToggled.sanitizedPayload.sanitizedText).toBe(
      'Project Borealis for [EMAIL_1] on Project Borealis.',
    );
    expect(sessionToggled.leakedActiveCount).toBe(0);
  });

  it('rehydrates sanitized cloud output back to local identifiers in-browser', () => {
    const raw = 'Client: Alex Taylor\nEmail: alex.taylor@example.com';
    const session = buildFirewallSession(raw);
    const cloudSummary = 'Clause creates unlimited liability for [PERSON_1] ([EMAIL_1]).';
    const rehydrated = rehydrateText(cloudSummary, session.entries);

    expect(rehydrated.fullText).toBe(
      'Clause creates unlimited liability for Alex Taylor (alex.taylor@example.com).',
    );
    expect(rehydrated.segments.some((s) => s.kind === 'restored' && s.text === 'Alex Taylor')).toBe(
      true,
    );
  });

  it('supports user-chosen semantic labels (ORG, PROJECT) across large ~9,216-token documents with 0 B leak', () => {
    const clause =
      'Agreement between Northstar Digital LLC and Vendor on Project Borealis with unlimited liability.\n';
    const largeDoc = clause.repeat(320); // ~31,000 chars (~8,800 tokens)
    const session = buildFirewallSession(largeDoc, [
      { term: 'Northstar Digital LLC', category: 'ORG' },
      { term: 'Project Borealis', category: 'PROJECT' },
    ]);

    expect(session.sanitizedPayload.categories.ORG).toBe(320);
    expect(session.sanitizedPayload.categories.PROJECT).toBe(320);
    expect(session.sanitizedPayload.sanitizedText).not.toContain('Northstar Digital LLC');
    expect(session.sanitizedPayload.sanitizedText).not.toContain('Project Borealis');
    expect(session.leakedActiveCount).toBe(0);

    const rehydrated = rehydrateText('Risk found for [ORG_1] on [PROJECT_1].', session.entries);
    expect(rehydrated.fullText).toBe('Risk found for Northstar Digital LLC on Project Borealis.');
  });

  it('generalizes identifying action verbs, exact dates, and exact amounts when De-Specificity Shield is enabled', () => {
    const raw =
      'On 2026-03-14, Client: Maya Lin wired $47,382.50 and terminated the agreement with unlimited liability.';
    const session = buildFirewallSession(raw, [], new Set(), { deSpecificityShield: true });

    expect(session.sanitizedPayload.sanitizedText).not.toContain('2026-03-14');
    expect(session.sanitizedPayload.sanitizedText).not.toContain('wired');
    expect(session.sanitizedPayload.sanitizedText).not.toContain('$47,382.50');
    expect(session.sanitizedPayload.sanitizedText).not.toContain('terminated');
    expect(session.sanitizedPayload.sanitizedText).toContain('unlimited liability');
    expect(session.sanitizedPayload.sanitizedText).toContain('[DATE_Q1_2026_1]');
    expect(session.sanitizedPayload.sanitizedText).toContain('[TRANSFER_1]');
    expect(session.sanitizedPayload.sanitizedText).toContain('[AMOUNT_~50K_1]');
    expect(session.sanitizedPayload.sanitizedText).toContain('[END_ROLE_1]');
    expect(session.leakedActiveCount).toBe(0);

    const restored = rehydrateText(
      'Review [TRANSFER_1] of [AMOUNT_~50K_1] on [DATE_Q1_2026_1] after [END_ROLE_1].',
      session.entries,
    );
    expect(restored.fullText).toBe(
      'Review wired of $47,382.50 on 2026-03-14 after terminated.',
    );
  });

  it('redacts executive dossier secrets, gov IDs, routing ABA, DOB, IPs & signatories with 0 B leaked', () => {
    const dossier = [
      'Date of Birth: April 14, 1982',
      'Passport Number: US-592847103',
      'Driver’s License: CA-D8492017',
      'Routing Number (ABA): 121000358',
      'SWIFT / BIC Code: FMNBUS33XXX',
      'CVV: 8421',
      'Tax Identification Number (TIN): 94-3829104',
      'Primary Care Physician: Dr. Elena Shaw (+1 415-555-0192)',
      'Temporary SSO Password: Tr0ub4dor&3!Apex2026#',
      'VPN Static IP Whitelist: 198.51.100.42',
      'AWS Production Root Access Key ID: AKIAIOSFODNN7EXAMPLE',
      'AWS Secret Access Key: wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      'Database Connection String: postgresql://admin_prod:P@ssw0rd!2026@db.example.com:5432/core_ledger',
      'Authorized Signatory: Marcus Vance, Chief Compliance Officer',
    ].join('\n');

    const session = buildFirewallSession(dossier);
    const out = session.sanitizedPayload.sanitizedText;

    expect(session.leakedActiveCount).toBe(0);
    expect(session.rawPiiSentBytes).toBe(0);
    expect(out).toContain('Routing Number (ABA): [IBAN_1]');
    expect(out).not.toContain('121000358');
    expect(out).not.toContain('April 14, 1982');
    expect(out).not.toContain('US-592847103');
    expect(out).not.toContain('CA-D8492017');
    expect(out).not.toContain('FMNBUS33XXX');
    expect(out).not.toContain('8421');
    expect(out).not.toContain('94-3829104');
    expect(out).not.toContain('415-555-0192');
    expect(out).not.toContain('Tr0ub4dor&3!Apex2026#');
    expect(out).not.toContain('198.51.100.42');
    expect(out).not.toContain('AKIAIOSFODNN7EXAMPLE');
    expect(out).not.toContain('wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY');
    expect(out).not.toContain('P@ssw0rd!2026');
    expect(out).not.toContain('Marcus Vance');
    expect(out).toContain('[PHONE_1]');
  });

  it('does not falsely report raw PII leak when short custom terms like ID or CA appear inside redaction token names', () => {
    const raw = 'Card: 4111-1111-1111-1111\nState: CA\nCode: ID';
    const session = buildFirewallSession(raw, ['CA', 'ID']);
    expect(session.sanitizedPayload.sanitizedText).toContain('[CARD_1]');
    expect(session.leakedActiveCount).toBe(0);
    expect(session.rawPiiSentBytes).toBe(0);
  });
});
