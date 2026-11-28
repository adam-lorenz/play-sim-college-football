export type GateResult = {
  id: string;
  name: string;
  seconds: number;
} & (
  | { status: 'PASS'; detail?: string }
  | { status: 'FAIL'; problem: string; reproduce: string }
);

export function formatGate(gate: GateResult): string {
  const label = gate.id + ' ' + gate.name;
  if (gate.status === 'FAIL') {
    return 'FAIL ' + label + ': ' + gate.problem.replace(/\s+/g, ' ').trim()
      + '  reproduce: ' + gate.reproduce;
  }

  const timing = gate.seconds.toFixed(1) + 's';
  const measurement = gate.detail ? gate.detail + ', ' + timing : timing;
  return 'PASS ' + label.padEnd(24) + '(' + measurement + ')';
}

export function formatSummary(gates: GateResult[], seconds: number): string {
  const passed = gates.filter((gate) => gate.status === 'PASS').length;
  const status = passed === gates.length ? 'PASS' : 'FAIL';
  return 'VERIFY ' + status + ' (' + passed + '/' + gates.length + ' gates, '
    + seconds.toFixed(1) + 's)';
}
