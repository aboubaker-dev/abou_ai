/**
 * Backendless "share" links: the conversation is compressed into the URL fragment.
 * Fragments are not sent to the web server, but anyone holding the link can read the chat.
 * Attachment contents are left out.
 */
import type { Chat } from '../types';
import { answerOf } from './utils';

export interface Snapshot {
  title: string;
  topic: Chat['topic'];
  turns: { role: 'user' | 'assistant'; text: string; demo?: boolean }[];
}

const PREFIX = '#snapshot-';

async function pipe(data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
}

export async function createSnapshotLink(chat: Chat): Promise<string> {
  const snap: Snapshot = {
    title: chat.title,
    topic: chat.topic,
    turns: chat.messages.map((m) =>
      m.role === 'user' ? { role: 'user', text: m.content } : { role: 'assistant', text: answerOf(m).content, demo: answerOf(m).provider === 'mock' }),
  };
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(snap)), new CompressionStream('deflate-raw'));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  const code = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${location.origin}${location.pathname}${PREFIX}${code}`;
}

export const isSnapshotHash = (hash: string) => hash.startsWith(PREFIX);

export async function readSnapshot(hash: string): Promise<Snapshot> {
  const bin = atob(hash.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const snap = JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')))) as Snapshot;
  if (typeof snap.title !== 'string' || !Array.isArray(snap.turns)) throw new Error('bad snapshot');
  return snap;
}
