import type { AssistantMessage, Message } from '../types';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const answerOf = (m: AssistantMessage) => m.versions[m.active];

export const textOf = (m: Message) => (m.role === 'user' ? m.content : answerOf(m).content);

export const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}
