export type TopicId = 'study' | 'travel' | 'career' | 'finance' | 'custom';
export type ResponseLength = 'concise' | 'balanced' | 'deep' | 'fable' | 'turbo';
export type Effort = 'low' | 'medium' | 'high';
export type ThemeMode = 'light' | 'dark' | 'system';
export type ProviderId = 'mock' | 'anthropic' | 'openai' | 'artifact' | 'server';
export type Confidence = 'high' | 'medium' | 'low';
export type Modifier = 'shorter' | 'eli5';

export interface CustomTopic {
  role: string;
  tone: string;
  audience: string;
  constraints: string;
}

export interface Topic {
  id: TopicId;
  name: string;
  tagline: string;
  icon: string;
  accent: string;
  system: string;
  starters: string[];
  disclaimer?: string;
  templates: { title: string; body: string }[];
}

export interface Attachment {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: 'image' | 'text' | 'video';
  /** data: URL for images and videos, raw text for text files. Empty if dropped to save space. */
  data: string;
}

export interface AnswerMeta {
  sources: string[];
  assumptions: string[];
  confidence?: Confidence;
  confidenceNote?: string;
  followups: string[];
  title?: string;
}

export interface AnswerVersion {
  content: string;
  meta?: AnswerMeta;
  label: string;
  provider: ProviderId;
}

export interface UserMessage {
  id: string;
  role: 'user';
  content: string;
  attachments: Attachment[];
  createdAt: number;
}

export interface AssistantMessage {
  id: string;
  role: 'assistant';
  versions: AnswerVersion[];
  active: number;
  status: 'streaming' | 'done' | 'stopped' | 'error';
  error?: string;
  createdAt: number;
}

export type Message = UserMessage | AssistantMessage;

export interface Chat {
  id: string;
  title: string;
  /** The stand-in title taken from the first message, kept until the AI names the chat. */
  autoTitle?: string;
  topic: TopicId;
  custom?: CustomTopic;
  temperature: number;
  length: ResponseLength;
  effort?: Effort;
  pinned: boolean;
  unread?: boolean;
  archived?: boolean;
  folder: string;
  tags: string[];
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

export interface Project {
  name: string;
  instructions: string;
}

export interface SavedPrompt {
  id: string;
  title: string;
  body: string;
  topic: TopicId;
}

export interface Settings {
  provider: ProviderId;
  anthropicModel: string;
  openaiModel: string;
  openaiBaseUrl: string;
  rememberKeys: boolean;
  theme: ThemeMode;
  defaultTopic: TopicId;
  custom: CustomTopic;
  onboarded: boolean;
  /** Hosted preview only: show scripted answers instead of asking Claude. */
  previewDemo: boolean;
  design: number;
}
