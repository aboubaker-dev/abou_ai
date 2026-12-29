import type { AnswerMeta } from '../../types';
import { META_MARK } from './prompt';

const strings = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').slice(0, max) : [];

/** Splits streamed text into the visible answer and the trailing metadata block. */
export function parseAnswer(raw: string): { content: string; meta?: AnswerMeta } {
  const at = raw.lastIndexOf(META_MARK);
  if (at === -1) {
    // Hide a marker that is only partly received.
    for (let n = META_MARK.length - 1; n >= 3; n--) {
      if (raw.endsWith(META_MARK.slice(0, n))) return { content: raw.slice(0, -n).trimEnd() };
    }
    return { content: raw };
  }
  const content = raw.slice(0, at).trimEnd();
  const tail = raw.slice(at + META_MARK.length);
  const json = tail.slice(tail.indexOf('{'), tail.lastIndexOf('}') + 1);
  try {
    const o = JSON.parse(json) as Record<string, unknown>;
    const conf = o.confidence;
    return {
      content,
      meta: {
        sources: strings(o.sources, 8),
        assumptions: strings(o.assumptions, 8),
        confidence: conf === 'high' || conf === 'medium' || conf === 'low' ? conf : undefined,
        confidenceNote: typeof o.confidenceNote === 'string' ? o.confidenceNote : undefined,
        followups: strings(o.followups, 3),
        title: typeof o.title === 'string' ? o.title.replace(/\s+/g, ' ').trim().slice(0, 48) : undefined,
      },
    };
  } catch {
    return { content };
  }
}
