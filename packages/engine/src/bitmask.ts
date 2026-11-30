/** Bit for digit d (1-based): digit 1 is bit 0. */
export function bit(d: number): number {
  return 1 << (d - 1);
}

export function popcount(m: number): number {
  let n = 0;
  while (m !== 0) {
    m &= m - 1;
    n++;
  }
  return n;
}

/** Digits set in the mask, ascending. */
export function digitsOf(m: number): number[] {
  const out: number[] = [];
  for (let d = 1; m !== 0; d++, m >>>= 1) {
    if (m & 1) out.push(d);
  }
  return out;
}

/** The digit if exactly one bit is set, else 0. */
export function singleDigit(m: number): number {
  if (m === 0 || (m & (m - 1)) !== 0) return 0;
  return 32 - Math.clz32(m);
}
