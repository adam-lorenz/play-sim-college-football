import { describe, expect, it } from 'vitest';
import { cos, exp, ln, powf, sin } from '../src/domain/det-math.ts';
import { createRandom } from '../src/domain/random.ts';

const frozen = {
  exp: [
    [[-12], 0.000006144212353328211],
    [[-9], 0.0001234098040866796],
    [[-6], 0.002478752176666358],
    [[-4], 0.018315638888734182],
    [[-2], 0.1353352832366127],
    [[-1], 0.3678794411714424],
    [[-0.8], 0.4493289641172215],
    [[-0.4], 0.6703200460356392],
    [[-0.1], 0.9048374180359596],
    [[0], 1],
    [[0.1], 1.1051709180756473],
    [[0.25], 1.2840254166877418],
    [[0.5], 1.648721270700128],
    [[0.7], 2.0137527074704766],
    [[1], 2.7182818284590446],
    [[2], 7.3890560989306495],
    [[4], 54.598150033144236],
    [[6], 403.4287934927351],
    [[9], 8103.083927575383],
    [[12], 162754.79141900394],
  ],
  ln: [
    [[1e-300], -690.7755278982137],
    [[1e-12], -27.631021115928547],
    [[0.003], -5.809142990314027],
    [[0.025], -3.6888794541139363],
    [[0.1], -2.3025850929940455],
    [[0.25], -1.3862943611198906],
    [[0.5], -0.6931471805599453],
    [[0.65], -0.4307829160924542],
    [[0.75], -0.2876820724517809],
    [[0.9], -0.10536051565782627],
    [[1], 0],
    [[1.01], 0.009950330853168094],
    [[1.3], 0.26236426446749106],
    [[1.42], 0.3506568716131694],
    [[1.5], 0.4054651081081644],
    [[2], 0.6931471805599453],
    [[3], 1.0986122886681098],
    [[10], 2.302585092994046],
    [[1000000000000], 27.631021115928547],
    [[1e+300], 690.7755278982137],
  ],
  sin: [
    [[-1e+300], 0.8178819121159087],
    [[-1000], -0.8268795405320025],
    [[-20], -0.9129452507276277],
    [[-7], -0.6569865987187891],
    [[-4], 0.7568024953079283],
    [[-3.14], -0.0015926529164871977],
    [[-2], -0.9092974268256817],
    [[-1], -0.8414709848078965],
    [[-0.3], -0.29552020666133955],
    [[0], 0],
    [[0.25], 0.24740395925452294],
    [[0.7], 0.644217687237691],
    [[1], 0.8414709848078965],
    [[2], 0.9092974268256817],
    [[3], 0.14112000805986716],
    [[3.15], -0.008407247367148199],
    [[5], -0.9589242746631386],
    [[20], 0.9129452507276277],
    [[10000000000], -0.48750602508751073],
    [[1e+300], -0.8178819121159087],
  ],
  cos: [
    [[-1e+300], -0.5753861119575489],
    [[-1000], 0.5623790762907029],
    [[-20], 0.40808206181339196],
    [[-7], 0.7539022543433046],
    [[-4], -0.6536436208636122],
    [[-3.14], -0.9999987317275395],
    [[-2], -0.41614683654714246],
    [[-1], 0.5403023058681397],
    [[-0.3], 0.955336489125606],
    [[0], 1],
    [[0.25], 0.9689124217106447],
    [[0.7], 0.7648421872844884],
    [[1], 0.5403023058681397],
    [[2], -0.41614683654714246],
    [[3], -0.9899924966004455],
    [[3.15], -0.9999646584713419],
    [[5], 0.28366218546322636],
    [[20], 0.40808206181339196],
    [[10000000000], 0.8731196226768562],
    [[1e+300], -0.5753861119575489],
  ],
  powf: [
    [[-3,5], -243],
    [[-3,4], 81],
    [[-2,-3], -0.125],
    [[-2,1], -2],
    [[0,2], 0],
    [[0.01,0.25], 0.31622776601683783],
    [[0.125,-2], 64],
    [[0.25,0.5], 0.5],
    [[0.5,-1.5], 2.8284271247461907],
    [[0.8,1.2], 0.7650819998320296],
    [[1,7.3], 1],
    [[1.125,-3], 0.7023319615912208],
    [[1.3,0.2], 1.0538739520617835],
    [[2,0.5], 1.4142135623730951],
    [[2,9], 512],
    [[3,-2], 0.1111111111111111],
    [[5,1.5], 11.180339887498944],
    [[10,2.25], 177.8279410038924],
    [[25,-0.25], 0.447213595499958],
    [[100,0], 1],
  ],
} as const;

