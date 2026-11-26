import { describe, expect, it } from 'vitest';
import { runWithTimeout, sanitizeErrorText } from '../errors';
import {
  LocalTriageOutputSchema,
  MAX_IMAGE_BYTES,
  MAX_TEXT_BYTES,
  ON_DEVICE_MAX_TOKENS,
  estimateOnDeviceTokens,
  parseModelJsonWithSchema,
  truncateTextForTokenLimit,
  validateImageArtifact,
  validateTextDocument,
} from '../schemas';

describe('schemas and defensive boundary guards', () => {
  it('validates genuine PNG and JPEG magic bytes and rejects spoofed or unsupported files', () => {
    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    const pngRes = validateImageArtifact({
      name: 'receipt.png',
      type: 'image/png',
      size: validPng.length,
      bytes: validPng,
    });
    expect(pngRes.ok).toBe(true);

    const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const jpgRes = validateImageArtifact({
      name: 'scan.jpg',
      type: 'image/jpeg',
      size: validJpeg.length,
      bytes: validJpeg,
    });
    expect(jpgRes.ok).toBe(true);

    // Spoofed text bytes disguised as PNG
    const spoofed = new TextEncoder().encode('<script>alert(1)</script>');
    const spoofRes = validateImageArtifact({
      name: 'evil.png',
      type: 'image/png',
      size: spoofed.length,
      bytes: spoofed,
    });
    expect(spoofRes.ok).toBe(false);
    if (!spoofRes.ok) {
      expect(spoofRes.error.code).toBe('MAGIC_BYTES_MISMATCH');
    }

    // Unsupported MIME type (PDF)
    const pdfRes = validateImageArtifact({
      name: 'contract.pdf',
      type: 'application/pdf',
      size: 100,
      bytes: new Uint8Array(100),
    });
    expect(pdfRes.ok).toBe(false);
    if (!pdfRes.ok) {
      expect(pdfRes.error.code).toBe('UNSUPPORTED_MIME');
    }

    // Oversized image (> 4 MB)
    const oversizedRes = validateImageArtifact({
      name: 'huge.png',
      type: 'image/png',
      size: MAX_IMAGE_BYTES + 1,
      bytes: validPng,
    });
    expect(oversizedRes.ok).toBe(false);
    if (!oversizedRes.ok) {
      expect(oversizedRes.error.code).toBe('FILE_TOO_LARGE');
    }
  });

  it('validates text size bounds and empty inputs safely', () => {
    const empty = validateTextDocument('   \n  ');
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.error.code).toBe('INVALID_INPUT');
    }

    const hugeText = 'a'.repeat(MAX_TEXT_BYTES + 10);
    const huge = validateTextDocument(hugeText);
    expect(huge.ok).toBe(false);
    if (!huge.ok) {
      expect(huge.error.code).toBe('FILE_TOO_LARGE');
    }
  });

  it('estimates on-device tokens safely without NaN/div-by-zero and truncates oversized text', () => {
    const budget = estimateOnDeviceTokens('Hello world', true, 0);
    expect(Number.isFinite(budget.utilizationPct)).toBe(true);
    expect(budget.limitTokens).toBe(ON_DEVICE_MAX_TOKENS);

    const longText = 'word '.repeat(12000);
    const truncated = truncateTextForTokenLimit(longText, true, ON_DEVICE_MAX_TOKENS);
    expect(truncated.truncated).toBe(true);
    expect(truncated.text).toContain('[TRUNCATED_FOR_ON_DEVICE_TOKEN_LIMIT]');
  });

  it('parses fenced model JSON with Zod and rejects malformed outputs cleanly', () => {
    const fenced = [
      '```json',
      JSON.stringify({
        documentType: 'Contract',
        summary: 'Summary text',
        urgency: 'high',
        keyObservations: ['Obs 1'],
        recommendedNextStep: 'Review indemnity.',
      }),
      '```',
    ].join('\n');

    const valid = parseModelJsonWithSchema(fenced, LocalTriageOutputSchema);
    expect(valid.ok).toBe(true);

    const invalid = parseModelJsonWithSchema('not json at all', LocalTriageOutputSchema);
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.code).toBe('AI_SCHEMA_INVALID');
    }
  });

  it('enforces timeout and redacts secrets/emails in error text', async () => {
    const timedOut = await runWithTimeout(
      () => new Promise<string>((resolve) => setTimeout(() => resolve('late'), 200)),
      20,
    );
    expect(timedOut.ok).toBe(false);
    if (!timedOut.ok) {
      expect(timedOut.error.code).toBe('MODEL_TIMEOUT');
    }

    const sanitized = sanitizeErrorText(
      'Failed for user@example.com with key AIzaSyDemoSecretKey1234567890123 and Bearer abc.def.ghi',
    );
    expect(sanitized).not.toContain('user@example.com');
    expect(sanitized).not.toContain('AIzaSyDemoSecretKey1234567890123');
    expect(sanitized).not.toContain('abc.def.ghi');
  });
});
