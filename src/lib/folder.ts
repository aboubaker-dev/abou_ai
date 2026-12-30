/** Turns a folder or a .zip into one text the model can read. Secrets and heavy files are left out. */
const TOTAL = 300 * 1024;
const PER_FILE = 100 * 1024;
export const ZIP_LIMIT = 50 * 1048576;

const SKIP_DIR = /(^|\/)(node_modules|\.git|dist|dist-single|build|out|\.next|__pycache__|\.venv|venv|env|coverage|\.idea|\.vscode|__MACOSX|_to_delete)\//i;
const SECRET = /(^|\/)(\.env[^/]*|env\.json|[^/]*(secret|credential)s?[^/]*\.(json|ya?ml|txt|py|ini)|id_(rsa|ed25519)[^/]*|[^/]*\.(pem|key|p12|pfx|keystore|db|sqlite3?))$/i;
const LOCK = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|composer\.lock|poetry\.lock|[^/]*\.min\.(js|css)|[^/]*\.map)$/i;
const TEXT = /(\.(txt|md|csv|json|py|js|mjs|cjs|jsx|ts|tsx|html|css|scss|sql|java|c|h|cpp|cs|php|rb|go|rs|swift|kt|dart|vue|svelte|yml|yaml|toml|ini|xml|sh|bat|ps1)|(^|\/)(Dockerfile|Makefile|\.gitignore))$/i;

export interface Entry { path: string; size: number; text: () => Promise<string> }

/** Removes keys and passwords written inside the code itself. */
const redact = (s: string) => s
  .replace(/\b(AIza[\w-]{30,}|sk-[\w-]{16,}|ghp_\w{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16})/g, '[hidden]')
  .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[hidden]')
  .replace(/((?:api[_-]?key|secret|token|passwo?r?d)\w*["']?\s*[:=]\s*)(["'])(?:(?!\2)[^\n]){6,}\2/gi, '$1$2[hidden]$2');

/** Readme and manifest first, then shallow and small files, so the important ones fit. */
const rank = (e: Entry) => (/(^|\/)(readme[^/]*|package\.json|requirements\.txt)$/i.test(e.path) ? 0 : 1);

export async function readProject(entries: Entry[]): Promise<{ text: string; read: number; skipped: number; size: number }> {
  const usable = entries
    .filter((e) => !SKIP_DIR.test(e.path) && !SECRET.test(e.path))
    .sort((a, b) => rank(a) - rank(b) || a.path.split('/').length - b.path.split('/').length || a.size - b.size);
  const names = usable.map((e) => e.path);
  const picked: Entry[] = [];
  let planned = 0;
  for (const e of usable) {
    if (!TEXT.test(e.path) || LOCK.test(e.path) || e.size > PER_FILE || planned + e.size > TOTAL) continue;
    picked.push(e);
    planned += e.size;
  }
  // Loaded together: files from GitHub each take a request.
  const bodies = await Promise.all(picked.map(async (e) => ({ e, body: await e.text() })));
  const readable = bodies.filter((b) => !b.body.includes('\u0000'));
  const parts = readable.map((b) => `=== ${b.e.path} ===\n${redact(b.body)}`);
  const size = readable.reduce((n, b) => n + b.e.size, 0);
  const read = readable.length;
  const tree = names.sort().slice(0, 400).join('\n');
  const text = read ? `Project files (only some may be included below):\n${tree}\n\n${parts.join('\n\n')}` : '';
  return { text, read, skipped: entries.length - read, size };
}

export const fromFolder = (files: File[]): Entry[] =>
  files.map((f) => ({ path: f.webkitRelativePath || f.name, size: f.size, text: () => f.text() }));

export async function fromZip(file: File): Promise<Entry[]> {
  const { unzipSync, strFromU8 } = await import('fflate');
  const all: Entry[] = [];
  const data = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    // Only what can be read is unpacked; the rest is just listed.
    filter: (f) => {
      if (f.name.endsWith('/')) return false;
      const want = !SKIP_DIR.test(f.name) && !SECRET.test(f.name) && TEXT.test(f.name) && f.originalSize <= PER_FILE;
      if (!want) all.push({ path: f.name, size: f.originalSize, text: async () => '\u0000' });
      return want;
    },
  });
  for (const [path, bytes] of Object.entries(data)) all.push({ path, size: bytes.length, text: async () => strFromU8(bytes) });
  return all;
}
