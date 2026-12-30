import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { ProjectsModal } from './components/ProjectsModal';
import { CommandPalette, type Command } from './components/CommandPalette';
import { DetailsModal, ExportModal } from './components/ChatModals';
import { Composer } from './components/Composer';
import { Icon } from './components/Icon';
import { AssistantItem, UserItem } from './components/MessageItem';
import { CustomTopicDialog } from './components/Onboarding';
import { Logo } from './components/Logo';
import { ModelMenu } from './components/ModelMenu';
import { PromptLibrary } from './components/PromptLibrary';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { SnapshotView } from './components/SnapshotView';
import { Welcome, WelcomeChips } from './components/Welcome';
import { TOPICS } from './data/topics';
import { useChats } from './hooks/useChats';
import { useTheme } from './hooks/useTheme';
import { signOut } from './lib/auth';
import { tab } from './lib/tab';
import { SANDBOX } from './lib/env';
import { isSnapshotHash } from './lib/snapshot';
import { loadProjects, loadPrompts, loadSettings, saveProjects, savePrompts, saveSettings } from './lib/storage';
import { ChatTitle } from './components/ChatTitle';
import { TopMenu } from './components/TopMenu';
import { SidePanel } from './components/SidePanel';
import { syncProblem } from './lib/sync';
import { checkServer, resolveProvider } from './services/ai';
import type { Chat, Project, SavedPrompt, Settings, ThemeMode, TopicId } from './types';

type Dialog =
  | { kind: 'topic' | 'settings' | 'palette' | 'export' | 'projects' }
  | { kind: 'library'; seed: string }
  | { kind: 'details'; chat: Chat }
  | null;

interface Toast { text: string; undo?: () => void; id: number }

export default function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  useEffect(() => { saveSettings(settings); }, [settings]);

  if (isSnapshotHash(hash)) {
    return <SnapshotShell theme={settings.theme} hash={hash} onExit={() => { history.replaceState(null, '', location.pathname); setHash(''); }} />;
  }
  if (SANDBOX) return <Workspace email="" settings={settings} setSettings={setSettings} />;
  return <AuthGate>{(email) => <Workspace key={email} email={email} settings={settings} setSettings={setSettings} />}</AuthGate>;
}

function SnapshotShell({ theme, hash, onExit }: { theme: ThemeMode; hash: string; onExit: () => void }) {
  useTheme(theme, TOPICS.study.accent);
  return <SnapshotView hash={hash} onExit={onExit} />;
}

const narrow = () => window.matchMedia('(max-width: 820px)').matches;

