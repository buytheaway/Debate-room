import { createGeminiClient, createOpenAIClient, createXAIClient, ProviderClient } from '@debate-room/providers';
import { env } from './env';

interface ProviderRegistry {
  openai?: ProviderClient;
  gemini?: ProviderClient;
  xai?: ProviderClient;
}

const registry: ProviderRegistry = {};

function buildRegistry(): ProviderRegistry {
  if (env.MOCK_PROVIDERS) {
    const mockClient = (id: 'openai' | 'gemini' | 'xai'): ProviderClient => ({
      id,
      generate: async () => ({
        kind: 'final',
        text: `[mock-${id}] This is a simulated response for testing.`,
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }
      })
    });
    return {
      openai: mockClient('openai'),
      gemini: mockClient('gemini'),
      xai: mockClient('xai')
    };
  }

  return {
    openai: env.OPENAI_API_KEY
      ? createOpenAIClient({ apiKey: env.OPENAI_API_KEY })
      : undefined,
    gemini: env.GEMINI_API_KEY || env.GOOGLE_API_KEY
      ? createGeminiClient({ apiKey: env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY ?? '' })
      : undefined,
    xai: env.XAI_API_KEY ? createXAIClient({ apiKey: env.XAI_API_KEY }) : undefined
  };
}

export function getProviderRegistry(): ProviderRegistry {
  if (!registry.openai && !registry.gemini && !registry.xai) {
    const built = buildRegistry();
    registry.openai = built.openai;
    registry.gemini = built.gemini;
    registry.xai = built.xai;
  }
  return registry;
}

export function getProviderClient(providerId: 'openai' | 'gemini' | 'xai'): ProviderClient {
  const providers = getProviderRegistry();
  const client = providers[providerId];
  if (!client) {
    throw new Error(`Provider ${providerId} is not configured.`);
  }
  return client;
}
