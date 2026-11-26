/**
 * 100% Synthetic Dummy Documents & Synthetic Receipt PNG Generator.
 * Strictly uses RFC 2606 domains (example.com / example.org / example.net),
 * 555-01xx / 010-0000-xxxx dummy phones, invalid SSN 000-00-0000,
 * and standard public test Visa 4111-1111-1111-1111. Zero real PII.
 */

export interface SyntheticSampleDoc {
  readonly id: 'contract' | 'medical' | 'expense';
  readonly label: string;
  readonly badge: string;
  readonly description: string;
  readonly suggestedManualTerm: string;
  readonly content: string;
}

export const SYNTHETIC_SAMPLES: readonly SyntheticSampleDoc[] = [
  {
    id: 'contract',
    label: 'Freelance Contract',
    badge: 'Legal Triage',
    description: 'Independent contractor agreement with IP assignment, indemnity, and payment clauses.',
    suggestedManualTerm: 'Project Borealis',
    content: `INDEPENDENT CONTRACTOR AGREEMENT (SYNTHETIC DEMO)
Client: Northstar Labs Ltd. (Contact: Jordan Mercer)
Contractor: Alex Taylor
Email: alex.taylor@example.com
Phone: +1-555-014-8821
Tax ID / SSN: 000-00-0000
Settlement IBAN: DE89370400440532013000
Internal Initiative: Project Borealis

1. SCOPE & DELIVERABLES
Contractor shall deliver the frontend prototype for Project Borealis by December 15, 2026.

2. PAYMENT TERMS (NET 60 + SET-OFF)
Client shall pay $4,800 USD within sixty (60) days of invoice acceptance. Client reserves the unilateral right to withhold or offset any disputed amounts indefinitely without interest.

3. UNLIMITED INDEMNITY & INTELLECTUAL PROPERTY
Contractor assigns all worldwide intellectual property, including pre-existing personal helper libraries created prior to this Agreement, to Client upon creation. Contractor agrees to indemnify Client against all third-party claims without any liability cap.

4. TERMINATION & NON-COMPETE
Client may terminate immediately for convenience with zero kill-fee. Contractor shall not build similar privacy tooling for any competing organization for twenty-four (24) months worldwide.

Signed by: Alex Taylor (alex.taylor@example.com)`,
  },
  {
    id: 'medical',
    label: 'Clinic Visit Summary',
    badge: 'Health Note',
    description: 'Outpatient consultation note with synthetic patient identifiers and follow-up instructions.',
    suggestedManualTerm: 'Ward 7B',
    content: `OUTPATIENT CONSULTATION SUMMARY (SYNTHETIC DEMO)
Patient: Jamie Park
성명: 박지민
Phone: 010-0000-0101
Email: jamie.park@example.org
National ID: 990101-1000000
Attending Physician: Dr. Morgan Lee (dr.morgan@clinic-demo.example.net)
Facility Wing: Ward 7B

CHIEF COMPLAINT
Intermittent tension headaches and wrist strain over the past 10 days following extended laptop work.

OBSERVATIONS
- Blood pressure: 118/76 mmHg (within normal range)
- Ergonomic posture strain noted; no acute neurological deficit reported.

RECOMMENDED FOLLOW-UP
1. Schedule ergonomic assessment and 2-week follow-up check if symptoms persist.
2. Escalate immediately for urgent evaluation if sudden vision changes, fever, or severe numbness occur.
3. Billing Reference Account: 110-000-019283 (confirm insurance pre-authorization code).`,
  },
  {
    id: 'expense',
    label: 'Corporate Card Ledger',
    badge: 'Finance Audit',
    description: 'Quarterly travel & software expense statement with duplicate-charge and policy flags.',
    suggestedManualTerm: 'Summit-2026-Q4',
    content: `CORPORATE EXPENSE STATEMENT (SYNTHETIC DEMO)
Cardholder: Casey Rivera
Email: casey.rivera@example.net
Phone: (555) 019-2233
Corporate Card: 4111-1111-1111-1111
Reimbursement Account: 333-0000-884120
Cost Center Tag: Summit-2026-Q4

LINE ITEMS
2026-11-12 | Cloud Sandbox Hosting (Demo Tier) | $0.00 | Approved
2026-11-14 | Metro Rail Transit Pass (Summit-2026-Q4) | $48.50 | Receipt Attached
2026-11-15 | Airport Bistro Dinner | $142.00 | Missing Itemized Receipt (> $75 threshold)
2026-11-15 | Airport Bistro Dinner | $142.00 | Potential Duplicate Charge (same vendor, date, amount)
2026-11-18 | Unapproved Software Annual Renewal (Auto-Renew) | $499.00 | Flagged: No Manager Sign-Off

NOTES FOR REVIEW
Verify whether the two $142.00 charges on card 4111-1111-1111-1111 are a duplicate settlement before month-end close.`,
  },
];

/**
 * Generates a real PNG file (with valid PNG signature 89 50 4E 47 0D 0A 1A 0A)
 * containing a synthetic receipt image so judges can test multimodal on-device triage offline.
 */
export async function createSyntheticReceiptPngFile(): Promise<File> {
  const width = 760;
  const height = 520;
  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);

  if (typeof document !== 'undefined' && !isJsdom) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.strokeRect(18, 18, width - 36, height - 36);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 26px monospace';
      ctx.fillText('SYNTHETIC RECEIPT (DEMO ONLY)', 44, 68);

      ctx.fillStyle = '#475569';
      ctx.font = '16px monospace';
      ctx.fillText('Merchant: Bistro Demo Harbor | Date: 2026-11-15', 44, 106);
      ctx.fillText('Cardholder: Casey Rivera (casey.rivera@example.net)', 44, 136);
      ctx.fillText('Card Used: VISA ****-****-****-1111 (4111-1111-1111-1111)', 44, 166);
      ctx.fillText('Phone: +1-555-019-2233 | Ref: Summit-2026-Q4', 44, 196);

      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(44, 224);
      ctx.lineTo(width - 44, 224);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = '18px monospace';
      ctx.fillText('1x Team Working Dinner .................. $118.00', 44, 268);
      ctx.fillText('1x Sparkling Water & Coffee .............. $12.00', 44, 304);
      ctx.fillText('Service Gratuity ......................... $12.00', 44, 340);

      ctx.strokeStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(44, 368);
      ctx.lineTo(width - 44, 368);
      ctx.stroke();

      ctx.font = 'bold 22px monospace';
      ctx.fillText('TOTAL PAID (USD) ....................... $142.00', 44, 412);

      ctx.fillStyle = '#b91c1c';
      ctx.font = 'bold 15px monospace';
      ctx.fillText('NOTE: Processed locally via Chrome Gemini Nano — 0 B image sent to cloud', 44, 464);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), 'image/png');
      });

        if (blob) {
          return new File([blob], 'synthetic-receipt-demo.png', { type: 'image/png' });
        }
      }
    } catch (canvasErr: unknown) {
      console.info(
        '[VaultDesk samples fallback]',
        canvasErr instanceof Error ? canvasErr.message : 'Canvas unavailable',
      );
    }
  }

  // Fallback minimal 1x1 valid PNG (89 50 4E 47 0D 0A 1A 0A ...)
  const minimalPngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
    0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
    0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
    0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
    0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
  return new File([minimalPngBytes], 'synthetic-receipt-demo.png', { type: 'image/png' });
}
