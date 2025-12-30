import { GoogleGenerativeAI } from '@google/generative-ai';
import { ProviderClient, ProviderGenerateOptions, ProviderOutput } from './types';

export interface GeminiClientConfig {
  apiKey: string;
}

function buildPrompt(options: ProviderGenerateOptions): string {
  const messageLines = options.messages.map((message) => `${message.role}: ${message.content}`);
  return messageLines.join('\n\n');
}

export function createGeminiClient(config: GeminiClientConfig): ProviderClient {
  const genAI = new GoogleGenerativeAI(config.apiKey);

  async function generate(options: ProviderGenerateOptions): Promise<ProviderOutput> {
    const model = genAI.getGenerativeModel({
      model: options.model,
      systemInstruction: options.systemPrompt
    });

    const prompt = buildPrompt(options);

    if (options.stream) {
      const result = await model.generateContentStream({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: options.temperature,
          maxOutputTokens: options.maxTokens
        }
      });

      async function* iterator() {
        for await (const chunk of result.stream) {
          const text = chunk.text();
          if (text) {
            yield { text };
          }
        }
      }

      return { kind: 'stream', stream: iterator(), raw: result };
    }

    const response = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: options.temperature,
        maxOutputTokens: options.maxTokens
      }
    });

    const text = response.response.text();
    return {
      kind: 'final',
      text,
      usage: {
        inputTokens: response.response.usageMetadata?.promptTokenCount,
        outputTokens: response.response.usageMetadata?.candidatesTokenCount,
        totalTokens: response.response.usageMetadata?.totalTokenCount
      },
      raw: response
    };
  }

  return {
    id: 'gemini',
    generate
  };
}
