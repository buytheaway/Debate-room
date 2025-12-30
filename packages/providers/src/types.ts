import { ProviderId } from '@debate-room/core';

export interface ProviderGenerateOptions {
  systemPrompt: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  model: string;
  temperature: number;
  maxTokens: number;
  stream?: boolean;
  timeoutMs?: number;
}

export interface ProviderUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  costUsd?: number;
}

export interface ProviderStreamChunk {
  text: string;
}

export type ProviderOutput =
  | { kind: 'final'; text: string; usage?: ProviderUsage; raw?: unknown }
  | { kind: 'stream'; stream: AsyncIterable<ProviderStreamChunk>; usage?: ProviderUsage; raw?: unknown };

export interface ProviderClient {
  id: ProviderId;
  generate(options: ProviderGenerateOptions): Promise<ProviderOutput>;
}
