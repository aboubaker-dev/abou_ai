import { useEffect, useState } from 'react';
import { checkServer, envKey } from '../services/ai';
import { loadKey, saveKey } from '../lib/storage';
import { SANDBOX } from '../lib/env';
import type { ProviderId, Settings, ThemeMode } from '../types';
import { Modal } from './Modal';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { ColorPicker } from './ColorPicker';

const THEMES: { id: ThemeMode; label: string; icon: 'sun' | 'moon' | 'auto' }[] = [
  { id: 'light', label: 'Light', icon: 'sun' }, { id: 'dark', label: 'Dark', icon: 'moon' }, { id: 'system', label: 'Auto', icon: 'auto' },
];

export function SettingsModal({ settings, onSave, onClose }: { settings: Settings; onSave: (s: Settings) => void; onClose: () => void }) {
  const [s, setS] = useState(settings);
  const [keys, setKeys] = useState({ anthropic: loadKey('anthropic'), openai: loadKey('openai') });
  const [show, setShow] = useState(false);
  const p = s.provider;
  const real = p === 'anthropic' || p === 'openai';
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => { void checkServer().then(setOnline); }, []);

  function save() {
    saveKey('anthropic', keys.anthropic.trim(), s.rememberKeys);
    saveKey('openai', keys.openai.trim(), s.rememberKeys);
    onSave(s);
    onClose();
  }

  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="fields">
        <div className="themes" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button key={t.id} role="radio" aria-checked={s.theme === t.id} onClick={() => setS({ ...s, theme: t.id })}>
              <span className={`preview ${t.id}`} aria-hidden><i /><i /><i /></span>
              <span><Icon name={t.icon} />{t.label}</span>
            </button>
          ))}
        </div>
        <ColorPicker />
        {SANDBOX ? (
          <>
            <label className="check"><input type="checkbox" checked={s.previewDemo} onChange={(e) => setS({ ...s, previewDemo: e.target.checked })} /> Demo mode (scripted answers, no usage)</label>
            <p className="hint">Otherwise answers come from Claude and count against your Claude usage. No API key is needed here.</p>
          </>
        ) : (
          <>
            <div className={p !== 'server' || online === false ? 'ai-card off' : 'ai-card'} role="status">
              <Logo size={40} mood={p !== 'server' || online === false ? 'waiting' : 'idle'} />
              <span><b>{p === 'server' ? 'elbo' : p === 'mock' ? 'Demo mode' : 'Another provider'}</b>
                <small>{p !== 'server' ? 'elbo is switched off' : online === null ? 'Checking…' : online ? 'Connected and ready' : 'Server is not running'}</small></span>
              {p === 'server' ? <span className="dot" aria-hidden /> : <button className="btn primary" onClick={() => setS({ ...s, provider: 'server' })}>Use elbo</button>}
            </div>
            <details className="advanced">
              <summary>Advanced: use another AI</summary>
              <div className="fields">
            <label>AI provider
              <select value={p} onChange={(e) => setS({ ...s, provider: e.target.value as ProviderId })}>
                <option value="server">elbo server (no key needed)</option>
                <option value="mock">Demo (scripted, no key)</option>
                <option value="anthropic">Anthropic (Claude)</option>
                <option value="openai">OpenAI-compatible (incl. Ollama)</option>
              </select>
            </label>
            {p === 'anthropic' && <label>Model<input value={s.anthropicModel} onChange={(e) => setS({ ...s, anthropicModel: e.target.value.trim() })} /></label>}
            {p === 'openai' && (
              <>
                <label>Base URL<input value={s.openaiBaseUrl} onChange={(e) => setS({ ...s, openaiBaseUrl: e.target.value.trim() })} /></label>
                <label>Model<input value={s.openaiModel} placeholder="Model name from your provider" onChange={(e) => setS({ ...s, openaiModel: e.target.value.trim() })} /></label>
                <button className="btn" onClick={() => setS({ ...s, openaiBaseUrl: 'http://localhost:11434/v1' })}>Use local Ollama address</button>
              </>
            )}
            {real && (
              <>
                <label>API key
                  <span className="row">
                    <input type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={keys[p]}
                      placeholder={envKey(p) ? 'Using key from .env' : 'Paste your key'} onChange={(e) => setKeys({ ...keys, [p]: e.target.value })} />
                    <button className="btn" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
                  </span>
                </label>
                <label className="check"><input type="checkbox" checked={s.rememberKeys} onChange={(e) => setS({ ...s, rememberKeys: e.target.checked })} /> Remember key on this device (otherwise it is forgotten when the tab closes)</label>
                <p className="hint">The key is stored in this browser and sent only to the provider above. Any script on this page could read it, so use a key with a spending limit. For a public site, keep the key on a server instead.</p>
              </>
            )}
              </div>
            </details>
          </>
        )}
        <div className="row end"><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save</button></div>
      </div>
    </Modal>
  );
}
