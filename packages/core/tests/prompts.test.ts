import { describe, expect, it } from 'vitest';
import { mergeSettings } from '../src/orchestrator';
import { buildPromptForSpeaker } from '../src/prompts';

describe('prompt builder', () => {
  it('injects role and format', () => {
    const settings = mergeSettings({ format: 'oxford' });
    const prompt = buildPromptForSpeaker({
      roomTitle: 'Test Room',
      topic: 'Free will',
      format: 'oxford',
      settings,
      agent: {
        id: 'a1',
        roomId: 'r1',
        name: 'Atheist',
        speaker: 'atheist',
        provider: 'openai',
        model: 'gpt-5',
        rolePrompt: 'Focus on epistemology.',
        speakingOrder: 1
      },
      transcriptSummary: 'Summary here.',
      recentMessages: [],
      turnIndex: 0
    });

    expect(prompt.systemPrompt).toContain('Role: Atheist');
    expect(prompt.systemPrompt).toContain('Format: oxford');
    expect(prompt.messages[0].content).toContain('Summary so far');
  });
});
