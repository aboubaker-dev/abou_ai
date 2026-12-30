/** Reads public GitHub repositories straight from the browser. No token, so nothing secret is stored. */
import type { Entry } from './folder';

export interface Repo { name: string; full_name: string; description: string | null; language: string | null }

/** Accepts a username, "owner/repo" or a github.com address. */
export function parseInput(value: string): { owner: string; repo?: string } | null {
  const path = value.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/^@/, '').split(/[?#]/)[0];
  const [owner, repo] = path.split('/');
  if (!/^[\w-]{1,39}$/.test(owner ?? '')) return null;
  const name = repo?.replace(/\.git$/, '');
  return name ? (/^[\w.-]+$/.test(name) ? { owner, repo: name } : null) : { owner };
}

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, { headers: { accept: 'application/vnd.github+json' } });
  if (res.status === 404) throw new Error('Not found. Check the name; private repositories cannot be read.');
  if (res.status === 403 || res.status === 429) throw new Error('GitHub limit reached. Try again in an hour.');
  if (res.status === 409) throw new Error('This repository is empty.');
  if (!res.ok) throw new Error(`GitHub error ${res.status}.`);
  return (await res.json()) as T;
}

export const listRepos = (owner: string) => api<Repo[]>(`/users/${owner}/repos?sort=pushed&per_page=30`);

export async function repoEntries(owner: string, repo: string): Promise<Entry[]> {
  const { tree } = await api<{ tree: { path: string; type: string; size?: number }[] }>(`/repos/${owner}/${repo}/git/trees/HEAD?recursive=1`);
  return tree.filter((f) => f.type === 'blob').map((f) => ({
    path: f.path,
    size: f.size ?? 0,
    text: async () => {
      const res = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/HEAD/${f.path.split('/').map(encodeURIComponent).join('/')}`);
      if (!res.ok) throw new Error(`Could not download ${f.path}.`);
      return res.text();
    },
  }));
}
