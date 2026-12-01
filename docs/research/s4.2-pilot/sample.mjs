import assert from 'node:assert/strict';
import console from 'node:console';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';
import { URL } from 'node:url';
import { createRandom } from '../../../src/domain/random.ts';

const file = name => new URL(name, import.meta.url);
const read = name => readFileSync(file(name), 'utf8').replaceAll('\r\n', '\n');
const digest = text => createHash('sha256').update(text).digest('hex');
const key = name => name.normalize('NFKD').toLowerCase().replace(/[\p{M}\p{P}\p{Z}ʻʼ]/gu, '');
const exclusions = new Set(read('pilot-exclusions.sha256').trim().split('\n'));
const football = JSON.parse(read('football-rosters.json'));
const current = JSON.parse(read('current-roster-screen.json'));
const rosterHashes = new Set([...football.excludedHashes, ...current.excludedHashes]);
const hashName = name => digest(key(name));
const screened = name => exclusions.has(hashName(name)) || rosterHashes.has(hashName(name));
const classes = JSON.parse(read('classes.json'));
const pools = new Map();
for (const row of read('vocabulary.csv').trim().split('\n').slice(1)) {
  const [id, name, count] = row.split(',');
  if (!pools.has(id)) pools.set(id, { names: [], ends: [], total: 0 });
  const pool = pools.get(id);
  pool.total += Number(count);
  pool.names.push(name);
  pool.ends.push(pool.total);
}

function choose(pool, rng) {
  const draw = rng.int(1, pool.total);
  let lo = 0;
  let hi = pool.ends.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (draw <= pool.ends[mid]) hi = mid;
    else lo = mid + 1;
  }
  return pool.names[lo];
}

function person(seed, id, poolId, blocked = exclusions, family = pools.get('FAMILY')) {
  const root = createRandom(seed).fork(id);
  const given = pools.get(poolId);
  assert(given, `Missing given-name source ${poolId}`);
  for (let attempt = 0; attempt < 64; attempt++) {
    const rng = root.fork(`attempt-${attempt}`);
    const full = choose(given, rng) + ' ' + choose(family, rng);
    const hash = hashName(full);
    if (!blocked.has(hash) && !rosterHashes.has(hash)) return full;
  }
  throw new Error(`No permitted name drawn in 64 attempts for ${id}`);
}

