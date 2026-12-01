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
const exclusions = new Set(read('blocklist-real-people.txt').trim().split('\n').map(key));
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
    if (!blocked.has(key(full))) return full;
  }
  throw new Error(`No permitted name drawn in 64 attempts for ${id}`);
}

const presets = Object.values(classes).flat();
assert.equal(new Set(presets.map(([id]) => id)).size, presets.length);
const seed = 's42-classes-v1';
const review = JSON.parse(read('pacific-review.json'));
const baseGivenCount = new Set([...pools].filter(([id]) => id !== 'FAMILY').flatMap(([,p]) => p.names)).size;
for (const [label, names] of Object.entries(review.components)) {
  assert(!pools.has(label) && new Set(names).size === names.length);
  pools.set(label, { names, ends: names.map((_, i) => i + 1), total: names.length });
}
for (const id of Object.keys(review.examples)) assert(presets.some(([known]) => known === id));
function displayName(drawSeed, drawId, preset, blocked = exclusions) {
  const [id,,source] = preset;
  const [given, surname] = review.examples[id] ?? [source, 'FAMILY'];
  assert(pools.has(surname));
  return person(drawSeed, drawId, given, blocked, pools.get(surname));
}
function sourceLabel(id, source) {
  const labels = review.examples[id];
  return labels ? labels.map(label => label === 'FAMILY' ? 'U.S. surname' : label).join(' + ') : source;
}
const sample = [
  '# Football recruiting names · regional pilot',
  '',
  'Three complete 16-person fictional classes. Six recruits in the Hawaiʻi class now draw explicitly from documented Hawaiian or Samoan name components. These six examples show how each tradition reads on a roster, including alongside names from a shared U.S. pool. Their placement is a sample-review choice. It sets no recruiting frequency and assigns no personal ancestry.',
  '',
  'The same six recruiting routes and seed are shown below. Independent draws assembled each revised name. The short lists have documentary support. Community review and production-sized Pacific surname coverage remain open.',
  '',
  '## What changed in the Hawaiʻi class', '',
  '| Recruiting route | Previous sample | Revised sample |', '|---|---|---|',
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
assert(names.every(full => !exclusions.has(key(full))));
sample.push('## Reading the sample', '',
  'HI, NV, CA, TX, MO, IL, IA, LA and KY are U.S. state birth tables. TR combines four U.S. territories. CAN covers Canada. NSW covers popular given names in New South Wales, Australia. The five birth years are 2005–09. Birth tables describe vocabulary in a place and time. They cannot determine a particular family’s naming tradition.', '',
  `The national and regional statistical extracts supply ${baseGivenCount.toLocaleString('en-US')} distinct given names and ${pools.get('FAMILY').names.length.toLocaleString('en-US')} surnames. The curated Hawaiian examples draw from six given names and three surnames. The Samoan examples draw from four given names and two surnames. All 48 people have distinct names and none matched the ${exclusions.size} full-name exclusion keys. Accidental matches elsewhere remain possible.`, '',
  'For review: Do the same-tradition and mixed-source examples in the Hawaiʻi class read plausibly? Which combinations or spellings would you change before expanding the pools?', '',
  'Adapted from Statistics Canada, First names at birth by sex at birth, selected indicators, 2005–2009. This does not constitute an endorsement by Statistics Canada of this product. NSW Registry of Births, Deaths and Marriages popular names data adapted under Creative Commons Attribution. U.S. sources: SSA and U.S. Census Bureau.',
  '');
const original = person(seed, 'p01', 'HI');
const planted = new Set([...exclusions, key(original)]);
assert.notEqual(person(seed, 'p01', 'HI', planted), original);
assert.equal(person(seed, 'p01', 'HI', planted), person(seed, 'p01', 'HI', planted));
assert.deepEqual([...presets].reverse().map(row => displayName(seed,row[0],row)).reverse(), names);
const blockedExhibit = new Set([...exclusions, key(names[0])]);
assert.notEqual(displayName(seed, presets[0][0], presets[0], blockedExhibit), names[0]);
assert.deepEqual(presets.slice(1).map(row => displayName(seed,row[0],row,blockedExhibit)), names.slice(1));
assert.equal(key('ʻĀna-María'), key('’A\u0304na Mari\u0301a'));
const only = { names: ['Smith'], ends: [1], total: 1 };
const exhausted = new Set(pools.get('HI').names.map(given => key(given + ' Smith')));
assert.throws(() => person(seed, 'p01', 'HI', exhausted, only), /No permitted name/);
console.log('PASS order independence, planted redraw, unrelated entrant stability, Unicode comparison, bounded exhaustion');
const stressCounts = [];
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
  const hits = all.filter(full => exclusions.has(key(full))).length;
  const distinct = new Set(all).size;
  const replay = all.map((_, i) => person(`s42-pilot-qa-${run}`, `id-${i}`, presets[i % presets.length][2]));
  assert.deepEqual(replay, all, 'Regeneration changed the 10,000-name sequence');
  console.log(`Seed ${run}: ${distinct}/10000 distinct, ${hits} exclusion hits; ${digest(all.join('\n'))}`);
  console.log([...local].map(([pool,list]) => `${pool} ${new Set(list).size}/${list.length}`).join(', '));
  assert(hits === 0 && distinct >= 9500, 'Pilot misses the draft PRD sample criteria');
  const repeated = all.map((_, i) => displayName(`s42-pilot-qa-${run}`, `id-${i}`, presets[i % presets.length]));
  assert.deepEqual(repeated, all.map((_, i) => displayName(`s42-pilot-qa-${run}`, `id-${i}`, presets[i % presets.length])));
  assert(repeated.every(full => !exclusions.has(key(full))));
  stressCounts.push(new Set(repeated).size);
  console.log(`Repeating exhibition slots at scale, seed ${run}: ${new Set(repeated).size}/10000 distinct; ${digest(repeated.join('\n'))}`);
}
sample.push('## Can this run for a dynasty?', '',
  `Cycling these six exhibits with the other 42 fixture rows yielded ${stressCounts.map(count => count.toLocaleString('en-US')).join(', ')} distinct names per 10,000 draws on three seeds. The draft production bar is 9,500. Māhoe appears twice in this 16-person class. The limited surname pools are sufficient to compare examples and too small to set league-wide frequencies.`, '');
const rendered = sample.join('\n');
if (argv.includes('--write')) writeFileSync(file('sample-classes.md'), rendered);
else assert.equal(read('sample-classes.md'), rendered, 'The checked-in review sample differs');
console.log(`Sample: ${names.length} entrants, ${new Set(names).size} distinct, SHA256 ${digest(rendered)}`);