function Workspace({ email, settings, setSettings }: { email: string; settings: Settings; setSettings: (s: Settings) => void }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const notify = useCallback((text: string, undo?: () => void) => setToast({ text, undo, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 7000 : 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const store = useChats(settings, notify);
  const { chat, chats, isStreaming } = store;
  const topic = TOPICS[chat.topic];
  const [, setServerReady] = useState(false);
  useEffect(() => { void checkServer().then(setServerReady); }, []);
  const provider = resolveProvider(settings);
  const connecting = provider.id === 'mock' && settings.provider === 'server' && Boolean(provider.reason);
  // Keep knocking until the server answers, so nobody has to reload the page.
  useEffect(() => {
    if (!connecting) return;
    const t = setInterval(() => void checkServer().then(setServerReady), 3000);
    return () => clearInterval(t);
  }, [connecting]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [drawer, setDrawer] = useState(() => {
    if (narrow()) return false;
    try { return localStorage.getItem('abou.menu') !== 'closed'; } catch { return true; }
  });
  // On a wide screen the menu stays beside the chat; on a phone it covers it, so it closes after use.
  const closeOnPhone = () => { if (narrow()) setDrawer(false); };
  const showMenu = (on: boolean) => {
    setDrawer(on);
    if (!narrow()) try { localStorage.setItem('abou.menu', on ? 'open' : 'closed'); } catch { /* storage blocked */ }
  };
  const [panel, setPanel] = useState(false);
  const [prompts, setPrompts] = useState<SavedPrompt[]>(loadPrompts);
  const [input, setInput] = useState(() => tab.get('input'));
  useEffect(() => tab.set('input', input), [input]);
  const [saved, setSaved] = useState<Project[]>(loadProjects);
  // Chats moved into a project by name count as a project too.
  const projects = [...saved, ...[...new Set(chats.map((c) => c.folder).filter(Boolean))].filter((n) => !saved.some((p) => p.name === n)).map((name) => ({ name, instructions: '' }))];
  const keepProjects = (list: Project[]) => { setSaved(list); if (!saveProjects(list)) notify('Could not save: browser storage is blocked or full.'); };
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const close = () => setDialog(null);

  useEffect(() => { if (syncProblem) notify(`Could not load your chats from the server: ${syncProblem}`); }, [notify]);

  useTheme(settings.theme, topic.accent);

  useEffect(() => { stick.current = true; }, [chat.id, chat.messages.length]);
  useEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = chat.messages.length ? el.scrollHeight : 0;
  }, [chat.id, chat.messages]);

  // The answer keeps growing while it is typed out, after the chat itself stops changing.
  useEffect(() => {
    const el = scroller.current;
    if (!el?.firstElementChild) return;
    const watch = new ResizeObserver(() => { if (stick.current && chat.messages.length) el.scrollTop = el.scrollHeight; });
    watch.observe(el.firstElementChild);
    return () => watch.disconnect();
  }, [chat.id, chat.messages.length]);

  const removeChat = (c: Chat) => { store.remove(c.id); notify(`Deleted “${c.title}”.`, () => { store.restore({ ...c, messages: c.messages.map((m) => (m.role === 'assistant' && m.status === 'streaming' ? { ...m, status: 'stopped' } : m)) }); setToast(null); }); };
  const stop = store.stop;
  const archive = (c: Chat) => {
    const put = (archived: boolean) => store.update(c.id, (x) => ({ ...x, archived, pinned: archived ? false : x.pinned }));
    put(!c.archived);
    if (c.archived) return;
    store.startNew();
    notify(`Archived “${c.title}”.`, () => { put(false); setToast(null); });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setDialog((d) => (d?.kind === 'palette' ? null : d ?? { kind: 'palette' }));
      } else if (e.key === 'Escape' && !dialog && !e.defaultPrevented) {
        if (drawer && narrow()) setDrawer(false); else if (isStreaming) stop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, drawer, isStreaming, stop]);

  const newChat = () => { store.startNew(); setInput(''); closeOnPhone(); };
  const select = (id: string) => { store.select(id); store.update(id, (c) => (c.unread ? { ...c, unread: false } : c)); closeOnPhone(); };
  const open = (d: Dialog) => { closeOnPhone(); setDialog(d); };
  const patch = (v: Partial<Chat>) => store.update(chat.id, (c) => ({ ...c, ...v }));
  const ask = (text: string) => store.send(text, []);
  // A custom topic needs its details first, so only that one opens a window.
  const pickTopic = (id: TopicId) => {
    if (id === 'custom') open({ kind: 'topic' });
    else { patch({ topic: id }); setSettings({ ...settings, defaultTopic: id }); }
  };
  const nextTheme: Record<ThemeMode, ThemeMode> = { system: 'light', light: 'dark', dark: 'system' };
  const cycleTheme = () => setSettings({ ...settings, theme: nextTheme[settings.theme] });

  const commands: Command[] = [
    { id: 'new', label: 'New chat', run: newChat },
    { id: 'library', label: 'Open prompt library', run: () => open({ kind: 'library', seed: '' }) },
    { id: 'settings', label: 'Open settings', run: () => open({ kind: 'settings' }) },
    { id: 'theme', label: 'Change theme', run: cycleTheme },
    ...(chat.messages.length ? [{ id: 'export', label: 'Export or share this chat', run: () => open({ kind: 'export' }) }] : []),
  ];

  return (
    <div className={drawer ? 'app menu-open' : 'app'}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to conversation</a>
      <Sidebar email={email} onSignOut={() => { tab.set('chat', ''); tab.set('input', ''); void signOut(); }} onProjects={() => open({ kind: 'projects' })} chats={chats} activeId={chat.id} open={drawer} onClose={() => showMenu(false)} onSelect={select} onNew={newChat}
        onPin={(id) => store.update(id, (c) => ({ ...c, pinned: !c.pinned }))}
        onDelete={removeChat}
        onDetails={(c) => open({ kind: 'details', chat: c })}
        onSearch={() => open({ kind: 'palette' })}
        onLibrary={() => open({ kind: 'library', seed: '' })}
        onSettings={() => open({ kind: 'settings' })} />

      <main id="main" tabIndex={-1} className={chat.messages.length ? undefined : 'fresh'}>
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => showMenu(true)} aria-label="Open menu" title="Menu"><Icon name="menu" /></button>
          {(!chat.messages.length || provider.id !== 'server') && (
            <button className={connecting ? 'status waiting' : provider.id === 'mock' ? 'status demo' : 'status'} onClick={() => open({ kind: 'settings' })}
              title={connecting ? 'Waiting for the server' : provider.reason ?? provider.cfg.model}>
              <Logo size={34} mood={connecting ? 'waiting' : isStreaming ? 'thinking' : 'idle'} />
              <span className="status-name" key={connecting ? 'wait' : provider.id}>
                {connecting ? 'Connecting' : provider.id === 'mock' ? 'Demo mode' : provider.id === 'server' ? null : provider.cfg.model}
              </span>
              <span className="bars" aria-hidden><i /><i /><i /><i /></span>
            </button>
          )}
          {chat.messages.length > 0 && <>
            <ChatTitle key={chat.id} title={chat.title} onRename={(name) => store.update(chat.id, (c) => ({ ...c, title: name, autoTitle: undefined }))} />
            <TopMenu label="Chat options" icon={<Icon name="more" />}>
              <button data-key="p" onClick={() => store.update(chat.id, (c) => ({ ...c, pinned: !c.pinned }))}><Icon name="pin" />{chat.pinned ? 'Unpin' : 'Pin'}<kbd>P</kbd></button>
              <button data-key="u" onClick={() => { store.update(chat.id, (c) => ({ ...c, unread: true })); notify('Marked as unread.'); }}><Icon name="unread" />Mark as unread<kbd>U</kbd></button>
              <button data-key="r" onClick={() => setTimeout(() => document.querySelector<HTMLButtonElement>('button.chat-title')?.click())}><Icon name="edit" />Rename<kbd>R</kbd></button>
              <hr />
              <details className="move" onClick={(e) => { if (!(e.target as Element).closest('button')) e.stopPropagation(); }}>
                <summary><Icon name="folder" />Move to project<kbd>›</kbd></summary>
                {chat.folder && <button onClick={() => store.update(chat.id, (c) => ({ ...c, folder: '' }))}><span>Remove from project</span></button>}
                {projects.filter((p) => p.name !== chat.folder).map((p) => (
                  <button key={p.name} onClick={() => { store.update(chat.id, (c) => ({ ...c, folder: p.name })); notify(`Moved to “${p.name}”.`); }}><span dir="auto">{p.name}</span></button>
                ))}
                <button onClick={() => open({ kind: 'details', chat })}><span>+ New project…</span></button>
              </details>
              <hr />
              <button onClick={() => open({ kind: 'export' })}><Icon name="share" />Share this chat</button>
              <hr />
              <button data-key="a" onClick={() => archive(chat)}><Icon name="archive" />{chat.archived ? 'Unarchive' : 'Archive'}<kbd>A</kbd></button>
              <button data-key="backspace" className="danger" onClick={() => removeChat(chat)}><Icon name="trash" />Delete<kbd>⌫</kbd></button>
            </TopMenu>
          </>}
          <span className="spacer" />
          <button className="share-btn" disabled={!chat.messages.length} onClick={() => open({ kind: 'export' })} aria-label="Export or share" title="Export or share">
            <Icon name="share" /><span>Share</span>
          </button>
          <button className="icon-btn panel-btn" aria-pressed={panel} onClick={() => setPanel(!panel)} aria-label={panel ? 'Hide this chat\'s panel' : 'Files, pictures and history'} title="Files, pictures and history"><Icon name="panel" /></button>
        </header>

        {topic.disclaimer && <p className="banner" role="note">{topic.disclaimer}</p>}

        <div className="scroll" ref={scroller} onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}>
          <div className="thread">
            {chat.messages.length === 0 ? (
              <>
                {chat.folder && <p className="hint center">Project: <b dir="auto">{chat.folder}</b></p>}
                <Welcome onPick={setInput} />
                {connecting ? <p className="hint center" role="status">Waiting for the elbo server. It connects by itself once the server runs.</p>
                  : provider.id === 'mock' && <p className="hint center">{provider.reason ? `${provider.reason}. ` : ''}Demo mode shows scripted sample answers. <button className="link" onClick={() => open({ kind: 'settings' })}>Settings</button></p>}
                {provider.id === 'artifact' && <p className="hint center">Answers come from Claude and count against your Claude usage.</p>}
              </>
            ) : chat.messages.map((m, i) => m.role === 'user'
              ? <UserItem key={m.id} m={m} busy={isStreaming} onEdit={(t) => store.send(t, m.attachments, m.id)} onSavePrompt={(seed) => open({ kind: 'library', seed })} />
              : <AssistantItem key={m.id} m={m} isLast={i === chat.messages.length - 1} onRegenerate={store.regenerate} onVersion={(v) => store.setVersion(m.id, v)} onFollowup={ask} />)}
          </div>
        </div>

        <p className="sr-only" role="status">{isStreaming ? 'Generating answer' : chat.messages.length ? 'Answer ready' : ''}</p>
        <Composer value={input} setValue={setInput} streaming={isStreaming} focusKey={chat.id} onSend={(t, f) => store.send(t, f)} onStop={stop} notify={notify} allowVideo={provider.id === 'server'}
          options={<ModelMenu value={chat.length} effort={chat.effort ?? (chat.length === 'concise' ? 'low' : 'medium')} onChange={(length, effort) => patch({ length, effort })} />}
          onFiles={() => setPanel(true)} onLook={() => open({ kind: 'settings' })} onSearch={() => open({ kind: 'palette' })} />
        {chat.messages.length === 0 && <WelcomeChips topic={chat.topic} onTopic={pickTopic} onAsk={ask} />}
      </main>
      {panel && <SidePanel chat={chat} onClose={() => setPanel(false)} onJump={(i) => {
        if (narrow()) setPanel(false);
        stick.current = false;
        scroller.current?.querySelectorAll('.msg.user')[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }} />}

      {dialog?.kind === 'topic' && (
        <CustomTopicDialog custom={chat.custom ?? settings.custom} onClose={close}
          onSave={(custom) => {
            patch({ topic: 'custom', custom });
            setSettings({ ...settings, defaultTopic: 'custom', custom });
            close();
          }} />
      )}
      {dialog?.kind === 'settings' && <SettingsModal settings={settings} onSave={setSettings} onClose={close} />}
      {dialog?.kind === 'palette' && <CommandPalette chats={chats} commands={commands} onSelect={select} onClose={close} />}
      {dialog?.kind === 'export' && <ExportModal chat={chat} onClose={close} notify={notify} />}
      {dialog?.kind === 'details' && <DetailsModal chat={dialog.chat} folders={projects.map((p) => p.name)} onClose={close}
        onSave={(v) => store.update(dialog.chat.id, (c) => ({ ...c, ...v }))} />}
      {dialog?.kind === 'projects' && <ProjectsModal projects={projects} chats={chats} onClose={close} onOpenChat={select}
        onNewChat={(name) => { store.startNew(name); setInput(''); }}
        onSave={(p) => keepProjects([...saved.filter((x) => x.name !== p.name), p])}
        onDelete={(name) => { keepProjects(saved.filter((x) => x.name !== name)); store.leaveProject(name); }} />}
      {dialog?.kind === 'library' && <PromptLibrary topic={chat.topic} saved={prompts} seed={dialog.seed} onClose={close}
        onSaved={(p) => { setPrompts(p); if (!savePrompts(p)) notify('Could not save: browser storage is blocked or full.'); }}
        onUse={(body) => { setInput(body); close(); setTimeout(() => document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus(), 50); }} />}

      {toast && (
        <div className="toast" role="status" key={toast.id} popover="manual" ref={(el) => { if (el && !el.matches(':popover-open')) el.showPopover(); }}>
          {toast.text}{toast.undo && <button onClick={toast.undo}>Undo</button>}
        </div>
      )}
    </div>
  );
}
