import { cos, exp, ln, sin } from './det-math.ts';

const wordRange = 0x1_0000_0000;
const doubleWordRange = 1n << 64n;
const pi = 3.141592653589793;
// The label alphabet excludes the seed/path separator |.
const forkLabel = /^[a-z0-9:_-]+$/;

export interface Random {
  readonly path: string;

  /** Starts a named substream without consuming any words. */
  fork(label: string): Random;

  /** Consumes one 32-bit word. */
  next(): number;

  /** Consumes one word per attempt, or two for ranges wider than 2^32. Rejected attempts retry. */
  int(min: number, maxInclusive: number): number;

  /** Consumes one word, including for probabilities 0 and 1. */
  chance(p: number): boolean;

  /** Consumes the same number of words as int(0, items.length - 1). */
  pick<T>(items: readonly T[]): T;

  /** Consumes one word for finite, nonnegative weights with a finite positive sum. */
  weighted<T>(items: readonly { item: T; weight: number }[]): T;

  /** Consumes exactly 12 words, including for zero standard deviation. Overflow can return ±Infinity. */
  normal(mean: number, sd: number): number;

  /**
   * Consumes two words, even for zero spread. Parameters describe the mean and
   * deviation of the logarithm. Overflow returns Infinity and underflow can return zero.
   */
  logNormal(logMean: number, logSd: number): number;

  /**
   * Consumes two words, even for zero scale. Shape zero is symmetric and the
   * sign controls skew direction. Overflow can return ±Infinity.
   */
  skewNormal(location: number, scale: number, shape: number): number;

  /** Consumes one word, even for coincident bounds. The mode may be either endpoint. */
  triangular(min: number, mode: number, max: number): number;

  /** Consumes one word. Rate is the reciprocal of the distribution mean. Overflow returns Infinity. */
  exponential(rate: number): number;
}

// PRD-02 pins cyrb128 seeding and the sfc32 transition below. Changing either
// shifts every stream and requires a golden update with a reason.
function cyrb128(input: string): [number, number, number, number] {
  let a = 1779033703;
  let b = 3144134277;
  let c = 1013904242;
  let d = 2773480762;

  for (let i = 0; i < input.length; i++) {
    const unit = input.charCodeAt(i);
    a = b ^ Math.imul(a ^ unit, 597399067);
    b = c ^ Math.imul(b ^ unit, 2869860233);
    c = d ^ Math.imul(c ^ unit, 951274213);
    d = a ^ Math.imul(d ^ unit, 2716044179);
  }

  a = Math.imul(c ^ (a >>> 18), 597399067);
  b = Math.imul(d ^ (b >>> 22), 2869860233);
  c = Math.imul(a ^ (c >>> 17), 951274213);
  d = Math.imul(b ^ (d >>> 19), 2716044179);
  const combined = a ^ b ^ c ^ d;
  return [combined, b ^ combined, c ^ combined, d ^ combined];
}

export function createRandom(seed: string): Random {
  return createStream(seed, '');
}

