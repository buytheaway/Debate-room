import OpenAI from 'openai';
import type { ResponseInput } from 'openai/resources/responses/responses';
import { ProviderClient, ProviderGenerateOptions, ProviderOutput } from './types';

export interface OpenAIClientConfig {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
}

export function createOpenAIClient(config: OpenAIClientConfig): ProviderClient {
  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseUrl,
    timeout: config.timeoutMs ?? 60000
  });

  async function generate(options: ProviderGenerateOptions): Promise<ProviderOutput> {
    const input: ResponseInput = [
      { role: 'system', content: options.systemPrompt, type: 'message' as const },
      ...options.messages.map((message) => ({
        role: message.role,
        content: message.content,
        type: 'message' as const
      }))
    ];

    const controller = options.timeoutMs ? new AbortController() : undefined;
    const timeout = options.timeoutMs
      ? setTimeout(() => controller?.abort(), options.timeoutMs)
      : undefined;

    if (options.stream) {
      const stream = await client.responses.create(
        {
          model: options.model,
          input,
          temperature: options.temperature,
          max_output_tokens: options.maxTokens,
          stream: true
        },
        { signal: controller?.signal }
      );

      async function* iterator() {
        try {
          for await (const event of stream) {
            if (event.type === 'response.output_text.delta') {
              yield { text: event.delta };
            }
          }
        } finally {
          if (timeout) {
            clearTimeout(timeout);
          }
        }
      }

      return { kind: 'stream', stream: iterator() };
    }

    const response = await client.responses.create(
      {
        model: options.model,
        input,
        temperature: options.temperature,
        max_output_tokens: options.maxTokens
      },
      { signal: controller?.signal }
    );
    if (timeout) {
      clearTimeout(timeout);
    }

    return {
      kind: 'final',
      text: response.output_text ?? '',
      usage: {
        inputTokens: response.usage?.input_tokens,
        outputTokens: response.usage?.output_tokens,
        totalTokens: response.usage?.total_tokens
      },
      raw: response
    };
  }

  return {
    id: 'openai',
    generate
  };
}
