const ln2High = 0.6931471803691238;
const ln2Low = 1.9082149292705877e-10;
const ln2 = ln2High + ln2Low;
const expOverflowLimit = 709.782712893384;
const pi = 3.141592653589793;
const twoTo52 = 4503599627370496;

// 2π rounded to the nearest multiple of 2^-1152. The extra precision
// keeps reduction accurate even for angles near the top of binary64.
const scaledPeriod = 0x6487ed5110b4611a62633145c06e0e68948127044533e63a0105df531d89cd9128a5043cc71a026ef7ca8cd9e69d218d98158536f92f8a1ba7f09ab6b6a8e122f242dabb312f3f637a262174d31bf6b585ffae5b7a035bf6f71c35fdad44cfd2d74f9208be258ff324943328f6722d9ee1003e5c50b1df82cc6d241b0e2ae9cd348b1fd47e9267afc1b2ae91ee51d6cb1n;
const angleScale = 0x1_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000_0000000000000000n;
const twoTo192 = 0x1_0000000000000000_0000000000000000_0000000000000000n;
const twoTo960 = 9.7453140114e288;

export function exp(value: number): number {
  if (value > expOverflowLimit) return Infinity;
  if (value < -745.1332191019411) return 0;
  if (Number.isNaN(value)) return NaN;

  // Reduce to roughly [-ln(2)/2, ln(2)/2], retaining the low bits of ln(2).
  let exponent = 0;
  while (value > (exponent + 0.5) * ln2) exponent++;
  while (value < (exponent - 0.5) * ln2) exponent--;
  const reduced = (value - exponent * ln2High) - exponent * ln2Low;

  let term = 1;
  let sum = 1;
  for (let k = 1; k <= 16; k++) {
    term *= reduced / k;
    sum += term;
  }

  // Accumulate the binary scale separately to round only once for subnormals.
  let scale = 1;
  if (exponent === 1024) {
    sum *= 2;
    exponent--;
  } else if (exponent === -1075) {
    sum /= 2;
    exponent++;
  }
  while (exponent > 0) {
    scale *= 2;
    exponent--;
  }
  while (exponent < 0) {
    scale /= 2;
    exponent++;
  }
  return sum * scale;
}

export function ln(value: number): number {
  if (value === 0) return -Infinity;
  if (value < 0 || Number.isNaN(value)) return NaN;
  if (value === Infinity) return Infinity;

  // Scale to [1/sqrt(2), sqrt(2)], where the atanh series converges rapidly.
  let exponent = 0;
  while (value > 1.4142135623730951) {
    value /= 2;
    exponent++;
  }
  while (value < 0.7071067811865476) {
    value *= 2;
    exponent--;
  }

  const ratio = (value - 1) / (value + 1);
  const square = ratio * ratio;
  let power = ratio;
  let sum = ratio;
  for (let k = 3; k <= 35; k += 2) {
    power *= square;
    sum += power / k;
  }
  return exponent * ln2High + (2 * sum + exponent * ln2Low);
}

function reduceAngle(value: number): number {
  if (!Number.isFinite(value)) return NaN;
  const sign = value < 0 ? -1 : 1;
  let magnitude = sign * value;
  // Within this interval the series needs no periodic reduction. Cancellation
  // near pi can lose relative accuracy, but the absolute error stays small.
  if (magnitude <= pi) return value;

  // Recover the exact binary64 significand and scale on an integer grid.
  let unit = angleScale / BigInt(twoTo52);
  while (magnitude >= 2) {
    magnitude /= 2;
    unit *= 2n;
  }
  const scaled = BigInt(magnitude * twoTo52) * unit;
  const turns = (scaled + scaledPeriod / 2n) / scaledPeriod;
  const remainder = scaled - turns * scaledPeriod;
  return sign * Number(remainder / twoTo192) / twoTo960;
}

function clampUnit(value: number): number {
  // Roundoff in the series can otherwise land beyond either extremum.
  if (value < -1) return -1;
  if (value > 1) return 1;
  return value;
}

export function sin(value: number): number {
  const angle = reduceAngle(value);
  if (angle === 0) return angle;
  const square = -(angle * angle);
  let term = angle;
  let sum = angle;
  for (let k = 2; k <= 32; k += 2) {
    term *= square / (k * (k + 1));
    sum += term;
  }
  return clampUnit(sum);
}

export function cos(value: number): number {
  const angle = reduceAngle(value);
  const square = -(angle * angle);
  let term = 1;
  let sum = 1;
  for (let k = 1; k <= 31; k += 2) {
    term *= square / (k * (k + 1));
    sum += term;
  }
  return clampUnit(sum);
}

function squarePower(factor: number, exponent: number): number {
  let result = 1;
  // The caller bounds the exponent to 2^63, so this takes at most 64 steps.
  while (exponent > 0) {
    if (!Number.isInteger(exponent / 2)) {
      result *= factor;
      exponent--;
    }
    exponent /= 2;
    if (exponent > 0) factor *= factor;
  }
  return result;
}

function integerPower(base: number, exponent: number): number {
  if (base === 1) return 1;
  if (exponent > 0x8000_0000_0000_0000 || exponent < -0x8000_0000_0000_0000) {
    // At this exponent even the nearest binary64 neighbors of 1 overflow
    // or underflow. Avoid decomposing the entire binary64 exponent range.
    return (base > 1) === (exponent > 0) ? Infinity : 0;
  }
  if (exponent > 0) return squarePower(base, exponent);

  const denominator = squarePower(base, -exponent);
  // If the denominator overflows or goes subnormal, invert the base first.
  // This preserves results such as 2^-1024 that fit only as subnormals.
  const minimumNormal = 2.2250738585072014e-308;
  if (denominator === Infinity || denominator < minimumNormal) {
    return squarePower(1 / base, -exponent);
  }
  return 1 / denominator;
}

export function powf(base: number, exponent: number): number {
  if (exponent === 0) return 1;
  if (Number.isNaN(base) || Number.isNaN(exponent)) return NaN;

  const magnitude = base < 0 ? -base : base;
  if (!Number.isFinite(exponent)) {
    if (magnitude === 1) return NaN;
    return (magnitude > 1) === (exponent > 0) ? Infinity : 0;
  }

  const integer = Number.isInteger(exponent);
  const odd = integer && !Number.isInteger(exponent / 2);
  const negative = base < 0 || (base === 0 && 1 / base === -Infinity);
  const sign = negative && odd ? -1 : 1;
  if (base === 0) return exponent > 0 ? sign * 0 : sign * Infinity;
  if (magnitude === Infinity) return exponent > 0 ? sign * Infinity : sign * 0;
  if (base < 0 && !integer) return NaN;
  if (integer) return sign * integerPower(magnitude, exponent);
  if (exponent === 0.5) return Math.sqrt(magnitude);
  const logPower = exponent * ln(magnitude);
  if (logPower > expOverflowLimit) return Infinity;
  return exp(logPower);
}