describe('deterministic math', () => {
  const cases = [
    {
      name: 'exp',
      reference: Math.exp,
      actual: exp,
      literals: frozen.exp,
      sample: (i: number): [number] => [-12 + 24 * i / 199],
    },
    {
      name: 'ln',
      reference: Math.log,
      actual: ln,
      literals: frozen.ln,
      sample: (i: number): [number] => [10 ** (-300 + 600 * i / 199)],
    },
    {
      name: 'sin',
      reference: Math.sin,
      actual: sin,
      literals: frozen.sin,
      sample: (i: number): [number] => [-1000 + 2000 * i / 199],
    },
    {
      name: 'cos',
      reference: Math.cos,
      actual: cos,
      literals: frozen.cos,
      sample: (i: number): [number] => [-1000 + 2000 * i / 199],
    },
  ] as const;

  for (const { name, reference, actual, literals, sample } of cases) {
    it(name + ' is within 1e-9 of the built-in over 200 samples', () => {
      for (let i = 0; i < 200; i++) {
        const args = sample(i);
        expect(Math.abs(actual(...args) - reference(...args))).toBeLessThan(1e-9);
      }
    });

    it(name + ' matches 20 frozen outputs exactly', () => {
      expect(literals).toHaveLength(20);
      for (const [[value], expected] of literals) {
        expect(actual(value)).toBe(expected);
      }
    });
  }

  it('powf is within 1e-9 of the built-in over 200 samples', () => {
    for (let i = 0; i < 20; i++) {
      const base = 0.25 + 9.75 * i / 19;
      for (let j = 0; j < 10; j++) {
        const exponent = -3.75 + 7.5 * j / 9;
        expect(Math.abs(powf(base, exponent) - Math.pow(base, exponent))).toBeLessThan(1e-9);
      }
    }
  });

  it('powf matches 20 frozen outputs exactly', () => {
    expect(frozen.powf).toHaveLength(20);
    for (const [[base, exponent], expected] of frozen.powf) {
      expect(powf(base, exponent)).toBe(expected);
    }
  });

  it('matches exactly on a grid of integer bases and exponents', () => {
    for (let base = -12; base <= 12; base++) {
      for (let exponent = -10; exponent <= 10; exponent++) {
        // The grid's integer terms are at most 12^10 and convert to binary64 exactly.
        // IEEE division then rounds the reciprocal once, independently of V8's Math.pow.
        const exact = Number(BigInt(base) ** BigInt(Math.abs(exponent)));
        const expected = exponent < 0 ? 1 / exact : exact;
        expect(powf(base, exponent)).toBe(expected);
      }
    }
  });

  it('handles exact large integer powers and fractional overflow', () => {
    expect(powf(2, 30)).toBe(1073741824);
    expect(powf(3, 3)).toBe(27);
    expect(powf(2, 1023)).toBe(8.98846567431158e307);
    expect(powf(2, 1024)).toBe(Infinity);
    expect(powf(-2, 1025)).toBe(-Infinity);
    expect(powf(2, -1024)).toBe(5.562684646268003e-309);
    expect(powf(2, -1074)).toBe(Number.MIN_VALUE);
    expect(powf(2, -1075)).toBe(0);
    expect(powf(-2, -1075)).toBe(-0);
    expect(powf(9, 0.5)).toBe(3);
    expect(powf(-0, 0.5)).toBe(0);
    expect(powf(Number.MAX_VALUE, 1.25)).toBe(Infinity);
    expect(powf(1 + Number.EPSILON, 2 ** 64)).toBe(Infinity);
    expect(powf(1 - Number.EPSILON / 2, 2 ** 64)).toBe(0);
  });

  it('keeps trigonometric results within [-1, 1] across a dense sweep', () => {
    for (let i = -8000; i <= 8000; i++) {
      const angle = i / 8;
      expect(Math.abs(sin(angle))).toBeLessThanOrEqual(1);
      expect(Math.abs(cos(angle))).toBeLessThanOrEqual(1);
    }
    expect(sin(Math.PI / 2)).toBe(1);
    expect(sin(3 * Math.PI / 2)).toBe(-1);
    expect(cos(Math.PI)).toBe(-1);
  });

  it('tracks exp across normal and subnormal inputs', () => {
    for (let i = -745; i <= 709; i++) {
      const reference = Math.exp(i);
      const tolerance = Math.max(Number.MIN_VALUE, reference * 1e-12);
      expect(Math.abs(exp(i) - reference)).toBeLessThanOrEqual(tolerance);
    }
  });

  it('handles special values and subnormal boundaries', () => {
    expect(exp(-Infinity)).toBe(0);
    expect(exp(Infinity)).toBe(Infinity);
    expect(exp(NaN)).toBeNaN();
    expect(exp(-745)).toBe(Number.MIN_VALUE);
    expect(exp(-746)).toBe(0);
    expect(ln(0)).toBe(-Infinity);
    expect(ln(-1)).toBeNaN();
    expect(ln(Infinity)).toBe(Infinity);
    expect(Math.abs(ln(Number.MIN_VALUE) - Math.log(Number.MIN_VALUE))).toBeLessThan(1e-9);
    expect(sin(-0)).toBe(-0);
    expect(sin(Infinity)).toBeNaN();
    expect(cos(-Infinity)).toBeNaN();
    expect(Math.abs(sin(Number.MAX_VALUE) - Math.sin(Number.MAX_VALUE))).toBeLessThan(1e-9);
    expect(powf(-0, -3)).toBe(-Infinity);
    expect(powf(-0, 3)).toBe(-0);
    expect(powf(-2, 0.5)).toBeNaN();
    expect(powf(NaN, 0)).toBe(1);
  });
});

