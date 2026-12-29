/**
 * Language models guess digits, so arithmetic is worked out here, exactly, with BigInt
 * fractions, and handed to the model. Handles + - * / x × ÷, decimals and parentheses.
 */
type Q = [bigint, bigint]; // numerator, denominator

const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a < 0n ? -a : a);
const q = (n: bigint, d: bigint): Q => {
  if (d === 0n) throw new Error('division by zero');
  const g = gcd(n, d) || 1n;
  return d < 0n ? [-n / g, -d / g] : [n / g, d / g];
};

export function evaluate(source: string): string | null {
  const tokens = source.replace(/[x×]/g, '*').replace(/÷/g, '/').match(/\d+(?:\.\d+)?|[-+*/()]|\S/g) ?? [];
  let i = 0;
  const factor = (): Q => {
    const t = tokens[i++];
    if (t === '-') { const [n, d] = factor(); return [-n, d]; }
    if (t === '(') { const v = sum(); if (tokens[i++] !== ')') throw new Error('bracket'); return v; }
    if (!t || !/^\d/.test(t)) throw new Error('number');
    const [whole, part = ''] = t.split('.');
    return q(BigInt(whole + part), 10n ** BigInt(part.length));
  };
  const product = (): Q => {
    let [n, d] = factor();
    while (tokens[i] === '*' || tokens[i] === '/') {
      const op = tokens[i++];
      const [m, e] = factor();
      [n, d] = op === '*' ? q(n * m, d * e) : q(n * e, d * m);
    }
    return [n, d];
  };
  const sum = (): Q => {
    let [n, d] = product();
    while (tokens[i] === '+' || tokens[i] === '-') {
      const op = tokens[i++];
      const [m, e] = product();
      [n, d] = q(op === '+' ? n * e + m * d : n * e - m * d, d * e);
    }
    return [n, d];
  };
  try {
    const [n, d] = sum();
    if (i !== tokens.length) return null;
    const abs = n < 0n ? -n : n;
    let text = `${n < 0n ? '-' : ''}${abs / d}`;
    let rest = abs % d;
    if (rest) {
      text += '.';
      for (let k = 0; k < 12 && rest; k++) { rest *= 10n; text += String(rest / d); rest %= d; }
      if (rest) text += '… (truncated)';
    }
    return text;
  } catch {
    return null;
  }
}

/**
 * Finds calculations in a message. A lone "-" or "/" inside a sentence is often a date or a
 * range, so those count only when the whole message is the calculation.
 */
export function calculations(message: string): string[] {
  if (message.length > 2000) return [];
  const whole = /^[\s\d.()+\-*/x×÷=?]+$/.test(message);
  // Line by line, without list numbers such as "1) " or "2. ", which are not part of a sum.
  const found = message.split('\n').flatMap((line) =>
    line.replace(/^\s*\d{1,2}[).:-]\s+/, '').match(/[(\d][\d \t.()+\-*/x×÷]*[\d)]/g) ?? []);
  return found
    .map((f) => f.trim())
    .filter((f) => /\d\s*\)?\s*[-+*/x×÷]\s*\(?\s*-?\d/.test(f) && (whole || /[*×÷+]|\d\s*x\s*\d/.test(f)))
    .slice(0, 5)
    .flatMap((f) => {
      const result = evaluate(f);
      return result === null ? [] : [`${f} = ${result}`];
    });
}
