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
const sample = [
  '# Football recruiting names · regional pilot',
  '',
  'Three complete 16-person exhibition classes. Every entrant is fictional. Recruiting routes and the proportion of local players were chosen to exercise the sources. The source column shows the given-name vocabulary actually drawn. Surnames for every class come from the same U.S. Census table.',
  '',
  'Read the Hawaiʻi class first. Two mainland/island pairs deliberately draw across regions. The American Samoa row uses a pooled territory source. The Auckland row draws from California. These sources cannot identify ancestry. No community-reviewed Native Hawaiian, Samoan or Māori family-name set is represented yet.',
  '',
];
for (const [team, entrants] of Object.entries(classes)) {
  sample.push(`## ${team}`, '', '| Fictional recruit | Recruiting route | Given-name source |', '|---|---|---|');
  for (const [id, route, source] of entrants) {
    sample.push(`| ${person(seed, id, source)} | ${route} | ${source} |`);
  }
  sample.push('');
}
const names = presets.map(([id,,source]) => person(seed, id, source));
const displayGiven = new Set([...pools].filter(([id]) => id !== 'FAMILY').flatMap(([,p]) => p.names));
sample.push('## Reading the sample', '',
  'HI, NV, CA, TX, MO, IL, IA, LA and KY are U.S. state birth tables. TR combines four U.S. territories. CAN covers Canada. NSW covers popular given names in New South Wales, Australia. The five birth years are 2005–09. Birth tables describe vocabulary in a place and time. They cannot determine a particular family’s naming tradition.', '',
  `The sample contains ${new Set(names).size} distinct full names among ${names.length} recruits. The extracts supply ${displayGiven.size.toLocaleString('en-US')} distinct written given names and ${pools.get('FAMILY').names.length.toLocaleString('en-US')} surnames. A real-person exclusion list covers ${exclusions.size} full-name keys from two published signing lists, including listed nickname alternatives. It cannot catch every overlap with an actual person.`, '',
  'For sample review: Which class sounds plausible? Which names or routes feel repetitive or out of place? Should the next pass concentrate on Hawaiʻi surnames and reviewed spellings, or on adding regional surname depth across all three classes?', '',
  'Adapted from Statistics Canada, First names at birth by sex at birth, selected indicators, 2005–2009. This does not constitute an endorsement by Statistics Canada of this product. NSW Registry of Births, Deaths and Marriages popular names data adapted under Creative Commons Attribution. U.S. sources: SSA and U.S. Census Bureau.',
  '');
const rendered = sample.join('\n');
if (argv.includes('--write')) writeFileSync(file('sample-classes.md'), rendered);
else assert.equal(read('sample-classes.md'), rendered, 'The checked-in review sample differs');

const original = person(seed, 'p01', 'HI');
const planted = new Set([...exclusions, key(original)]);
assert.notEqual(person(seed, 'p01', 'HI', planted), original);
assert.equal(person(seed, 'p01', 'HI', planted), person(seed, 'p01', 'HI', planted));
assert.deepEqual([...presets].reverse().map(([id,,source]) => person(seed,id,source)).reverse(), names);
assert.deepEqual(presets.slice(1).map(([id,,source]) => person(seed,id,source,planted)), names.slice(1));
assert.equal(key('ʻĀna-María'), key('’A\u0304na Mari\u0301a'));
const only = { names: ['Smith'], ends: [1], total: 1 };
const exhausted = new Set(pools.get('HI').names.map(given => key(given + ' Smith')));
assert.throws(() => person(seed, 'p01', 'HI', exhausted, only), /No permitted name/);
console.log(`Sample: ${names.length} entrants, ${new Set(names).size} distinct, SHA256 ${digest(rendered)}`);
console.log('PASS order independence, planted redraw, unrelated entrant stability, Unicode comparison, bounded exhaustion');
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
}
