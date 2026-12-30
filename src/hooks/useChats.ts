import { tab } from '../lib/tab';
import { useCallback, useEffect, useRef, useState } from 'react';
import { streamAnswer } from '../services/ai';
import { parseAnswer } from '../services/ai/parse';
import type { ChatTurn } from '../services/ai/types';
import { loadChats, loadProjects, saveChats } from '../lib/storage';
import { rateLimit } from '../lib/guardrails';
import { answerOf, uid } from '../lib/utils';
import type { AssistantMessage, Attachment, Chat, Message, Modifier, Settings } from '../types';

export function newChat(s: Settings): Chat {
  const now = Date.now();
  return {
    id: uid(), title: 'New chat', topic: s.defaultTopic, custom: s.custom, temperature: 0.5,
    length: 'balanced', pinned: false, folder: '', tags: [], messages: [], createdAt: now, updatedAt: now,
  };
}

const toTurns = (messages: Message[]): ChatTurn[] => {
  const turns: ChatTurn[] = [];
  for (const m of messages) {
    const turn: ChatTurn = m.role === 'user'
      ? { role: 'user', text: m.content, attachments: m.attachments }
      : { role: 'assistant', text: answerOf(m).content };
    if (turn.role === 'assistant' && !turn.text) continue;
    // Providers expect roles to alternate, so merge neighbours left by failed answers.
    const prev = turns[turns.length - 1];
    if (prev?.role === turn.role) {
      prev.text += `\n\n${turn.text}`;
      prev.attachments = [...(prev.attachments ?? []), ...(turn.attachments ?? [])];
    } else turns.push(turn);
  }
  return turns;
};

