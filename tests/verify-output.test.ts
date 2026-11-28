import { describe, expect, it } from 'vitest';
import { formatGate, formatSummary } from '../verify/output.ts';
import type { GateResult } from '../verify/output.ts';

describe('verifier output', () => {
  const passed: GateResult = {
    id: 'V3', name: 'unit tests', status: 'PASS', detail: '212 tests', seconds: 4.1,
  };
  const failed: GateResult = {
    id: 'V4',
    name: 'determinism',
    status: 'FAIL',
    problem: "golden 'game-0001' expected 9f2c\ngot 41ab",
    reproduce: 'pnpm sim:game --seed game-0001',
    seconds: 3.3,
  };

  it('prints the gate, measured count and time on a PASS line', () => {
    expect(formatGate(passed)).toBe('PASS V3 unit tests           (212 tests, 4.1s)');
  });

  it('prints the failure and reproduction command on one line', () => {
    expect(formatGate(failed)).toBe(
      "FAIL V4 determinism: golden 'game-0001' expected 9f2c got 41ab  reproduce: pnpm sim:game --seed game-0001",
    );
  });

  it('summarizes the number of passed gates and total time', () => {
    expect(formatSummary([passed], 4.1)).toBe('VERIFY PASS (1/1 gates, 4.1s)');
    expect(formatSummary([passed, failed], 7.4)).toBe('VERIFY FAIL (1/2 gates, 7.4s)');
  });
});
