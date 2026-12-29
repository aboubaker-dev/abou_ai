/** Hosted preview: asks Claude through the artifact runtime, on the viewer's own account. No API key. */
import { buildSystemPrompt } from './prompt';
import type { ChatTurn, Provider } from './types';

type Sample = (
  input: { role: 'user' | 'assistant'; content: string }[],
  options: { signal: AbortSignal; cache: false; modelTier: 'default' | 'complex'; images?: Blob[]; onText: (u: { delta: string }) => void },
) => Promise<{ text: string; truncated: boolean }>;

declare global {
  interface Window { claude?: { use(name: 'sample'): Promise<Sample | null> } }
}

const ERRORS: Record<string, string> = {
  not_granted: 'Permission to use Claude was not given. Reload the page to be asked again.',
  rate_limited: 'Usage limit or too many requests. Wait a moment, then retry.',
  session_expired: 'Please sign in to Claude again.',
  sampling_disabled: 'Claude is not available for this account.',
  refused: 'Claude declined this request. Try asking differently.',
  image_rejected: 'That image could not be used. Try a different file.',
  prompt_too_large: 'This conversation is too long. Start a new chat.',
};

const MAX_BYTES = 200_000;

const textOf = (t: ChatTurn) => [
  ...(t.attachments ?? []).filter((a) => a.kind === 'text' && a.data).map((a) => `File "${a.name}":\n${a.data}`),
  t.text || '(see attachment)',
].join('\n\n');

export const artifactProvider: Provider = async function* (req) {
  const sample = await window.claude?.use('sample');
  if (!sample) throw new Error('Claude is not available in this view.');

  const turns = req.turns.map((t) => ({ role: t.role, content: textOf(t) }));
  const size = () => new Blob(turns.map((t) => t.content)).size;
  while (turns.length > 1 && (size() > MAX_BYTES || turns[0].role === 'assistant')) turns.shift();

  const last = [...req.turns].reverse().find((t) => t.role === 'user');
  const images = await Promise.all(
    (last?.attachments ?? []).filter((a) => a.kind === 'image' && a.data).map(async (a) => (await fetch(a.data)).blob()),
  );

  // Bridge the callback stream into an async generator.
  const queue: string[] = [];
  let wake = () => {};
  let done = false;
  let failure: { code?: string } | undefined;
  let truncated = false;
  sample([{ role: 'user', content: buildSystemPrompt(req) }, ...turns], {
    signal: req.signal,
    cache: false,
    modelTier: req.length === 'deep' ? 'complex' : 'default',
    ...(images.length ? { images } : {}),
    onText: ({ delta }) => { queue.push(delta); wake(); },
  }).then((r) => { truncated = r.truncated; }, (e) => { failure = e; }).finally(() => { done = true; wake(); });

  for (;;) {
    while (queue.length) yield queue.shift()!;
    if (done) break;
    await new Promise<void>((r) => { wake = r; });
  }
  if (failure && !req.signal.aborted) throw new Error(ERRORS[failure.code ?? ''] ?? 'Claude could not answer. Please retry.');
  if (truncated) yield '\n\n> [!WARNING]\n> The answer was cut off.';
};
