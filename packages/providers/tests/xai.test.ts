import { describe, expect, it, vi } from 'vitest';
import { createXAIClient } from '../src/xai';

vi.mock('openai', () => {
  return {
    default: class {
      responses = {
        create: vi.fn(async () => ({ output_text: 'ok', usage: {} }))
      };
      constructor() {}
    }
  };
});

describe('xai provider', () => {
  it('exposes xai id', async () => {
    const client = createXAIClient({ apiKey: 'test' });
    expect(client.id).toBe('xai');
  });
});
