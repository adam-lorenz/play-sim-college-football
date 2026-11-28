#!/usr/bin/env node
// scripts/worktree.mjs — persistent worktree pool (`pnpm wt`).
// Copied from the College Hoops Dynasty repo (scripts/worktree.mjs) on 2026-11-28; adapted for College Gridiron Sim.
//
// Replaces the churn of `git worktree add` + double `pnpm install` per session
// with a small pool of reusable, always-warm worktrees. Node stdlib only, ESM,
// Windows-first (git bash paths ok; git commands use forward-slash paths).
//
//   pnpm wt checkout <branch>   allocate a free pool slot for <branch>
//   pnpm wt release [<n>]       park the current (or slot <n>) worktree, warm
//   pnpm wt list                show slot states + unmanaged gridiron-* worktrees
//
// A pool slot is a sibling dir <parent dir>/gridiron-wt-<n> (n = 1..POOL_SIZE). Each
// slot has a parking branch `wt-idle-<n>`. A slot is FREE iff its tree is clean
// AND it is on its parking branch AND it has no claim file; otherwise BUSY
// (never touched). Checkout acquires the claim atomically (open 'wx'), so
// concurrent checkouts cannot allocate the same slot; the claim persists as
// the session's tenancy marker until `release` deletes it. node_modules is
// left warm on release; `pnpm install` re-runs only when the lockfile hash
// changed or node_modules is missing (tracked via a marker in the git dir).

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const POOL_PREFIX = 'gridiron-wt-';
const POOL_SIZE = 3;

// ---------------------------------------------------------------------------
// git / shell helpers
// ---------------------------------------------------------------------------

