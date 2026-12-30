import type { Attachment, CustomTopic, Modifier, ResponseLength, TopicId, Effort } from '../../types';

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  attachments?: Attachment[];
}

export interface GenerateRequest {
  topic: TopicId;
  custom?: CustomTopic;
  temperature: number;
  length: ResponseLength;
  effort?: Effort;
  modifier?: Modifier;
  /** Instructions shared by every chat in the same project. */
  project?: string;
  turns: ChatTurn[];
  signal: AbortSignal;
}

export interface ProviderConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
}

/** Every provider yields raw text deltas. */
export type Provider = (req: GenerateRequest, cfg: ProviderConfig) => AsyncGenerator<string, void, void>;
