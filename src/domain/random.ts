const wordRange = 0x1_0000_0000;
const doubleWordRange = 1n << 64n;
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

  /** Consumes exactly 12 words, including for zero standard deviation. */
  normal(mean: number, sd: number): number;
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
