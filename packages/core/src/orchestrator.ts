import { DebateFormatId, RoomSettings } from './types';

export const DEFAULT_SETTINGS: RoomSettings = {
  format: 'oxford',
  maxTurns: 12,
  temperature: 0.7,
  maxTokens: 700,
  rollingWindow: 10,
  summary: '',
  summaryEvery: 6,
  enableModeration: true,
  enableLlmModerator: false,
  moderatorModel: 'gpt-4o-mini',
  enableStreaming: true,
  wordLimit: 220
};

export function mergeSettings(input?: Partial<RoomSettings>): RoomSettings {
  return { ...DEFAULT_SETTINGS, ...input };
}

export function coerceFormat(value?: string): DebateFormatId {
  if (value === 'free' || value === 'qa' || value === 'oxford') {
    return value;
  }
  return 'oxford';
}

export function shouldSummarize(turnIndex: number, every: number): boolean {
  if (every <= 0) {
    return false;
  }
  return (turnIndex + 1) % every === 0;
}