/** Run git with an arg array (no shell → spaces in paths are safe). */
function git(args, { cwd, allowFail = false } = {}) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (r.status !== 0 && !allowFail) {
    const msg = (r.stderr || r.stdout || '').trim();
    throw new Error(`git ${args.join(' ')} failed: ${msg}`);
  }
  return { code: r.status ?? 1, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

/** Normalize a filesystem path to forward slashes (what git wants on Windows). */
function fwd(p) {
  return p.replace(/\\/g, '/');
}

/** Canonical form for comparisons: forward slashes + case-fold on win32 (NTFS is case-insensitive). */
function canonPath(p) {
  const f = fwd(p);
  return process.platform === 'win32' ? f.toLowerCase() : f;
}

function samePath(a, b) {
  return canonPath(a) === canonPath(b);
}

function pathStartsWith(child, parent) {
  const c = canonPath(child);
  const p = canonPath(parent);
  return c === p || c.startsWith(p + '/');
}

function fail(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Pool geometry (derived from the shared git dir — no hardcoded repo path)
// ---------------------------------------------------------------------------

function repoPaths() {
  const commonRaw = git(['rev-parse', '--git-common-dir']).out;
  const commonGitDir = fwd(path.resolve(process.cwd(), commonRaw));
  const mainRepo = fwd(path.dirname(commonGitDir)); // ".../play-sim-college-football"
  const desktop = fwd(path.dirname(mainRepo)); // parent folder that holds the main checkout and the pool slots
  const markerDir = fwd(path.join(commonGitDir, 'wt-pool'));
  return { commonGitDir, mainRepo, desktop, markerDir };
}

function slotPath(desktop, n) {
  return fwd(path.join(desktop, `${POOL_PREFIX}${n}`));
}

function parkingBranch(n) {
  return `wt-idle-${n}`;
}

// ---------------------------------------------------------------------------
// Lockfile-hash markers (conditional install)
// ---------------------------------------------------------------------------

function lockHash(slot) {
  const lock = path.join(slot, 'pnpm-lock.yaml');
  if (!fs.existsSync(lock)) return null;
  return createHash('sha256').update(fs.readFileSync(lock)).digest('hex');
}

function markerFile(markerDir, n) {
  return path.join(markerDir, `slot-${n}.lockhash`);
}

function readMarker(markerDir, n) {
  const f = markerFile(markerDir, n);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : null;
}

function writeMarker(markerDir, n, hash) {
  fs.mkdirSync(markerDir, { recursive: true });
  fs.writeFileSync(markerFile(markerDir, n), hash);
}

// ---------------------------------------------------------------------------
// Slot claim files (allocation lock + tenancy marker)
// ---------------------------------------------------------------------------
// A claim is created atomically (open 'wx') by `checkout` and PERSISTS while
// the slot is allocated — it is the session's tenancy marker. `release`
// deletes it. A slot is FREE only when parked + clean + NO claim file.

function claimFile(markerDir, n) {
  return path.join(markerDir, `slot-${n}.claim`);
}

/** Atomically acquire the slot claim. Returns true on success, false if already claimed. */
function tryAcquireClaim(markerDir, n, branch) {
  fs.mkdirSync(markerDir, { recursive: true });
  try {
    const fd = fs.openSync(claimFile(markerDir, n), 'wx');
    fs.writeFileSync(fd, JSON.stringify({ branch, pid: process.pid, at: new Date().toISOString() }));
    fs.closeSync(fd);
    return true;
  } catch (e) {
    if (e && e.code === 'EEXIST') return false;
    throw e;
  }
}

function readClaim(markerDir, n) {
  try {
    return JSON.parse(fs.readFileSync(claimFile(markerDir, n), 'utf8'));
  } catch {
    return fs.existsSync(claimFile(markerDir, n)) ? {} : null; // {} = unreadable claim, null = none
  }
}

function removeClaim(markerDir, n) {
  try {
    fs.unlinkSync(claimFile(markerDir, n));
  } catch {
    /* already gone */
  }
}

/**
 * Mirror the gitignored root `.env.local` from the main checkout into the slot, if it exists.
 * Never overwrites an existing file. Best-effort: it must never fail an allocation.
 */
function mirrorEnvFiles(mainRepo, slot) {
  const src = path.join(mainRepo, '.env.local');
  const dest = path.join(slot, '.env.local');
  if (!fs.existsSync(src) || fs.existsSync(dest)) return;
  try {
    fs.copyFileSync(src, dest);
    console.log('  mirrored .env.local from the main checkout (gitignored)');
  } catch {
    /* ignore */
  }
}

function nodeModulesPresent(slot) {
  if (!fs.existsSync(path.join(slot, 'node_modules'))) return false;
  const hasUi = fs.existsSync(path.join(slot, 'src', 'ui', 'package.json'));
  return !hasUi || fs.existsSync(path.join(slot, 'src', 'ui', 'node_modules'));
}

/** Install only when the lockfile hash changed or node_modules is missing. */
function conditionalInstall(slot, markerDir, n) {
  if (!fs.existsSync(path.join(slot, 'package.json'))) {
    console.log('  no package.json yet (PRD-01 S1.1) — skipping install');
    return;
  }
  const current = lockHash(slot);
  const marker = readMarker(markerDir, n);
  const warm = nodeModulesPresent(slot);
  if (warm && current && marker === current) {
    console.log('  node_modules warm, lockfile unchanged — skipping install');
    return;
  }
  const why = !warm ? 'node_modules missing' : marker !== current ? 'lockfile changed' : 'no marker';
  console.log(`  installing dependencies (${why})...`);
  // One root install covers the src/ui workspace package (single root lockfile).
  // Single shell string (not arg array) to avoid Node's shell+args DEP0190 warning.
  const r = spawnSync('pnpm install --prefer-offline', { cwd: slot, shell: true, stdio: 'inherit' });
  if (r.status !== 0) fail('pnpm install failed');
  if (current) writeMarker(markerDir, n, current);
}

// ---------------------------------------------------------------------------
// Slot state
// ---------------------------------------------------------------------------

function currentBranch(slot) {
  const r = git(['-C', slot, 'symbolic-ref', '--short', '-q', 'HEAD'], { allowFail: true });
  return r.code === 0 ? r.out : '(detached)';
}

function isClean(slot) {
  const r = git(['-C', slot, 'status', '--porcelain'], { allowFail: true });
  return r.code === 0 && r.out === '';
}

function dirtyFiles(slot) {
  return git(['-C', slot, 'status', '--porcelain'], { allowFail: true }).out;
}

function branchExistsLocal(b) {
  return git(['show-ref', '--verify', '--quiet', `refs/heads/${b}`], { allowFail: true }).code === 0;
}

function branchExistsRemote(b) {
  return git(['show-ref', '--verify', '--quiet', `refs/remotes/origin/${b}`], { allowFail: true }).code === 0;
}

/** Map branch name -> worktree path for every checked-out branch. */
function checkedOutBranches() {
  const out = git(['worktree', 'list', '--porcelain']).out;
  const map = new Map();
  let cur = null;
  for (const line of out.split('\n')) {
    if (line.startsWith('worktree ')) cur = fwd(line.slice('worktree '.length).trim());
    else if (line.startsWith('branch ')) {
      const ref = line.slice('branch '.length).trim();
      const b = ref.replace(/^refs\/heads\//, '');
      if (cur) map.set(b, cur);
    }
  }
  return map;
}

function slotState(desktop, markerDir, n) {
  const slot = slotPath(desktop, n);
  const claim = readClaim(markerDir, n); // null = no claim
  if (!fs.existsSync(slot)) {
    return { n, slot, exists: false, branch: null, free: false, clean: false, hashMatch: false, claim };
  }
  const branch = currentBranch(slot);
  const clean = isClean(slot);
  // FREE = parked + clean + NO claim file.
  const free = clean && branch === parkingBranch(n) && claim === null;
  const marker = readMarker(markerDir, n);
  const cur = lockHash(slot);
  const hashMatch = !!(marker && cur && marker === cur);
  return { n, slot, exists: true, branch, free, clean, hashMatch, claim };
}

// ---------------------------------------------------------------------------
// Worktree lifecycle
// ---------------------------------------------------------------------------

function ensureParkingBranch(n) {
  const b = parkingBranch(n);
  if (!branchExistsLocal(b)) {
    // Create parking branch at origin/main without checking it out anywhere.
    git(['branch', b, 'origin/main']);
  }
  return b;
}

/** Create the slot worktree (on its parking branch) if it does not exist yet. */
function ensureSlotWorktree(desktop, n) {
  const slot = slotPath(desktop, n);
  if (fs.existsSync(slot)) return slot;
  const b = ensureParkingBranch(n);
  console.log(`  creating pool worktree ${slot} (cold — first use of slot ${n})`);
  git(['worktree', 'add', slot, b]);
  return slot;
}

/** Point the slot's working tree at <branch>, creating/resetting as needed. */
function switchToBranch(slot, branch) {
  const coMap = checkedOutBranches();
  const holder = coMap.get(branch);
  if (holder && !samePath(holder, slot)) {
    fail(`branch '${branch}' is already checked out in ${holder}`);
  }
  if (branchExistsLocal(branch)) {
    git(['-C', slot, 'switch', branch]);
    if (branchExistsRemote(branch)) {
      // Divergence-safe: only hard-reset to upstream when local is behind/equal
      // (i.e. local is an ancestor of origin/<branch>). If local is ahead or
      // diverged, keep it — never silently discard unpushed commits.
      const behindOrEqual =
        git(['-C', slot, 'merge-base', '--is-ancestor', branch, `origin/${branch}`], { allowFail: true }).code === 0;
      if (behindOrEqual) {
        git(['-C', slot, 'reset', '--hard', `origin/${branch}`]);
      } else {
        console.log(`⚠ local '${branch}' has commits not on origin — keeping local state (no reset)`);
      }
    }
  } else if (branchExistsRemote(branch)) {
    // -c --track already checks out exactly origin/<branch>; no reset needed.
    git(['-C', slot, 'switch', '-c', branch, '--track', `origin/${branch}`]);
  } else {
    git(['-C', slot, 'switch', '-c', branch, 'origin/main']);
  }
}

// ---------------------------------------------------------------------------
// Subcommands
// ---------------------------------------------------------------------------

// Claim held by the current `checkout` run. Removed on any exit (including
// fail()'s process.exit and thrown errors) unless the checkout completed, in
// which case the claim persists as the session's tenancy marker.
let heldClaim = null; // { markerDir, n }
let heldClaimPersists = false;
process.on('exit', () => {
  if (heldClaim && !heldClaimPersists) removeClaim(heldClaim.markerDir, heldClaim.n);
});

function cmdCheckout(branch) {
  if (!branch) fail('usage: pnpm wt checkout <branch-name>');
  const { desktop, mainRepo, markerDir } = repoPaths();

  console.log('Fetching origin...');
  git(['fetch', 'origin']);

  // Find and CLAIM a free slot. Candidate order: already-created parked+clean
  // slots first (warm), then uncreated slots (cold, created lazily). The claim
  // file is acquired atomically ('wx'), so two concurrent checkouts can never
  // both win the same slot — the loser moves to the next candidate.
  let chosen = null;
  for (let n = 1; n <= POOL_SIZE && chosen === null; n++) {
    const st = slotState(desktop, markerDir, n);
    if (!st.exists || !st.free) continue;
    if (!tryAcquireClaim(markerDir, n, branch)) continue; // raced — treat as BUSY
    // Re-verify FREE shape after acquiring (a racer may have mutated it pre-claim).
    const recheck = slotState(desktop, markerDir, n);
    const stillFree = recheck.exists && recheck.clean && recheck.branch === parkingBranch(n);
    if (!stillFree) {
      removeClaim(markerDir, n);
      continue;
    }
    chosen = n;
  }
  if (chosen === null) {
    // No warm free slot — claim the first uncreated slot (cold).
    for (let n = 1; n <= POOL_SIZE && chosen === null; n++) {
      const st = slotState(desktop, markerDir, n);
      if (st.exists || st.claim !== null) continue;
      if (!tryAcquireClaim(markerDir, n, branch)) continue;
      if (fs.existsSync(slotPath(desktop, n))) {
        // A racer created it between scan and claim — not ours to shape.
        removeClaim(markerDir, n);
        continue;
      }
      chosen = n;
    }
  }
  if (chosen === null) {
    console.error('✗ all pool slots are BUSY. Current state:');
    printList();
    console.error('\nFree a slot with `pnpm wt release <n>` (from a clean tree). Slots marked');
    console.error('"BUSY (unclaimed — possibly crashed checkout)" are likely abandoned and safe to');
    console.error('release; slots with a `claimed:` line belong to an active session — check the');
    console.error('branch/pid before touching them. For >3 concurrent sessions, use the manual');
    console.error('worktree fallback (see CLAUDE.md).');
    process.exit(1);
  }
  heldClaim = { markerDir, n: chosen };

  const slot = ensureSlotWorktree(desktop, chosen);
  if (samePath(slot, mainRepo)) fail('refusing to operate on the main checkout');

  console.log(`Allocating slot ${chosen} → ${branch}`);
  switchToBranch(slot, branch);
  conditionalInstall(slot, markerDir, chosen);
  mirrorEnvFiles(mainRepo, slot);
  heldClaimPersists = true; // success — claim stays as the tenancy marker

  console.log('\n────────────────────────────────────────────────────────');
  console.log(`  Slot ${chosen} ready.`);
  console.log(`  Path:   ${slot}`);
  console.log(`  Branch: ${branch}`);
  console.log('  Launch your session from that path.');
  console.log(`  When done: pnpm wt release ${chosen}  (or \`pnpm wt release\` from inside)`);
  console.log('────────────────────────────────────────────────────────');
}

function detectSlotFromCwd(desktop) {
  const cwd = process.cwd();
  for (let n = 1; n <= POOL_SIZE; n++) {
    if (pathStartsWith(cwd, slotPath(desktop, n))) return n;
  }
  return null;
}

function cmdRelease(arg, force) {
  const { desktop, markerDir } = repoPaths();
  let n = arg ? parseInt(arg, 10) : detectSlotFromCwd(desktop);
  if (!n || n < 1 || n > POOL_SIZE) {
    fail('release: run from inside a pool slot, or pass a slot number (pnpm wt release <n>)');
  }
  const slot = slotPath(desktop, n);
  if (!fs.existsSync(slot)) fail(`slot ${n} (${slot}) does not exist`);

  if (!isClean(slot) && !force) {
    console.error(`✗ slot ${n} has uncommitted changes — refusing to release. Commit/stash first, or --force:`);
    console.error(dirtyFiles(slot));
    process.exit(1);
  }

  const park = ensureParkingBranch(n);
  // --force may leave residue; discard it so the slot returns truly FREE.
  if (force && !isClean(slot)) {
    git(['-C', slot, 'reset', '--hard'], { allowFail: true });
    git(['-C', slot, 'clean', '-fd'], { allowFail: true });
  }
  git(['-C', slot, 'switch', park]);
  const refreshed = git(['-C', slot, 'reset', '--hard', 'origin/main'], { allowFail: true }).code === 0;
  removeClaim(markerDir, n); // release ends the slot's tenancy (any form)
  console.log(`✓ slot ${n} released → parked on ${park} (node_modules left warm).`);
  if (!refreshed) {
    console.log('  ⚠ could not refresh parking branch to origin/main (offline?) — parked at previous state');
  }
  console.log('  (feature branch NOT deleted — clean it up via the PR merge flow.)');
}

function printList() {
  const { desktop, markerDir, mainRepo } = repoPaths();
  const poolPaths = new Set();
  console.log('Pool slots:');
  for (let n = 1; n <= POOL_SIZE; n++) {
    const st = slotState(desktop, markerDir, n);
    poolPaths.add(canonPath(st.slot));
    if (!st.exists) {
      const claimNote = st.claim !== null ? '  (claimed — checkout in progress?)' : '';
      console.log(`  [${n}] ${st.slot}  —  (not created)${claimNote}`);
      continue;
    }
    const status = st.free ? 'FREE' : 'BUSY';
    const dirty = st.clean ? 'clean' : 'DIRTY';
    const hash = st.hashMatch ? 'Y' : 'N';
    console.log(`  [${n}] ${st.slot}`);
    console.log(`        branch=${st.branch}  ${status}  ${dirty}  install-hash-match=${hash}`);
    if (st.claim !== null) {
      console.log(
        `        claimed: ${st.claim.branch ?? '(unknown)'} @ ${st.claim.at ?? '(unknown)'} (pid ${st.claim.pid ?? '?'})`,
      );
    } else if (!st.free) {
      console.log(`        BUSY (unclaimed — possibly crashed checkout; recover with: pnpm wt release ${n})`);
    }
  }

  // Unmanaged sibling worktrees named gridiron-* that are not pool slots.
  const out = git(['worktree', 'list', '--porcelain']).out;
  const unmanaged = [];
  let cur = null;
  let branch = null;
  const flush = () => {
    if (cur) {
      const base = path.basename(cur);
      if (base.startsWith('gridiron-') && !poolPaths.has(canonPath(cur)) && !samePath(cur, mainRepo)) {
        unmanaged.push({ path: cur, branch: branch || '(detached)' });
      }
    }
    cur = null;
    branch = null;
  };
  for (const line of out.split('\n')) {
    if (line.startsWith('worktree ')) {
      flush();
      cur = fwd(line.slice('worktree '.length).trim());
    } else if (line.startsWith('branch ')) {
      branch = line.slice('branch '.length).trim().replace(/^refs\/heads\//, '');
    }
  }
  flush();
  if (unmanaged.length) {
    console.log('\nUnmanaged gridiron-* worktrees (informational — not pool-managed):');
    for (const u of unmanaged) console.log(`  ${u.path}  [${u.branch}]`);
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const [sub, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((a) => a.startsWith('--')));
const positional = rest.filter((a) => !a.startsWith('--'));

switch (sub) {
  case 'checkout':
    cmdCheckout(positional[0]);
    break;
  case 'release':
    cmdRelease(positional[0], flags.has('--force'));
    break;
  case 'list':
    printList();
    break;
  default:
    console.log('usage:');
    console.log('  pnpm wt checkout <branch-name>   allocate a free pool slot');
    console.log('  pnpm wt release [<n>] [--force]  park slot (warm), from inside or by number');
    console.log('  pnpm wt list                     show slot states');
    process.exit(sub ? 1 : 0);
}