function createStream(seed: string, path: string): Random {
  let [a, b, c, counter] = cyrb128(seed + '|' + path);

  function nextWord(): number {
    const word = (a + b + counter) >>> 0;
    counter = (counter + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + word) | 0;
    return word;
  }

  function next(): number {
    return nextWord() / wordRange;
  }

  // Midpoints of the 32-bit uniform buckets keep logarithm inputs strictly positive.
  function openUniform(): number {
    return (nextWord() + 0.5) / wordRange;
  }

  // Box–Muller provides the normal pair needed for skewNormal with two words.
  // logNormal uses the same transform because exponentiating the bounded
  // 12-uniform approximation changes its upper tail and closed-form moments.
  // Keep normal() on its existing 12-word sequence and draw contract.
  function normalPolar(): { radius: number; angle: number } {
    const radius = Math.sqrt(-2 * ln(openUniform()));
    const angle = (2 * openUniform() - 1) * pi;
    return { radius, angle };
  }

  function int(min: number, maxInclusive: number): number {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(maxInclusive) || min > maxInclusive) {
      throw new RangeError('int requires ordered safe integer bounds');
    }

    // Exclude the incomplete final bucket before reducing modulo the range.
    const width = maxInclusive - min + 1;
    if (width <= wordRange) {
      const limit = wordRange - wordRange % width;
      let word: number;
      do {
        word = nextWord();
      } while (word >= limit);
      return min + word % width;
    }

    const lower = BigInt(min);
    const wideWidth = BigInt(maxInclusive) - lower + 1n;
    const limit = doubleWordRange - doubleWordRange % wideWidth;
    let word: bigint;
    do {
      word = (BigInt(nextWord()) << 32n) | BigInt(nextWord());
    } while (word >= limit);
    return Number(lower + word % wideWidth);
  }

  return {
    path,
    fork(label) {
      if (typeof label !== 'string' || !forkLabel.test(label)) {
        throw new RangeError('fork requires a label matching ^[a-z0-9:_-]+$');
      }
      const childPath = path === '' ? label : path + '/' + label;
      return createStream(seed, childPath);
    },
    next,
    int,
    chance(p) {
      if (!(p >= 0 && p <= 1)) {
        throw new RangeError('chance requires a probability in [0, 1]');
      }
      return next() < p;
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new RangeError('pick requires at least one item');
      }
      return items[int(0, items.length - 1)]!;
    },
    normal(mean, sd) {
      if (!Number.isFinite(mean) || !Number.isFinite(sd) || sd < 0) {
        throw new RangeError('normal requires a finite mean and finite, nonnegative standard deviation');
      }
      let sum = 0;
      for (let i = 0; i < 12; i++) {
        sum += next();
      }
      return mean + sd * (sum - 6);
    },
    logNormal(logMean, logSd) {
      if (!Number.isFinite(logMean) || !Number.isFinite(logSd) || logSd < 0) {
        throw new RangeError('logNormal requires a finite log mean and finite, nonnegative log deviation');
      }
      const { radius, angle } = normalPolar();
      const standardNormal = radius * cos(angle);
      return exp(logMean + logSd * standardNormal);
    },
    skewNormal(location, scale, shape) {
      if (!Number.isFinite(location) || !Number.isFinite(scale) || scale < 0 || !Number.isFinite(shape)) {
        throw new RangeError('skewNormal requires a finite location, finite nonnegative scale and finite shape');
      }
      const { radius, angle } = normalPolar();
      const adjustment = Math.max(1, Math.abs(shape));
      const skew = shape / adjustment;
      const symmetric = 1 / adjustment;
      const normalization = Math.sqrt(skew * skew + symmetric * symmetric);
      const standardSkewNormal = radius
        * ((skew / normalization) * Math.abs(cos(angle)) + (symmetric / normalization) * sin(angle));
      return location + scale * standardSkewNormal;
    },
    triangular(min, mode, max) {
      const width = max - min;
      if (!Number.isFinite(width) || !(min <= mode && mode <= max)) {
        throw new RangeError('triangular requires finite bounds with min <= max and a mode within them');
      }
      const draw = openUniform();
      if (width === 0) return min;
      const split = (mode - min) / width;
      return draw < split
        ? min + width * Math.sqrt(draw * split)
        : max - width * Math.sqrt((1 - draw) * (1 - split));
    },
    exponential(rate) {
      if (!Number.isFinite(rate) || rate <= 0) {
        throw new RangeError('exponential requires a positive finite rate');
      }
      return -ln(openUniform()) / rate;
    },
    weighted<T>(items: readonly { item: T; weight: number }[]): T {
      let total = 0;
      for (const { weight } of items) {
        if (!Number.isFinite(weight) || weight < 0) {
          throw new RangeError('weighted requires finite, nonnegative weights');
        }
        total += weight;
      }
      if (!Number.isFinite(total) || total <= 0) {
        throw new RangeError('weighted requires a finite positive weight sum');
      }

      const roll = next();
      let cumulative = 0;
      for (const { item, weight } of items) {
        cumulative += weight;
        if (roll < cumulative / total) {
          return item;
        }
      }
      throw new Error('weighted could not select an item');
    },
  };
}
