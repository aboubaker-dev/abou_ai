import { buildSystemPrompt } from './prompt';
import { httpError, readSSE } from './sse';
import type { ChatTurn, Provider } from './types';

/** Works with any OpenAI-compatible /chat/completions endpoint, including local Ollama. */
function toContent(turn: ChatTurn, sendVideo: boolean) {
  const files = (turn.attachments ?? []).filter((a) => a.kind === 'text' && a.data);
  const images = (turn.attachments ?? []).filter((a) => a.kind === 'image' && a.data);
  const text = [...files.map((f) => `File "${f.name}":\n${f.data}`), turn.text || '(see attachment)'].join('\n\n');
  const videos = sendVideo ? (turn.attachments ?? []).filter((a) => a.kind === 'video' && a.data) : [];
  if (!images.length && !videos.length) return text;
  return [
    { type: 'text', text },
    ...images.map((i) => ({ type: 'image_url', image_url: { url: i.data } })),
    ...videos.map((v) => ({ type: 'video_url', video_url: { url: v.data, mime_type: v.mime } })),
  ];
}

export const openaiProvider: Provider = async function* (req, cfg) {
  // Only the newest video is sent again, to keep requests small enough.
  const withVideo = [...req.turns].reverse().find((t) => t.attachments?.some((a) => a.kind === 'video' && a.data));
  const send = (withTemperature: boolean) =>
    fetch(`${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      signal: req.signal,
      headers: {
        'content-type': 'application/json',
        ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: cfg.model,
        stream: true,
        // Only the site's own server understands this; it is how the elbo models differ.
        ...(cfg.baseUrl === '/api' ? { reasoning_effort: req.effort ?? 'medium' } : {}),
        ...(cfg.baseUrl === '/api' && (req.length === 'deep' || req.length === 'fable') ? { claude: req.length === 'deep' ? 'opus' : 'fable' } : {}),
        ...(cfg.baseUrl === '/api' && req.length === 'turbo' ? { turbo: true } : {}),
        ...(withTemperature ? { temperature: req.temperature } : {}),
        messages: [
          { role: 'system', content: buildSystemPrompt(req, cfg.baseUrl !== '/api' ? cfg.model
            // The site's server hands some choices to another AI, which has to know its own name.
            : req.length === 'turbo' ? 'openai/gpt-oss-120b, served by Groq'
            : req.length === 'deep' ? 'claude-opus-5-6' : req.length === 'fable' ? 'claude-fable-5-2' : cfg.model) },
          ...req.turns.map((t) => ({ role: t.role, content: t.role === 'assistant' ? t.text : toContent(t, t === withVideo) })),
        ],
      }),
    });

  let res = await send(true);
  if (res.status === 400 && (await res.clone().text()).includes('temperature')) res = await send(false);
  if (!res.ok) throw await httpError(res);
  for await (const data of readSSE(res)) {
    if (data === '[DONE]') return;
    const ev = JSON.parse(data) as {
      choices?: { delta?: { content?: string }; finish_reason?: string | null }[];
      error?: { message?: string };
    };
    if (ev.error) throw new Error(ev.error.message ?? 'The stream failed.');
    const choice = ev.choices?.[0];
    if (choice?.delta?.content) yield choice.delta.content;
    if (choice?.finish_reason === 'length') yield '\n\n> [!WARNING]\n> The answer hit the length limit and was cut off.';
  }
};