const presets = Object.values(classes).flat();
assert.equal(new Set(presets.map(([id]) => id)).size, presets.length);
const seed = 's42-classes-v1';
const review = JSON.parse(read('pacific-review.json'));
const baseGivenCount = new Set([...pools].filter(([id]) => id !== 'FAMILY').flatMap(([,p]) => p.names)).size;
const footballPool = { names: [], ends: [], total: 0 };
for (const [name, count] of Object.entries(football.train)) {
  footballPool.names.push(name);
  footballPool.total += count;
  footballPool.ends.push(footballPool.total);
}
pools.set('football', footballPool);
for (const [label, names] of Object.entries(review.components)) {
  assert(!pools.has(label) && new Set(names).size === names.length);
  pools.set(label, { names, ends: names.map((_, i) => i + 1), total: names.length });
}
for (const id of Object.keys(review.examples)) assert(presets.some(([known]) => known === id));
function displayName(drawSeed, drawId, preset, blocked = exclusions) {
  const [id,,source] = preset;
  const useFootball = !['CAN', 'NSW', 'TR', 'HI'].includes(source)
    && createRandom(drawSeed).fork(drawId).fork('football-source').int(1, 2) === 1;
  const [given, surname] = review.examples[id] ?? [useFootball ? 'football' : source, 'FAMILY'];
  assert(pools.has(surname));
  return person(drawSeed, drawId, given, blocked, pools.get(surname));
}
function sourceLabel(id, source) {
  const labels = review.examples[id];
  if (labels) return labels.map(label => label === 'FAMILY' ? 'U.S. surname' : label).join(' + ');
  return ['CAN', 'NSW', 'TR', 'HI'].includes(source) ? source : source + ' / football mixture';
}
const sample = [
  '# Football recruiting names · regional pilot',
  '',
  'Three complete 16-person fictional classes. Six recruits in the Hawaiʻi class now draw explicitly from documented Hawaiian or Samoan name components. These six examples show how each tradition reads on a roster, including alongside names from a shared U.S. pool. Their placement is a sample-review choice. It sets no recruiting frequency and assigns no personal ancestry.',
  '',
  'The same six recruiting routes and seed are shown below. Independent draws assembled each revised name. The short lists have documentary support. Community review and production-sized Pacific surname coverage remain open.',
  '',
  '## What changed in the Hawaiʻi class', '',
  '| Recruiting route | Birth-table comparison | Revised sample |', '|---|---|---|',
  ...presets.filter(([id]) => review.examples[id]).map(preset => {
    const [id, route, source] = preset;
    return `| ${route} | ${person(seed, id, source)} | ${displayName(seed, id, preset)} |`;
  }),
  '',
];
for (const [team, entrants] of Object.entries(classes)) {
  sample.push(`## ${team}`, '', '| Fictional recruit | Recruiting route | Naming sources |', '|---|---|---|');
  for (const preset of entrants) {
    const [id, route, source] = preset;
    sample.push(`| ${displayName(seed, id, preset)} | ${route} | ${sourceLabel(id, source)} |`);
  }
  sample.push('');
}
const names = presets.map(row => displayName(seed, row[0], row));
assert.equal(new Set(names).size, names.length);
assert(names.every(full => !screened(full)));
assert(exclusions.has(hashName('Tyler Smith')) && current.excludedHashes.includes(hashName('Tyler Smith')));
console.log('PASS all 48 exhibits against current NFL and ranked FBS roster snapshot, including Tyler Smith regression');
sample.push('## Reading the sample', '',
  'HI, NV, CA, TX, MO, IL, IA, LA and KY are U.S. state birth tables. TR combines four U.S. territories. CAN covers Canada. NSW covers popular given names in New South Wales, Australia. The five birth years are 2005–09. Birth tables describe vocabulary in a place and time. They cannot determine a particular family’s naming tradition.', '',
  `The birth tables supply ${baseGivenCount.toLocaleString('en-US')} distinct given names. The national surname pool contains ${pools.get('FAMILY').names.length.toLocaleString('en-US')} entries. Hawaiian exhibits draw from 20 given and 20 family names, Samoan exhibits from 12 given and 14 family names. All 48 people have distinct names, screened against ${exclusions.size} explicit exclusions and ${rosterHashes.size} normalized roster names across the 2025 study rosters, 32 current NFL teams, and the current AP Top 25 FBS teams. Accidental matches elsewhere remain possible.`, '',
  'For review: Do the same-tradition and mixed-source examples in the Hawaiʻi class read plausibly? Which combinations or spellings would you change before expanding the pools?', '',
  'Adapted from Statistics Canada, First names at birth by sex at birth, selected indicators, 2005–2009. This does not constitute an endorsement by Statistics Canada of this product. NSW Registry of Births, Deaths and Marriages popular names data adapted under Creative Commons Attribution. U.S. sources: SSA and U.S. Census Bureau.',
  '');
