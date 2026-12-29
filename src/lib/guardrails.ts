export const MAX_CHARS = 20000;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 10;
const sent: number[] = [];

/** Client-side courtesy limit. Returns seconds to wait, or 0 and records the send. */
export function rateLimit(): number {
  const now = Date.now();
  while (sent.length && now - sent[0] > WINDOW_MS) sent.shift();
  if (sent.length >= MAX_PER_WINDOW) return Math.ceil((WINDOW_MS - (now - sent[0])) / 1000);
  sent.push(now);
  return 0;
}

function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}

/** A hint only: pattern matching misses things and sometimes over-reports. */
export function detectPII(text: string): string[] {
  const found: string[] = [];
  if (/[\w.+-]+@[\w-]+\.[\w.]{2,}/.test(text)) found.push('email address');
  if (/(\+212|\b0)[5-7](?:[ .-]?\d){8}\b|\+\d{1,3}(?:[ .-]?\d){8,12}\b/.test(text)) found.push('phone number');
  if ((text.match(/\b(?:\d[ -]?){13,19}\b/g) ?? []).some((m) => luhn(m.replace(/\D/g, '')))) found.push('payment card number');
  if (/\b(sk-[\w-]{16,}|ghp_\w{20,}|AKIA[0-9A-Z]{16})\b/.test(text)) found.push('API key');
  if (/\b(password|mot de passe)\s*[:=]\s*\S+/i.test(text)) found.push('password');
  return found;
}
