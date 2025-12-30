import { describe, expect, it, vi } from 'vitest';
import { createGeminiClient } from '../src/gemini';

const generateContent = vi.fn(async () => ({
  response: {
    text: () => 'Gemini answer',
    usageMetadata: {
      promptTokenCount: 10,
      candidatesTokenCount: 20,
      totalTokenCount: 30
    }
  }
}));

const generateContentStream = vi.fn(async () => ({
  stream: (async function* () {
    yield { text: () => 'Gemini ' };
    yield { text: () => 'stream' };
  })()
}));

vi.mock('@google/generative-ai', () => {
  return {
    GoogleGenerativeAI: class {
      constructor() {}
      getGenerativeModel() {
        return {
          generateContent,
          generateContentStream
        };
      }
    }
  };
});

describe('gemini provider', () => {
  it('returns final output', async () => {
    const client = createGeminiClient({ apiKey: 'test' });
    const result = await client.generate({
      systemPrompt: 'System',
      messages: [],
      model: 'gemini-2.5-pro',
      temperature: 0.4,
      maxTokens: 100
    });

    expect(result.kind).toBe('final');
    if (result.kind === 'final') {
      expect(result.text).toBe('Gemini answer');
      expect(result.usage?.totalTokens).toBe(30);
    }
  });

  it('streams output', async () => {
    const client = createGeminiClient({ apiKey: 'test' });
    const result = await client.generate({
      systemPrompt: 'System',
      messages: [],
      model: 'gemini-2.5-pro',
      temperature: 0.4,
      maxTokens: 100,
      stream: true
    });

    expect(result.kind).toBe('stream');
    if (result.kind === 'stream') {
      let text = '';
      for await (const chunk of result.stream) {
        text += chunk.text;
      }
      expect(text).toBe('Gemini stream');
    }
  });
});