describe('Random.normal', () => {
  it('uses exactly 12 uniforms even with a zero standard deviation', () => {
    const rng = createRandom('normal-draw-count');
    const reference = createRandom('normal-draw-count');
    let uniforms = 0;
    for (let i = 0; i < 12; i++) uniforms += reference.next();
    expect(rng.normal(4, 3)).toBe(4 + 3 * (uniforms - 6));
    expect(rng.next()).toBe(reference.next());

    expect(rng.normal(4, 0)).toBe(4);
    for (let i = 0; i < 12; i++) reference.next();
    expect(rng.next()).toBe(reference.next());
  });

  it('rejects invalid parameters before consuming a uniform', () => {
    const rng = createRandom('invalid-normal');
    expect(() => rng.normal(NaN, 1)).toThrow(RangeError);
    expect(() => rng.normal(0, -1)).toThrow(RangeError);
    expect(() => rng.normal(0, Infinity)).toThrow(RangeError);
    expect(rng.next()).toBe(createRandom('invalid-normal').next());
  });

  it('has the target mean and standard deviation across 100,000 draws', () => {
    const rng = createRandom('normal-distribution');
    const count = 100_000;
    let sum = 0;
    let squared = 0;
    for (let i = 0; i < count; i++) {
      const draw = rng.normal(0, 1);
      sum += draw;
      squared += draw * draw;
    }
    const mean = sum / count;
    const sd = Math.sqrt(squared / count - mean * mean);
    expect(Math.abs(mean)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(sd - 1)).toBeLessThanOrEqual(0.01);
  });
});
