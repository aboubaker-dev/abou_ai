import { buildSystemPrompt } from './prompt';
import { httpError, readSSE } from './sse';
import type { ChatTurn, Provider } from './types';

const MAX_TOKENS = { concise: 4000, balanced: 8000, deep: 16000, fable: 16000, turbo: 4000 };

function toContent(turn: ChatTurn) {
  const blocks: unknown[] = [];
  for (const a of turn.attachments ?? []) {
    if (a.kind === 'image' && a.data) {
      blocks.push({ type: 'image', source: { type: 'base64', media_type: a.mime, data: a.data.split(',')[1] } });
    } else if (a.kind === 'text' && a.data) {
      blocks.push({ type: 'text', text: `File "${a.name}":\n${a.data}` });
    }
  }
  blocks.push({ type: 'text', text: turn.text || '(see attachment)' });
  return blocks;
}

export const anthropicProvider: Provider = async function* (req, cfg) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal: req.signal,
    headers: {
      'content-type': 'application/json',
      'x-api-key': cfg.apiKey,
      'anthropic-version': '2023-06-01',
      // Required for direct browser calls with the user's own key.
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    // Newer Claude models reject `temperature`, so creativity is expressed in the system prompt.
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: MAX_TOKENS[req.length],
      stream: true,
      system: buildSystemPrompt(req),
      messages: req.turns.map((t) => ({ role: t.role, content: toContent(t) })),
    }),
  });
  if (!res.ok) throw await httpError(res);
  for await (const data of readSSE(res)) {
    const ev = JSON.parse(data) as {
      type: string;
      delta?: { type?: string; text?: string; stop_reason?: string };
      error?: { message?: string };
    };
    if (ev.type === 'error') throw new Error(ev.error?.message ?? 'The stream failed.');
    if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') yield ev.delta.text ?? '';
    if (ev.type === 'message_delta' && ev.delta?.stop_reason === 'max_tokens')
      yield '\n\n> [!WARNING]\n> The answer hit the length limit and was cut off.';
    if (ev.type === 'message_delta' && ev.delta?.stop_reason === 'refusal')
      yield '\n\n> [!NOTE]\n> The model declined to continue this answer.';
    if (ev.type === 'message_stop') return;
  }
  if (!req.signal.aborted) throw new Error('The connection closed before the answer finished.');
};
