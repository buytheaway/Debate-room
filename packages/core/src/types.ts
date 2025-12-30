export type ProviderId = 'openai' | 'gemini' | 'xai';
export type RoomStatus = 'idle' | 'running' | 'paused' | 'stopped';
export type DebateFormatId = 'oxford' | 'free' | 'qa';
export type Speaker = 'user' | 'moderator' | 'atheist' | 'muslim' | 'christian';

export interface RoomSettings {
  format: DebateFormatId;
  maxTurns: number;
  temperature: number;
  maxTokens: number;
  rollingWindow: number;
  summary: string;
  summaryEvery: number;
  enableModeration: boolean;
  enableLlmModerator: boolean;
  moderatorModel: string;
  enableStreaming: boolean;
  wordLimit: number;
}

export interface AgentConfig {
  id: string;
  roomId: string;
  name: string;
  speaker: Speaker;
  provider: ProviderId;
  model: string;
  rolePrompt: string;
  speakingOrder: number;
}

export interface MessageMeta {
  tokensInput?: number;
  tokensOutput?: number;
  costUsd?: number;
  latencyMs?: number;
  provider?: ProviderId;
  model?: string;
  round?: number;
  turnIndex?: number;
}

export interface MessageRecord {
  id: string;
  roomId: string;
  speaker: Speaker;
  content: string;
  createdAt: Date;
  meta?: MessageMeta | null;
}

export interface DebateState {
  roomId: string;
  format: DebateFormatId;
  turnIndex: number;
  maxTurns: number;
  speakers: Speaker[];
  status: RoomStatus;
}

export interface PromptContext {
  roomTitle: string;
  topic: string;
  format: DebateFormatId;
  settings: RoomSettings;
  agent: AgentConfig;
  transcriptSummary: string;
  recentMessages: MessageRecord[];
  turnIndex: number;
}

export interface PromptPackage {
  systemPrompt: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  phase: {
    id: string;
    title: string;
    instruction: string;
  };
}
