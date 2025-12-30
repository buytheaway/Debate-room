import { createOpenAIClient } from './openai';
import { ProviderClient } from './types';

export interface XAIClientConfig {
  apiKey: string;
}

export function createXAIClient(config: XAIClientConfig): ProviderClient {
  const client = createOpenAIClient({
    apiKey: config.apiKey,
    baseUrl: 'https://api.x.ai/v1'
  });
  return { ...client, id: 'xai' };
}