const original = person(seed, 'p01', 'HI');
const planted = new Set([...exclusions, hashName(original)]);
assert.notEqual(person(seed, 'p01', 'HI', planted), original);
assert.equal(person(seed, 'p01', 'HI', planted), person(seed, 'p01', 'HI', planted));
assert.deepEqual([...presets].reverse().map(row => displayName(seed,row[0],row)).reverse(), names);
const blockedExhibit = new Set([...exclusions, hashName(names[0])]);
assert.notEqual(displayName(seed, presets[0][0], presets[0], blockedExhibit), names[0]);
assert.deepEqual(presets.slice(1).map(row => displayName(seed,row[0],row,blockedExhibit)), names.slice(1));
assert.equal(key('ʻĀna-María'), key('’A\u0304na Mari\u0301a'));
const only = { names: ['Smith'], ends: [1], total: 1 };
const exhausted = new Set(pools.get('HI').names.map(given => hashName(given + ' Smith')));
assert.throws(() => person(seed, 'p01', 'HI', exhausted, only), /No permitted name/);
console.log('PASS order independence, planted redraw, unrelated entrant stability, Unicode comparison, bounded exhaustion');
const stressCounts = [];
const detail = [];
for (let run = 1; run <= 3; run++) {
  const all = [];
  const local = new Map();
  for (let i = 0; i < 10000; i++) {
    const [, , pool] = presets[i % presets.length];
    const full = person(`s42-pilot-qa-${run}`, `id-${i}`, pool);
    all.push(full);
    if (!local.has(pool)) local.set(pool, []);
    local.get(pool).push(full);
  }
  const hits = all.filter(screened).length;
  const distinct = new Set(all).size;
  const replay = all.map((_, i) => person(`s42-pilot-qa-${run}`, `id-${i}`, presets[i % presets.length][2]));
  assert.deepEqual(replay, all, 'Regeneration changed the 10,000-name sequence');
  console.log(`Seed ${run}: ${distinct}/10000 distinct, ${hits} exclusion hits; ${digest(all.join('\n'))}`);
  console.log([...local].map(([pool,list]) => `${pool} ${new Set(list).size}/${list.length}`).join(', '));
  assert(hits === 0 && distinct >= 9500, 'Pilot misses the draft PRD sample criteria');
  const repeated = all.map((_, i) => displayName(`s42-pilot-qa-${run}`, `id-${i}`, presets[i % presets.length]));
  assert.deepEqual(repeated, all.map((_, i) => displayName(`s42-pilot-qa-${run}`, `id-${i}`, presets[i % presets.length])));
  assert(repeated.every(full => !screened(full)));
  stressCounts.push(new Set(repeated).size);
  for (const preset of presets.filter(([id]) => review.examples[id])) {
    const subset = repeated.filter((_, i) => presets[i % presets.length] === preset);
    const freq = new Map();
    for (const name of subset) freq.set(name, (freq.get(name) ?? 0) + 1);
    detail.push(`| ${run} | ${review.examples[preset[0]].join(' + ')} | ${freq.size}/${subset.length} | ${Math.max(...freq.values())} |`);
  }
  console.log(`Repeating exhibition slots at scale, seed ${run}: ${new Set(repeated).size}/10000 distinct; ${digest(repeated.join('\n'))}`);
}
sample.push('## Can this run for a dynasty?', '',
  `The previous six-slot fixture returned 9,300, 9,269 and 9,274 distinct full names. Cycling the same routes and seeds now yields ${stressCounts.map(count => count.toLocaleString('en-US')).join(', ')} per 10,000 draws. The draft bar is 9,500 overall. Small same-tradition pools repeat more frequently. A full-name pair can also occur in multiple routes.`, '',
  '| Seed | Fixed exhibit | Distinct / draws | Most appearances of one full name |', '|---|---|---|---|', ...detail, '',
  '## What current football rosters add', '',
  'Across eleven official 2025 rosters we counted 1,345 published first names, with four FBS teams and seven FCS teams including five HBCUs. Eight teams (974 players) supply the experimental draw. Three entire teams (371 players) stay outside training. A mainland U.S. fixture uses an even draw between its original state pool and the football pool. This is an illustrative blend. Each published spelling keeps its observed count, including listed short names, initials and punctuation. Team selection and roster size affect these figures. Names do not establish race or heritage.', '',
  '| First name | Eight study rosters | Three held-out rosters |', '|---|---|---|',
  ...Object.entries(football.train).sort((a,b) => b[1] - a[1]).slice(0,15).map(([name,count]) => `| ${name} | ${count} | ${football.holdout[name] ?? 0} |`), '');
assert(stressCounts.every(count => count >= 9500), 'Repeated exhibition fixture below 95%');
const mainland = presets.filter(([id,,pool]) => !review.examples[id] && !['HI','TR','NSW','CAN'].includes(pool));
const heldTotal = Object.values(football.holdout).reduce((sum,n) => sum+n, 0);
const baseline = new Map();
for (const [,,poolId] of mainland) {
  const pool = pools.get(poolId);
  pool.names.forEach((name,i) => {
    const count = pool.ends[i] - (pool.ends[i-1] ?? 0);
    baseline.set(name, (baseline.get(name) ?? 0) + count / pool.total / mainland.length);
  });
}
let baselineOverlap = 0;
let revisedOverlap = 0;
let newlyCovered = 0;
for (const [name,count] of Object.entries(football.holdout)) {
  const before = baseline.get(name) ?? 0;
  const footballRate = (football.train[name] ?? 0) / footballPool.total;
  if (!before && footballRate) newlyCovered += count;
  baselineOverlap += Math.min(before, count / heldTotal);
  revisedOverlap += Math.min((before + footballRate) / 2, count / heldTotal);
}
sample.push(`Overlap with the 371 held-out player listings changed from ${(100*baselineOverlap).toFixed(1)}% for birth tables alone to ${(100*revisedOverlap).toFixed(1)}% for the mixture. Overlap sums the smaller of the expected and observed shares for each exact spelling (100% means identical distributions). The mixture newly covers ${newlyCovered} held-out listings absent from every eligible state pool. One season and three comparison schools cannot establish national weights.`, '');
const rendered = sample.join('\n');
if (argv.includes('--write')) writeFileSync(file('sample-classes.md'), rendered);
else assert.equal(read('sample-classes.md'), rendered, 'The checked-in review sample differs');
console.log(`Sample: ${names.length} entrants, ${new Set(names).size} distinct, SHA256 ${digest(rendered)}`);
