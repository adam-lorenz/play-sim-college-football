import { describe, expect, it } from 'vitest';
import { createRandom, type Random } from '../src/domain/random.ts';

type Sample = (rng: Random) => number;
type Moments = { mean: number; sd: number };

function logNormalMoments(logMean: number, logSd: number): Moments {
  const variance = logSd * logSd;
  const mean = Math.exp(logMean + variance / 2);
  return { mean, sd: mean * Math.sqrt(Math.expm1(variance)) };
}

function skewNormalMoments(location: number, scale: number, shape: number): Moments {
  const delta = shape / Math.sqrt(1 + shape * shape);
  const adjustedMean = delta * Math.sqrt(2 / Math.PI);
  return { mean: location + scale * adjustedMean, sd: scale * Math.sqrt(1 - adjustedMean * adjustedMean) };
}

function triangularMoments(min: number, mode: number, max: number): Moments {
  const width = max - min;
  const modeOffset = mode - min;
  return {
    mean: min + (width + modeOffset) / 3,
    sd: Math.sqrt((width * width + modeOffset * modeOffset - width * modeOffset) / 18),
  };
}

function measure(sample: Sample, seed: string): Moments {
  const rng = createRandom(seed);
  let mean = 0;
  let sumSquaredDeviations = 0;
  const count = 100_000;
  for (let index = 1; index <= count; index++) {
    const value = sample(rng);
    const deviation = value - mean;
    mean += deviation / index;
    sumSquaredDeviations += deviation * (value - mean);
  }
  return { mean, sd: Math.sqrt(sumSquaredDeviations / count) };
}

describe('distribution vectors', () => {
  const vectors: [string, Sample, number[]][] = [
    ['logNormal', (rng) => rng.logNormal(0.35, 0.25),
      [1.3718709566508278, 1.3758276041210515, 1.7010277672130307, 1.104467210887417,
        1.8269916710978047, 1.5568847155675078, 1.7834652051050948, 2.181468269198838]],
    ['skewNormal', (rng) => rng.skewNormal(4, 2, -3),
      [3.7629411149933656, 3.888186216770758, 2.422336356105309, 1.4863950606960925,
        1.7833106705019488, 3.677666868582551, 1.9282956475423365, 0.54985771936281]],
    ['triangular', (rng) => rng.triangular(-2, 1, 7),
      [6.280403898739414, 5.607137497171715, 5.809786238491261, 4.062317254316405,
        3.1859646888117847, 1.4710025563353533, 1.209850499661414, -0.1842860784683289]],
    ['exponential', (rng) => rng.exponential(0.75),
      [0.012847340170426486, 0.04878455178730139, 0.0354449777330783, 0.2321766802391696,
        0.41849405832926756, 1.1132784018928925, 1.2930933536924392, 2.8038391931434106]],
  ];
  it.each(vectors)('%s matches eight frozen outputs', (_name, sample, expected) => {
    const rng = createRandom('distribution-vectors');
    expect(expected.map(() => sample(rng))).toEqual(expected);
  });
});

describe('distribution moments', () => {
  const cases: [string, Sample, Moments][] = [
    ['logNormal A', (rng) => rng.logNormal(0.4, 0.2), logNormalMoments(0.4, 0.2)],
    ['logNormal B', (rng) => rng.logNormal(-0.2, 0.45), logNormalMoments(-0.2, 0.45)],
    ['skewNormal A', (rng) => rng.skewNormal(2, 1.5, 3), skewNormalMoments(2, 1.5, 3)],
    ['skewNormal B', (rng) => rng.skewNormal(5, 2, -1.5), skewNormalMoments(5, 2, -1.5)],
    ['triangular A', (rng) => rng.triangular(0, 1, 5), triangularMoments(0, 1, 5)],
    ['triangular B', (rng) => rng.triangular(1, 7, 7), triangularMoments(1, 7, 7)],
    ['exponential A', (rng) => rng.exponential(0.75), { mean: 4 / 3, sd: 4 / 3 }],
    ['exponential B', (rng) => rng.exponential(2.5), { mean: 0.4, sd: 0.4 }],
  ];
  it.each(cases)('%s mean and standard deviation are within 1% over 100,000 draws', (name, sample, target) => {
    const actual = measure(sample, 'moments ' + name);
    expect(Math.abs(actual.mean - target.mean)).toBeLessThanOrEqual(0.01 * Math.abs(target.mean));
    expect(Math.abs(actual.sd - target.sd)).toBeLessThanOrEqual(0.01 * target.sd);
  });
});

const drawCounts: [string, Sample, number][] = [
  ['normal', (rng) => rng.normal(4, 2), 12],
  ['logNormal', (rng) => rng.logNormal(0.35, 0.25), 2],
  ['skewNormal', (rng) => rng.skewNormal(4, 2, -3), 2],
  ['triangular', (rng) => rng.triangular(-2, 1, 7), 1],
  ['exponential', (rng) => rng.exponential(0.75), 1],
  ['normal with zero spread', (rng) => rng.normal(4, 0), 12],
  ['logNormal with zero spread', (rng) => rng.logNormal(0, 0), 2],
  ['skewNormal with zero spread', (rng) => rng.skewNormal(4, 0, -3), 2],
  ['triangular with zero spread', (rng) => rng.triangular(4, 4, 4), 1],
];

it.each(drawCounts)('%s consumes the documented number of words', (_name, sample, words) => {
  const rng = createRandom('draw-count');
  const reference = createRandom('draw-count');
  sample(rng);
  for (let i = 0; i < words; i++) reference.next();
  expect(rng.next()).toBe(reference.next());
});

it('returns the location of zero-spread distributions', () => {
  const rng = createRandom('zero-spread');
  expect(rng.normal(4, 0)).toBe(4);
  expect(rng.logNormal(0, 0)).toBe(1);
  expect(rng.skewNormal(4, 0, -3)).toBe(4);
  expect(rng.triangular(4, 4, 4)).toBe(4);
});

it('documents and preserves floating point overflow and underflow', () => {
  const rng = createRandom('floating-point-range');
  expect(rng.logNormal(800, 0)).toBe(Infinity);
  expect(rng.logNormal(-800, 0)).toBe(0);
  expect(rng.exponential(Number.MIN_VALUE)).toBe(Infinity);
});

it('rejects invalid parameters without consuming a word', () => {
  const rng = createRandom('invalid-distributions');
  expect(() => rng.logNormal(0, -1)).toThrow(RangeError);
  expect(() => rng.skewNormal(0, -1, 1)).toThrow(RangeError);
  expect(() => rng.skewNormal(0, 1, Infinity)).toThrow(RangeError);
  expect(() => rng.triangular(0, 3, 2)).toThrow(RangeError);
  expect(() => rng.triangular(1, 1, 0)).toThrow(RangeError);
  expect(() => rng.exponential(0)).toThrow(RangeError);
  expect(rng.next()).toBe(createRandom('invalid-distributions').next());
});
