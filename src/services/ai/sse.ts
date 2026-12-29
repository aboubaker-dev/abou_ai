/** Yields the `data:` payload of each server-sent event. */
export async function* readSSE(res: Response): AsyncGenerator<string> {
  if (!res.body) throw new Error('The provider returned an empty response.');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() + '\n' : decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.startsWith('data:')) {
          const data = line.slice(5).trim();
          if (data) yield data;
        }
      }
      if (done) return;
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

export async function httpError(res: Response): Promise<Error> {
  let detail = '';
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    detail = body.error?.message ?? '';
  } catch { /* not JSON */ }
  const hint =
    res.status === 401 || res.status === 403 ? 'Check your API key in Settings.'
    : res.status === 404 ? 'Check the model name and base URL in Settings.'
    : res.status === 429 ? 'The provider is rate limiting you. Wait a moment and retry.'
    : res.status >= 500 ? 'The provider is having trouble. Retry shortly.' : '';
  return new Error(`Request failed (${res.status}). ${detail} ${hint}`.trim());
}
