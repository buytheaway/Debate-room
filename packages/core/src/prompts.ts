import { getPhaseForTurn } from './formats';
import { PromptContext, PromptPackage } from './types';

const GLOBAL_RULES = [
  'You are in a respectful interfaith debate room.',
  'Steelman opponents before critiquing them.',
  'Separate fact, interpretation, and opinion explicitly.',
  'If you cite a source, give a precise reference or state uncertainty.',
  'No insults, no hate speech, no incitement to violence.'
].join('\n');

const SPEAKER_LABELS: Record<string, string> = {
  user: 'User',
  moderator: 'Moderator',
  atheist: 'Atheist',
  muslim: 'Muslim',
  christian: 'Christian'
};

function formatTranscriptLine(speaker: string, content: string): string {
  const label = SPEAKER_LABELS[speaker] ?? speaker;
  return `[${label}] ${content}`;
}

export function buildPromptForSpeaker(context: PromptContext): PromptPackage {
  const phase = getPhaseForTurn(context.format, context.turnIndex);
  const wordLimitLine = `Stay under ${context.settings.wordLimit} words.`;
  const systemPrompt = [
    `Room: ${context.roomTitle}`,
    `Topic: ${context.topic}`,
    `Format: ${context.format}`,
    `Phase: ${phase.title}`,
    GLOBAL_RULES,
    `Role: ${context.agent.name}`,
    `Role guidance: ${context.agent.rolePrompt}`,
    phase.instruction,
    wordLimitLine
  ].join('\n\n');

  const messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> = [];

  if (context.transcriptSummary) {
    messages.push({
      role: 'user',
      content: `Summary so far:\n${context.transcriptSummary}`
    });
  }

  for (const msg of context.recentMessages) {
    messages.push({
      role: 'user',
      content: formatTranscriptLine(msg.speaker, msg.content)
    });
  }

  messages.push({
    role: 'user',
    content:
      'Respond now, following the format instructions. End with a single question if required.'
  });

  return {
    systemPrompt,
    messages,
    phase: {
      id: phase.id,
      title: phase.title,
      instruction: phase.instruction
    }
  };
}
