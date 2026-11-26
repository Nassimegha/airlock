import { describe, it, expect } from 'vitest';
import {
  buildReceipt,
  detectRegex,
  scoreDetections,
  sha256Hex,
  verifyReceipt,
  type Detection,
} from '../src/index';

const d = (type: Detection['type'], text = 'x'): Detection => ({
  type,
  start: 0,
  end: text.length,
  text,
  source: 'rule',
});

describe('privacyScore', () => {
  it('scores clean text near 100 and never blocks it', () => {
    const detections = detectRegex('The quarterly report is ready for review on Monday morning.');
    expect(detections).toHaveLength(0);
    const r = scoreDetections(detections);
    expect(r.score).toBe(100);
    expect(r.found).toEqual({});
    expect(r.atRisk).toEqual([]);
    expect(r.blocked).toBe(false);
  });

  it('scores heavily sensitive text low and blocks it by default', () => {
    const text =
      'Youssef Benali, CIN BE 784512, +212 661 23 45 67, benali@example.ma. ' +
      'Pay to MA64 0115 1900 0001 2345 6789 0123 please.';
    const detections = detectRegex(text);
    const r = scoreDetections(detections);
    expect(r.found).toMatchObject({ PERSON: 1, NATIONAL_ID: 1, PHONE: 1, EMAIL: 1, IBAN: 1 });
    expect(r.score).toBeLessThan(50);
    expect(r.blocked).toBe(true);
    expect(r.atRisk).toContain('1 email address');
    expect(r.atRisk).toContain('1 national ID');
    // Reasons carry labels only, never the detected values.
    expect(r.atRisk.join(' ')).not.toMatch(/Benali|784512|661|example\.ma|MA64/);
  });

  it('blocks below the policy threshold (strictly below blocks)', () => {
    const detections = [d('EMAIL'), d('PHONE')]; // penalty 10 + 10 -> score 80
    expect(scoreDetections(detections).score).toBe(80);
    expect(scoreDetections(detections).blocked).toBe(false);
    expect(scoreDetections(detections, { blockThreshold: 90 }).blocked).toBe(true);
    expect(scoreDetections(detections, { blockThreshold: 80 }).blocked).toBe(false);
  });

  it('supports custom weights and clamps the score at 0', () => {
    const detections = [d('EMAIL'), d('PHONE')];
    expect(scoreDetections(detections, { weights: { EMAIL: 60, PHONE: 60 } }).score).toBe(0);
    expect(scoreDetections(detections, { weights: { EMAIL: 1, PHONE: 1 } }).score).toBe(98);
  });

  it('is deterministic whatever the detection order', () => {
    const a = [d('EMAIL'), d('PERSON'), d('IBAN')];
    expect(scoreDetections(a)).toEqual(scoreDetections([...a].reverse()));
  });
});

describe('receipt', () => {
  it('builds a receipt and verifies the payload hash round-trip', async () => {
    const payload = 'Task: Summarize.\nDocument:\n"""\nHello [PERSON_1], ref [ID_1].\n"""';
    const sha = await sha256Hex(payload);
    const receipt = buildReceipt({
      surface: 'web',
      route: 'cloud',
      entityCounts: { PERSON: 1, ID: 1 },
      payloadSha256: sha,
      latencyMs: 123.6,
      protectionLevel: 'basic',
      model: 'gemini-3.5-flash-lite',
      grounded: true,
    });
    expect(receipt).toMatchObject({
      surface: 'web',
      route: 'cloud',
      piiSent: 0,
      payloadSha256: sha,
      latencyMs: 124,
      protectionLevel: 'basic',
      model: 'gemini-3.5-flash-lite',
      grounded: true,
    });
    expect(receipt.entityCounts).toEqual({ PERSON: 1, ID: 1 });
    expect(await verifyReceipt(payload, receipt.payloadSha256)).toBe(true);
  });

  it('omits optional fields when not given and always sets piiSent to 0', () => {
    const receipt = buildReceipt({
      surface: 'android',
      route: 'local',
      entityCounts: {},
      payloadSha256: 'a'.repeat(64),
      latencyMs: 0,
      protectionLevel: 'full',
    });
    expect(receipt.model).toBeUndefined();
    expect(receipt.grounded).toBeUndefined();
    expect(receipt.piiSent).toBe(0);
    expect(receipt.latencyMs).toBe(0);
  });

  it('rejects a tampered payload or a wrong hash', async () => {
    const payload = 'Hello [PERSON_1].';
    const sha = await sha256Hex(payload);
    expect(await verifyReceipt(payload + ' ', sha)).toBe(false);
    expect(await verifyReceipt(payload, '0'.repeat(64))).toBe(false);
    // Pasted hashes (case, surrounding whitespace) still verify.
    expect(await verifyReceipt(payload, `  ${sha.toUpperCase()}  `)).toBe(true);
  });
});
