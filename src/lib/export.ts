import { topicName, TOPICS } from '../data/topics';
import type { Chat } from '../types';
import { answerOf } from './utils';

export function toMarkdown(chat: Chat): string {
  const out = [`# ${chat.title}`, `_${topicName(chat.topic, chat.custom)}_`];
  const note = TOPICS[chat.topic].disclaimer;
  if (note) out.push(`> ${note}`);
  for (const m of chat.messages) {
    if (m.role === 'user') {
      out.push('## You', m.content || '(attachment only)');
      if (m.attachments.length) out.push(`Attachments: ${m.attachments.map((a) => a.name).join(', ')}`);
    } else {
      out.push('## Assistant', answerOf(m).content || '(no answer)');
      if (answerOf(m).provider === 'mock') out.push('_Demo mode sample, not a model answer._');
    }
  }
  return out.join('\n\n') + '\n';
}

export const toJSON = (chat: Chat) => JSON.stringify(chat, null, 2);

export function download(filename: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const fileName = (chat: Chat, ext: string) => `${chat.title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 50) || 'chat'}.${ext}`;
