/** Keeps the lists in this browser and the copy held with the account the same. */
type Kind = 'chat' | 'project' | 'prompt';
type Item = Record<string, unknown>;
/** For each item: when it last changed, what it looked like, and whether the server still has to hear of it. */
type Note = { at: number; hash: string; dirty?: boolean; gone?: boolean };
type Notes = Record<string, Note>;
type Keys = Record<Kind, string>;

const MAX_ITEM = 5_000_000;
const notesKey = (owner: string) => `askdesk.sync.${owner}`;
const idOf = (kind: Kind, item: Item) => String(kind === 'project' ? item.name : item.id);

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // full or blocked
  }
}

const withoutFiles = (item: Item): Item => (Array.isArray(item.messages) ? {
  ...item,
  messages: (item.messages as Item[]).map((m) => (Array.isArray(m.attachments)
    ? { ...m, attachments: (m.attachments as Item[]).map((a) => ({ ...a, data: '' })) } : m)),
} : item);

/** A phone has little room. When the chats do not fit, they are kept without attached files,
    and if that is still too much the oldest stay on the server only. */
function store(key: string, list: Item[], notes: Notes) {
  if (write(key, list)) return;
  const light = list.map(withoutFiles);
  while (light.length && !write(key, light)) light.pop();
  for (const item of light) {
    const note = notes[`chat:${idOf('chat', item)}`];
    if (note) note.hash = hash(item); // lighter here is not a change to send
  }
}

function hash(item: unknown): string {
  const text = JSON.stringify(item);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}.${h}`;
}

/** An answer still being written is sent once it is finished. */
const unfinished = (item: Item) =>
  Array.isArray(item.messages) && (item.messages as Item[]).some((m) => m.status === 'streaming');

/** Very large attachments stay on the device they came from. */
function slim(item: Item): Item {
  if (JSON.stringify(item).length <= MAX_ITEM || !Array.isArray(item.messages)) return item;
  return withoutFiles(item);
}

let owner = '';
let keys: Keys | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let sending = false;
/** Why the last download failed, so the app can say so instead of just showing fewer chats. */
export let syncProblem = '';

export function track<T>(who: string, kind: Kind, before: T[], after: T[]) {
  if (!who) return;
  const notes = read<Notes>(notesKey(who), {});
  const now = Date.now();
  const present = new Set<string>();
  for (const item of after as Item[]) {
    const id = idOf(kind, item);
    present.add(id);
    if (unfinished(item)) continue;
    const key = `${kind}:${id}`;
    const h = hash(item);
    if (notes[key]?.hash !== h || notes[key]?.gone) notes[key] = { at: now, hash: h, dirty: true };
  }
  for (const item of before as Item[]) {
    const id = idOf(kind, item);
    if (!present.has(id)) notes[`${kind}:${id}`] = { at: now, hash: '', dirty: true, gone: true };
  }
  write(notesKey(who), notes);
  schedule();
}

function schedule(wait = 800) {
  clearTimeout(timer);
  timer = setTimeout(() => void push(), wait);
}

async function push() {
  if (!owner || !keys) return;
  if (sending) return schedule();
  const who = owner;
  const notes = read<Notes>(notesKey(who), {});
  const lists = new Map<Kind, Item[]>();
  const changes: { key: string; kind: Kind; id: string; updated: number; data: Item | null }[] = [];
  let size = 0;
  for (const [key, note] of Object.entries(notes)) {
    if (!note.dirty) continue;
    const kind = key.slice(0, key.indexOf(':')) as Kind;
    const id = key.slice(kind.length + 1);
    if (!lists.has(kind)) lists.set(kind, read<Item[]>(keys[kind], []));
    const item = note.gone ? null : lists.get(kind)!.find((x) => idOf(kind, x) === id);
    if (item === undefined) continue;
    const data = item && slim(item);
    size += data ? JSON.stringify(data).length : 0;
    changes.push({ key, kind, id, updated: note.at, data });
    if (size > MAX_ITEM) break; // the rest goes in the next round
  }
  if (!changes.length) return;
  sending = true;
  let ok = false;
  try {
    const res = await fetch('/api/sync', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ changes: changes.map(({ key: _key, ...c }) => c) }),
    });
    ok = res.ok;
  } catch { /* server away: the changes stay marked and are tried again */ }
  sending = false;
  if (ok) {
    const latest = read<Notes>(notesKey(who), {});
    for (const c of changes) if (latest[c.key]?.at === c.updated) delete latest[c.key].dirty;
    write(notesKey(who), latest);
  }
  if (Object.values(read<Notes>(notesKey(who), {})).some((n) => n.dirty)) schedule(ok ? 100 : 15_000);
}

export async function pull(who: string, where: Keys): Promise<void> {
  owner = who;
  keys = where;
  const notes = read<Notes>(notesKey(who), {});
  // Say what is already here, so only the rest is downloaded.
  const have: Record<string, number> = {};
  for (const kind of ['chat', 'project', 'prompt'] as Kind[]) {
    const here = new Set(read<Item[]>(where[kind], []).map((x) => `${kind}:${idOf(kind, x)}`));
    for (const [key, note] of Object.entries(notes)) if (here.has(key) || (note.gone && key.startsWith(`${kind}:`))) have[key] = note.at;
  }
  let remote: { kind: Kind; id: string; updated: number; data: Item | null }[];
  try {
    const res = await fetch('/api/sync/pull', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ have }), signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`server ${res.status}`);
    remote = (await res.json()).items;
    syncProblem = '';
  } catch (err) {
    syncProblem = err instanceof Error ? err.message : String(err);
    return; // the app opens with what this browser has
  }
  for (const kind of ['chat', 'project', 'prompt'] as Kind[]) {
    const list = read<Item[]>(where[kind], []);
    const local = new Map(list.map((x) => [idOf(kind, x), x]));
    // Items never synced before count with their own date.
    for (const [id, item] of local) {
      notes[`${kind}:${id}`] ??= { at: Number(item.updatedAt) || 0, hash: hash(item), dirty: true };
    }
    for (const row of remote.filter((r) => r.kind === kind)) {
      const key = `${kind}:${row.id}`;
      const note = notes[key];
      if (note && (note.at > row.updated || (note.at === row.updated && !note.dirty))) continue;
      if (row.data) local.set(row.id, row.data);
      else local.delete(row.id);
      notes[key] = { at: row.updated, hash: row.data ? hash(row.data) : '', gone: !row.data };
    }
    const merged = [...local.values()];
    if (kind === 'chat') merged.sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt));
    if (kind === 'chat') store(where[kind], merged, notes);
    else write(where[kind], merged);
  }
  write(notesKey(who), notes);
  schedule(0);
}
