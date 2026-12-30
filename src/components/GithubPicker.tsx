import { useState, type FormEvent } from 'react';
import { listRepos, parseInput, type Repo } from '../lib/github';

const KEY = 'abou.github';
const saved = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };

export function GithubPicker({ onPick, onClose }: { onPick: (owner: string, repo: string) => Promise<void>; onClose: () => void }) {
  const [value, setValue] = useState(saved);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [working, setWorking] = useState('');
  const [error, setError] = useState('');

  async function run(label: string, job: () => Promise<void>) {
    setWorking(label); setError('');
    try { await job(); } catch (e) { setError(e instanceof Error ? e.message : 'GitHub could not be reached.'); }
    setWorking('');
  }
  const pick = (owner: string, repo: string) => run(`Reading ${repo}…`, () => onPick(owner, repo));
  function submit(e: FormEvent) {
    e.preventDefault();
    const found = parseInput(value);
    if (!found) { setError('Write a GitHub username or a repository link.'); return; }
    if (found.repo) { void pick(found.owner, found.repo); return; }
    void run('Looking for projects…', async () => {
      const list = await listRepos(found.owner);
      setRepos(list);
      if (!list.length) setError('No public projects for this user.');
      try { localStorage.setItem(KEY, found.owner); } catch { /* private mode: just not remembered */ }
    });
  }

  return (
    <div className="github" role="group" aria-label="Read from GitHub">
      <form onSubmit={submit}>
        <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="GitHub username or repo link"
          aria-label="GitHub username or repository link" autoCapitalize="off" autoCorrect="off" spellCheck={false}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }} />
        <button className="btn" disabled={!value.trim() || !!working}>Show</button>
        <button type="button" className="btn" onClick={onClose} aria-label="Close GitHub">✕</button>
      </form>
      {working && <p className="hint" role="status">{working}</p>}
      {error && <p className="hint" role="alert">{error}</p>}
      {repos.length > 0 && (
        <div className="chips">
          {repos.map((r) => (
            <button key={r.full_name} type="button" disabled={!!working} title={r.description ?? r.full_name}
              onClick={() => void pick(r.full_name.split('/')[0], r.name)}>{r.name}{r.language ? ` · ${r.language}` : ''}</button>
          ))}
        </div>
      )}
    </div>
  );
}
