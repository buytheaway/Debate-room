import { describe, expect, it, vi } from 'vitest';
import { createOpenAIClient } from '../src/openai';

async function* fakeStream() {
  yield { type: 'response.output_text.delta', delta: 'Hello' };
  yield { type: 'response.output_text.delta', delta: ' world' };
}

vi.mock('openai', () => {
  return {
    default: class {
      responses = {
        create: vi.fn(async (input) => {
          if (input.stream) {
            return fakeStream();
          }
          return {
            output_text: 'Hello world',
            usage: { input_tokens: 3, output_tokens: 4, total_tokens: 7 }
          };
        })
      };
      constructor() {}
    }
  };
});

describe('openai provider', () => {
  it('returns final output', async () => {
    const client = createOpenAIClient({ apiKey: 'test' });
    const result = await client.generate({
      systemPrompt: 'System',
      messages: [],
      model: 'gpt-5',
      temperature: 0.2,
      maxTokens: 100
    });

    expect(result.kind).toBe('final');
    if (result.kind === 'final') {
      expect(result.text).toBe('Hello world');
      expect(result.usage?.totalTokens).toBe(7);
    }
  });

  it('streams output', async () => {
    const client = createOpenAIClient({ apiKey: 'test' });
    const result = await client.generate({
      systemPrompt: 'System',
      messages: [],
      model: 'gpt-5',
      temperature: 0.2,
      maxTokens: 100,
      stream: true
    });

    expect(result.kind).toBe('stream');
    if (result.kind === 'stream') {
      let text = '';
      for await (const chunk of result.stream) {
        text += chunk.text;
      }
      expect(text).toBe('Hello world');
    }
  });
});