export function useChats(settings: Settings, notify: (text: string) => void) {
  const [chats, setChats] = useState<Chat[]>(loadChats);
  // A new visit opens on a new chat; a refresh stays on the one that was open.
  const [activeId, setActiveId] = useState(() => tab.get('chat'));
  useEffect(() => tab.set('chat', activeId), [activeId]);
  const [draft, setDraft] = useState<Chat>(() => newChat(settings));
  const controllers = useRef(new Map<string, AbortController>());
  const latest = useRef(chats);
  latest.current = chats;

  // An empty chat lives in `draft` until its first message, so history never fills with blanks.
  const chat = chats.find((c) => c.id === activeId) ?? draft;

  useEffect(() => {
    const t = setTimeout(() => { if (!saveChats(chats)) notify('Browser storage is full or blocked. Export chats you want to keep.'); }, 300);
    return () => clearTimeout(t);
  }, [chats, notify]);

  useEffect(() => {
    const flush = () => saveChats(latest.current);
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  const update = useCallback((id: string, fn: (c: Chat) => Chat) => {
    setChats((list) => list.map((c) => (c.id === id ? fn(c) : c)));
    setDraft((d) => (d.id === id ? fn(d) : d));
  }, []);

  const patchMessage = (chatId: string, msgId: string, fn: (m: AssistantMessage) => AssistantMessage) =>
    setChats((list) => list.map((c) => c.id !== chatId ? c : {
      ...c, messages: c.messages.map((m) => (m.id === msgId && m.role === 'assistant' ? fn(m) : m)),
    }));

  /** Streams into version `index` of an assistant message. */
  async function run(target: Chat, history: Message[], msgId: string, index: number, modifier?: Modifier, previous?: string) {
    const controller = new AbortController();
    controllers.current.set(target.id, controller);
    const turns = toTurns(history);
    if (modifier && previous) turns.push({ role: 'assistant', text: previous }, { role: 'user', text: modifier === 'shorter' ? 'Make that shorter.' : "Explain that like I'm five." });

    let raw = '';
    let frame = 0;
    const paint = () => {
      frame = 0;
      const parsed = parseAnswer(raw);
      patchMessage(target.id, msgId, (m) => ({ ...m, versions: m.versions.map((v, i) => (i === index ? { ...v, ...parsed } : v)) }));
    };
    let status: AssistantMessage['status'] = 'done';
    let error: string | undefined;
    try {
      const { stream } = streamAnswer({
        topic: target.topic, custom: target.custom, temperature: target.temperature,
        length: target.length, effort: target.effort, modifier, turns,
        project: loadProjects().find((p) => p.name === target.folder)?.instructions, signal: controller.signal,
      }, settings);
      for await (const delta of stream) {
        raw += delta;
        if (!frame) frame = requestAnimationFrame(paint);
      }
      if (controller.signal.aborted) status = 'stopped';
      else if (!raw.trim()) { status = 'error'; error = 'The provider sent an empty answer.'; }
    } catch (e) {
      if (controller.signal.aborted) status = 'stopped';
      else {
        status = 'error';
        error = e instanceof TypeError ? 'Network error: the provider could not be reached. Check your connection and base URL.' : (e as Error).message;
      }
    } finally {
      cancelAnimationFrame(frame);
      paint();
      patchMessage(target.id, msgId, (m) => ({ ...m, status, error }));
      const named = parseAnswer(raw).meta?.title;
      // A title the user typed is never replaced.
      if (status === 'done' && named) {
        update(target.id, (c) => (c.autoTitle !== undefined && c.title === c.autoTitle ? { ...c, title: named, autoTitle: undefined } : c));
      }
      if (controllers.current.get(target.id) === controller) controllers.current.delete(target.id);
    }
  }

  const providerNow = () => streamAnswer({ topic: 'study', temperature: 0, length: 'concise', turns: [], signal: new AbortController().signal }, settings).provider;

  function limited(): boolean {
    const wait = rateLimit();
    if (wait) notify(`Slow down a little: you can send again in ${wait}s.`);
    return wait > 0;
  }

  /** Sends a new message, or replaces message `editId` and everything after it. */
  function send(text: string, attachments: Attachment[], editId?: string): boolean {
    if (controllers.current.has(chat.id)) { notify('Wait for the current answer, or press Stop.'); return false; }
    if (limited()) return false;
    const at = editId ? chat.messages.findIndex((m) => m.id === editId) : -1;
    const base = at >= 0 ? chat.messages.slice(0, at) : chat.messages;
    const now = Date.now();
    const user: Message = { id: uid(), role: 'user', content: text, attachments, createdAt: now };
    const reply: AssistantMessage = {
      id: uid(), role: 'assistant', active: 0, status: 'streaming', createdAt: now,
      versions: [{ content: '', label: 'Original', provider: providerNow() }],
    };
    const standIn = (t: string, files: Attachment[]) => (t || files[0]?.name || 'New chat').replace(/\s+/g, ' ').slice(0, 48);
    const first = chat.messages.find((m) => m.role === 'user');
    const title = base.length === 0 ? standIn(text, attachments) : chat.title;
    // Older chats still carrying their first message as a title can be named too.
    const autoTitle = base.length === 0 || (first?.role === 'user' && chat.title === standIn(first.content, first.attachments)) ? title : chat.autoTitle;
    const next: Chat = { ...chat, title, autoTitle, updatedAt: now, messages: [...base, user, reply] };
    setChats((list) => (list.some((c) => c.id === chat.id) ? list.map((c) => (c.id === chat.id ? next : c)) : [next, ...list]));
    setActiveId(chat.id);
    if (chat.id === draft.id) setDraft(newChat(settings));
    void run(next, [...base, user], reply.id, 0);
    return true;
  }

  /** Adds a new version of the last answer; older versions stay browsable. */
  function regenerate(modifier?: Modifier) {
    if (controllers.current.has(chat.id)) return;
    const last = chat.messages[chat.messages.length - 1];
    if (!last || last.role !== 'assistant' || limited()) return;
    const previous = answerOf(last).content;
    const label = modifier === 'shorter' ? 'Shorter' : modifier === 'eli5' ? 'ELI5' : 'Regenerated';
    // Retrying an empty failed answer reuses its slot.
    const index = previous ? last.versions.length : last.active;
    const version = { content: '', label, provider: providerNow() };
    const versions = previous ? [...last.versions, version] : last.versions.map((v, i) => (i === index ? version : v));
    patchMessage(chat.id, last.id, (m) => ({ ...m, versions, active: index, status: 'streaming', error: undefined }));
    update(chat.id, (c) => ({ ...c, updatedAt: Date.now() }));
    void run(chat, chat.messages.slice(0, -1), last.id, index, previous ? modifier : undefined, previous);
  }

  return {
    chats, chat, draft,
    isStreaming: chat.messages.some((m) => m.role === 'assistant' && m.status === 'streaming'),
    send, regenerate, update,
    stop: () => controllers.current.get(chat.id)?.abort(),
    setVersion: (msgId: string, active: number) => patchMessage(chat.id, msgId, (m) => ({ ...m, active })),
    select: setActiveId,
    startNew: (folder = '') => { setDraft({ ...newChat(settings), folder }); setActiveId(''); },
    leaveProject: (name: string) => {
      setChats((list) => list.map((c) => (c.folder === name ? { ...c, folder: '' } : c)));
      setDraft((d) => (d.folder === name ? { ...d, folder: '' } : d));
    },
    remove: (id: string) => {
      controllers.current.get(id)?.abort();
      setChats((list) => list.filter((c) => c.id !== id));
    },
    restore: (c: Chat) => setChats((list) => [c, ...list].sort((a, b) => b.createdAt - a.createdAt)),
  };
}
