import { DEFAULT_CUSTOM } from '../data/topics';
import { pull, track } from './sync';
import type { Chat, Project, ProviderId, SavedPrompt, Settings } from '../types';

const K = { chats: 'askdesk.chats', projects: 'askdesk.projects', prompts: 'askdesk.prompts', settings: 'askdesk.settings', key: 'askdesk.key.' };

export const DEFAULT_SETTINGS: Settings = {
  provider: 'server',
  anthropicModel: 'claude-sonnet-5-6',
  openaiModel: '',
  openaiBaseUrl: 'https://api.openai.com/v1',
  rememberKeys: false,
  theme: 'light',
  defaultTopic: 'study',
  custom: DEFAULT_CUSTOM,
  onboarded: false,
  previewDemo: false,
  design: 4,
};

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
    return false;
  }
}

let owner = '';
const own = (key: string) => (owner ? `${key}.${owner}` : key);

/** Each account on this browser keeps its own chats. The first one takes over those made before sign-in existed. */
export function setOwner(email: string) {
  owner = email;
  try {
    for (const key of [K.chats, K.prompts]) {
      const old = localStorage.getItem(key);
      if (old && !localStorage.getItem(own(key))) {
        localStorage.setItem(own(key), old);
        localStorage.removeItem(key);
      }
    }
  } catch { /* storage blocked */ }
}

/** Brings this browser up to date with what the account holds, and sends up what only exists here. */
export const syncNow = () => pull(owner, { chat: own(K.chats), project: own(K.projects), prompt: own(K.prompts) });

/** Saves a list in the browser, then records what changed so it reaches the account. */
function keep<T>(kind: 'chat' | 'project' | 'prompt', key: string, list: T[], stored: T[] = list): boolean {
  const before = read<T[]>(key, []);
  if (!write(key, stored)) return false;
  track(owner, kind, before, list);
  return true;
}

export const loadProjects = () => read<Project[]>(own(K.projects), []);
export const saveProjects = (p: Project[]) => keep('project', own(K.projects), p);

export const loadChats = (): Chat[] => {
  const chats = read<Chat[]>(own(K.chats), []);
  if (!Array.isArray(chats)) return [];
  // A reload during streaming leaves a message unfinished.
  return chats.map((c) => ({
    ...c,
    messages: c.messages.map((m) => (m.role === 'assistant' && m.status === 'streaming' ? { ...m, status: 'stopped' as const } : m)),
  }));
};

/** Returns false when nothing could be saved. Drops attachment data if space runs out. */
export function saveChats(chats: Chat[]): boolean {
  if (keep('chat', own(K.chats), chats)) return true;
  const slim = chats.map((c) => ({
    ...c,
    messages: c.messages.map((m) => (m.role === 'user' ? { ...m, attachments: m.attachments.map((a) => ({ ...a, data: '' })) } : m)),
  }));
  return keep('chat', own(K.chats), chats, slim);
}

export const loadPrompts = () => read<SavedPrompt[]>(own(K.prompts), []);
export const savePrompts = (p: SavedPrompt[]) => keep('prompt', own(K.prompts), p);
export const loadSettings = (): Settings => {
  const saved = read<Partial<Settings>>(K.settings, {});
  // Design 4 is light first; older saves move over once. The theme button still switches.
  const theme = saved.design === 4 ? saved.theme ?? 'light' : 'light';
  // Demo used to be the default; the site's own server is now.
  const provider = (saved.design ?? 0) >= 3 ? saved.provider ?? 'server' : saved.provider && saved.provider !== 'mock' ? saved.provider : 'server';
  return { ...DEFAULT_SETTINGS, ...saved, theme, provider, design: 4 };
};
export const saveSettings = (s: Settings) => write(K.settings, s);

export function loadKey(p: ProviderId): string {
  try {
    return sessionStorage.getItem(K.key + p) ?? localStorage.getItem(K.key + p) ?? '';
  } catch {
    return '';
  }
}

export function saveKey(p: ProviderId, value: string, remember: boolean) {
  try {
    sessionStorage.removeItem(K.key + p);
    localStorage.removeItem(K.key + p);
    if (value) (remember ? localStorage : sessionStorage).setItem(K.key + p, value);
  } catch { /* storage unavailable: key is not kept */ }
}
