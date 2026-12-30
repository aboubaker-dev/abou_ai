/** The single entry point the UI uses to talk to any AI provider. */
import type { ProviderId, Settings } from '../../types';
import { loadKey } from '../../lib/storage';
import { SANDBOX } from '../../lib/env';
import { anthropicProvider } from './anthropic';
import { artifactProvider } from './artifact';
import { mockProvider } from './mock';
import { clearerImage, createImage, isClearerRequest, isImageRequest, orImage } from './image';
import { openaiProvider } from './openai';
import type { GenerateRequest, ProviderConfig } from './types';

export const envKey = (p: ProviderId): string =>
  p === 'anthropic' ? import.meta.env.VITE_ANTHROPIC_API_KEY ?? ''
  : p === 'openai' ? import.meta.env.VITE_OPENAI_API_KEY ?? '' : '';

let server: { ready: boolean; model: string } | null = null;

/** Asks once whether this site's own server can answer. */
export async function checkServer(): Promise<boolean> {
  if (SANDBOX) return false;
  try {
    const res = await fetch('/api/health');
    server = res.ok ? ((await res.json()) as { ready: boolean; model: string }) : null;
  } catch {
    server = null;
  }
  return Boolean(server?.ready);
}

/** Which provider will actually run, and why it may differ from the chosen one. */
export function resolveProvider(s: Settings): { id: ProviderId; cfg: ProviderConfig; reason?: string } {
  const demo = (reason?: string) => ({ id: 'mock' as const, cfg: { apiKey: '', model: 'demo', baseUrl: '' }, reason });
  if (SANDBOX) {
    if (s.previewDemo || !window.claude) return demo();
    return { id: 'artifact', cfg: { apiKey: '', model: 'Claude', baseUrl: '' } };
  }
  if (s.provider === 'server') {
    return server?.ready ? { id: 'server', cfg: { apiKey: '', model: server.model, baseUrl: '/api' } } : demo('The site server is not set up');
  }
  if (s.provider === 'mock' || s.provider === 'artifact') return demo();
  const apiKey = loadKey(s.provider) || envKey(s.provider);
  if (s.provider === 'anthropic') {
    if (!apiKey) return demo('No Anthropic key yet');
    return { id: 'anthropic', cfg: { apiKey, model: s.anthropicModel, baseUrl: '' } };
  }
  const local = /^https?:\/\/(localhost|127\.0\.0\.1)/.test(s.openaiBaseUrl);
  if (!s.openaiModel) return demo('No model name set');
  if (!apiKey && !local) return demo('No API key yet');
  return { id: 'openai', cfg: { apiKey, model: s.openaiModel, baseUrl: s.openaiBaseUrl } };
}

/** The site's own server is down: say so instead of inventing a sample answer. */
// eslint-disable-next-line require-yield
async function* offline(): AsyncGenerator<string, void, void> {
  await checkServer();
  throw new Error('elbo is not connected yet. Start the server, then press Regenerate.');
}

export function streamAnswer(req: GenerateRequest, settings: Settings) {
  const { id, cfg } = resolveProvider(settings);
  if (id === 'mock' && settings.provider === 'server' && !SANDBOX) return { provider: 'server' as const, stream: offline() };
  const last = req.turns[req.turns.length - 1];
  const photo = last?.attachments?.find((a) => a.kind === 'image' && a.data);
  if (id === 'server' && photo && !req.modifier && isClearerRequest(last.text)) return { provider: id, stream: clearerImage(photo.data, req.signal) };
  if (id === 'server' && last && !req.modifier && !last.attachments?.length && isImageRequest(last.text)) return { provider: id, stream: createImage(last.text, req.signal) };
  const provider = id === 'artifact' ? artifactProvider : id === 'anthropic' ? anthropicProvider : id === 'openai' || id === 'server' ? openaiProvider : mockProvider;
  const stream = provider(req, cfg);
  return { provider: id, stream: id === 'server' && !req.modifier ? orImage(stream, req.signal) : stream };
}
