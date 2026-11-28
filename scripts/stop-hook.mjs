#!/usr/bin/env node
// scripts/stop-hook.mjs — Claude Code Stop hook (PRD-01 S1.9).
// When this session changed anything under src/domain, src/server, verify or scripts,
// run `pnpm verify --quick` and block completion (exit 2) if it fails.
// Node stdlib only. Reads the hook JSON from stdin.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const WATCHED = ['src/domain/', 'src/server/', 'verify/', 'scripts/'];

function run(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32' && cmd === 'pnpm', ...opts });
}

let input = {};
try {
  input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
} catch {
  /* no stdin: treat as a manual run */
}
// A hook that already blocked once must not loop forever.
if (input.stop_hook_active) process.exit(0);

const root = run('git', ['rev-parse', '--show-toplevel']).stdout.trim();
if (!root) process.exit(0);

// Changed = uncommitted + committed-but-not-on-origin/main.
const names = new Set();
for (const args of [
  ['status', '--porcelain'],
  ['diff', '--name-only', 'origin/main...HEAD'],
]) {
  const r = run('git', args, { cwd: root });
  if (r.status !== 0) continue;
  for (const line of r.stdout.split('\n')) {
    const f = (args[0] === 'status' ? line.slice(3) : line).trim().replace(/^"|"$/g, '');
    if (f) names.add(f.replace(/\\/g, '/'));
  }
}
const touched = [...names].filter((f) => WATCHED.some((w) => f.startsWith(w)));
if (touched.length === 0) process.exit(0);

// Until PRD-01 S1.1 creates `pnpm verify`, there is nothing to run. Say so, don't trap the session.
let hasVerify = false;
try {
  hasVerify = Boolean(JSON.parse(fs.readFileSync(`${root}/package.json`, 'utf8')).scripts?.verify);
} catch {
  /* no package.json yet */
}
if (!hasVerify) {
  console.error('stop-hook: `pnpm verify` is not defined yet (PRD-01 S1.1); skipping the check.');
  process.exit(0);
}

const r = run('pnpm', ['verify', '--quick'], { cwd: root });
if (r.status === 0) process.exit(0);
const tail = `${r.stdout || ''}${r.stderr || ''}`.split('\n').slice(-40).join('\n');
console.error(
  `Blocked: you changed ${touched.length} file(s) under src/domain, src/server, verify or scripts, and \`pnpm verify --quick\` failed.\n` +
    `Changed: ${touched.slice(0, 8).join(', ')}${touched.length > 8 ? ', …' : ''}\n` +
    `Fix it (or park the slice) before finishing. Last output:\n${tail}`,
);
process.exit(2);
