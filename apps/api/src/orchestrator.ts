import pRetry from 'p-retry';
import {
  buildPromptForSpeaker,
  coerceFormat,
  determineNextSpeaker,
  mergeSettings,
  moderateContent,
  shouldSummarize,
  Speaker
} from '@debate-room/core';
import { env } from './env';
import { emitRoomEvent } from './eventBus';
import { deserializeJson, serializeJson } from './json';
import { prisma } from './prisma';
import { getProviderClient, getProviderRegistry } from './providers';

const AI_SPEAKERS: Speaker[] = ['atheist', 'muslim', 'christian'];

export interface RunTurnResult {
  messageId?: string;
  content?: string;
  turnIndex: number;
  shouldContinue: boolean;
  skipped?: boolean;
}

export interface RunTurnOptions {
  allowWhenPaused?: boolean;
  allowWhenIdle?: boolean;
}

function normalizeSpeaker(value: string): Speaker {
  if (value === 'atheist' || value === 'muslim' || value === 'christian') {
    return value;
  }
  return 'moderator';
}

async function getTurnIndex(roomId: string): Promise<number> {
  return prisma.message.count({
    where: {
      roomId,
      speaker: { in: AI_SPEAKERS }
    }
  });
}

async function getRecentMessages(roomId: string, limit: number) {
  const recent = await prisma.message.findMany({
    where: { roomId },
    orderBy: { createdAt: 'desc' },
    take: limit
  });
  return recent.reverse();
}

function enforceWordLimit(text: string, limit: number): string {
  if (!limit) {
    return text;
  }
  const words = text.trim().split(/\s+/);
  if (words.length <= limit) {
    return text;
  }
  return `${words.slice(0, limit).join(' ')}...`;
}

async function summarizeTranscript(roomId: string, recentMessages: string[]): Promise<string> {
  const providers = getProviderRegistry();
  const summarizer = providers.openai ?? providers.gemini ?? providers.xai;
  if (!summarizer) {
    return recentMessages.slice(-6).join('\n');
  }

  const result = await summarizer.generate({
    systemPrompt:
      'Summarize the debate so far in 4-6 bullet points. Focus on key claims and disagreements. Avoid opinions.',
    messages: [
      {
        role: 'user',
        content: recentMessages.join('\n\n')
      }
    ],
    model:
      summarizer.id === 'openai'
        ? env.OPENAI_MODEL
        : summarizer.id === 'gemini'
          ? env.GEMINI_MODEL
          : env.XAI_MODEL,
    temperature: 0.3,
    maxTokens: 300
  });

  if (result.kind === 'final') {
    return result.text;
  }

  let summary = '';
  for await (const chunk of result.stream) {
    summary += chunk.text;
  }
  return summary;
}

async function runLlmModerator(input: {
  roomId: string;
  roomTitle: string;
  topic: string;
  format: string;
  phaseTitle: string;
  speaker: Speaker;
  content: string;
  turnIndex: number;
  moderatorModel: string;
}): Promise<void> {
  let client;
  try {
    client = getProviderClient('openai');
  } catch (error) {
    emitRoomEvent(input.roomId, {
      type: 'error',
      data: { message: 'LLM moderator unavailable', provider: 'openai' }
    });
    return;
  }

  const systemPrompt = [
    'You are a neutral debate moderator.',
    'Check if the response follows the format, is respectful, and steelmans opponents.',
    'Return two lines:',
    'Compliance: <ok or brief issues>',
    'Follow-up: <one short question for the speaker>'
  ].join('\n');

  const userPrompt = [
    `Room: ${input.roomTitle}`,
    `Topic: ${input.topic}`,
    `Format: ${input.format}`,
    `Phase: ${input.phaseTitle}`,
    `Speaker: ${input.speaker}`,
    'Response:',
    input.content
  ].join('\n');

  const result = await client.generate({
    systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
    model: input.moderatorModel || env.MODERATOR_MODEL,
    temperature: 0.2,
    maxTokens: 200,
    stream: false,
    timeoutMs: 30000
  });

  let text = '';
  if (result.kind === 'final') {
    text = result.text;
  } else {
    for await (const chunk of result.stream) {
      text += chunk.text;
    }
  }

  const moderatorMessage = await prisma.message.create({
    data: {
      roomId: input.roomId,
      speaker: 'moderator',
      content: `Moderator check:\n${text}`,
      meta: serializeJson({
        provider: 'openai',
        model: input.moderatorModel || env.MODERATOR_MODEL,
        turnIndex: input.turnIndex
      })
    }
  });

  emitRoomEvent(input.roomId, {
    type: 'message_final',
    data: {
      message: {
        ...moderatorMessage,
        meta: deserializeJson(
          moderatorMessage.meta,
          moderatorMessage.meta as Record<string, unknown> | null
        )
      }
    }
  });
}

export async function runTurn(roomId: string, options: RunTurnOptions = {}): Promise<RunTurnResult> {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { agents: true }
  });

  if (!room) {
    throw new Error('Room not found');
  }

  if (room.status === 'paused' && !options.allowWhenPaused) {
    return { turnIndex: 0, shouldContinue: false, skipped: true };
  }

  if (room.status === 'idle' && !options.allowWhenIdle) {
    return { turnIndex: 0, shouldContinue: false, skipped: true };
  }

  if (room.status === 'stopped') {
    return { turnIndex: 0, shouldContinue: false, skipped: true };
  }

  const settings = mergeSettings({
    ...(deserializeJson(room.settings, room.settings as Record<string, unknown>)),
    format: coerceFormat(room.format)
  });

  const turnIndex = await getTurnIndex(roomId);

  if (turnIndex >= settings.maxTurns) {
    await prisma.room.update({
      where: { id: roomId },
      data: { status: 'stopped' }
    });
    emitRoomEvent(roomId, { type: 'status', data: { roomStatus: 'stopped' } });
    return { turnIndex, shouldContinue: false, skipped: true };
  }

  const orderedAgents = [...room.agents].sort((a, b) => a.speakingOrder - b.speakingOrder);
  const speakers = orderedAgents.map((agent) => normalizeSpeaker(agent.speaker));
  const speaker = determineNextSpeaker(speakers, turnIndex);
  const agent = orderedAgents.find((candidate) => normalizeSpeaker(candidate.speaker) === speaker);

  if (!agent) {
    throw new Error('No agent configured for next speaker.');
  }

  const recentMessages = await getRecentMessages(roomId, settings.rollingWindow);
  const transcriptLines = recentMessages.map(
    (message) => `[${message.speaker}] ${message.content}`
  );

  const prompt = buildPromptForSpeaker({
    roomTitle: room.title,
    topic: room.topic,
    format: settings.format,
    settings,
    agent: {
      id: agent.id,
      roomId: agent.roomId,
      name: agent.name,
      speaker: speaker,
      provider: agent.provider as 'openai' | 'gemini' | 'xai',
      model: agent.model,
      rolePrompt: agent.rolePrompt,
      speakingOrder: agent.speakingOrder
    },
    transcriptSummary: settings.summary,
    recentMessages: recentMessages.map((message) => ({
      id: message.id,
      roomId: message.roomId,
      speaker: message.speaker as Speaker,
      content: message.content,
      createdAt: message.createdAt,
      meta: deserializeJson(message.meta, message.meta as Record<string, unknown> | null)
    })),
    turnIndex
  });

  emitRoomEvent(roomId, {
    type: 'status',
    data: { roomStatus: room.status, speaker, state: 'thinking' }
  });

  const providerClient = getProviderClient(agent.provider as 'openai' | 'gemini' | 'xai');

  const startedAt = Date.now();

  let response: Awaited<ReturnType<typeof providerClient.generate>>;
  try {
    response = await pRetry(
      () =>
        providerClient.generate({
          systemPrompt: prompt.systemPrompt,
          messages: prompt.messages,
          model: agent.model,
          temperature: settings.temperature,
          maxTokens: settings.maxTokens,
          stream: env.ENABLE_STREAMING && settings.enableStreaming,
          timeoutMs: 60000
        }),
      {
        retries: 2,
        factor: 2
      }
    );
  } catch (error) {
    emitRoomEvent(roomId, {
      type: 'error',
      data: { message: 'Provider call failed', provider: agent.provider }
    });
    throw error;
  }

  let content = '';
  let usage = undefined as undefined | { inputTokens?: number; outputTokens?: number; totalTokens?: number };

  if (response.kind === 'stream') {
    for await (const chunk of response.stream) {
      content += chunk.text;
      emitRoomEvent(roomId, {
        type: 'message_chunk',
        data: { speaker, delta: chunk.text, turnIndex }
      });
    }
  } else {
    content = response.text;
    usage = response.usage;
  }

  content = enforceWordLimit(content, settings.wordLimit);

  const latencyMs = Date.now() - startedAt;
  const round = Math.floor(turnIndex / Math.max(1, speakers.length)) + 1;

  const message = await prisma.message.create({
    data: {
      roomId,
      speaker,
      content,
      meta: serializeJson({
        tokensInput: usage?.inputTokens,
        tokensOutput: usage?.outputTokens,
        provider: agent.provider,
        model: agent.model,
        latencyMs,
        turnIndex,
        round
      })
    }
  });

  emitRoomEvent(roomId, {
    type: 'message_final',
    data: {
      message: {
        ...message,
        meta: deserializeJson(message.meta, message.meta as Record<string, unknown> | null)
      }
    }
  });

  emitRoomEvent(roomId, {
    type: 'status',
    data: { roomStatus: room.status, speaker, state: 'idle' }
  });

  transcriptLines.push(`[${speaker}] ${content}`);

  if (settings.enableModeration) {
    const moderation = moderateContent(content);
    if (!moderation.allowed) {
      const moderatorMessage = await prisma.message.create({
        data: {
          roomId,
          speaker: 'moderator',
          content: `Moderator warning: ${moderation.reasons.join('; ')}. Debate paused.`,
          meta: serializeJson({ provider: 'system', model: 'moderator' })
        }
      });
      await prisma.room.update({
        where: { id: roomId },
        data: { status: 'paused' }
      });
      emitRoomEvent(roomId, {
        type: 'status',
        data: { roomStatus: 'paused' }
      });
      emitRoomEvent(roomId, {
        type: 'message_final',
        data: {
          message: {
            ...moderatorMessage,
            meta: deserializeJson(
              moderatorMessage.meta,
              moderatorMessage.meta as Record<string, unknown> | null
            )
          }
        }
      });
      emitRoomEvent(roomId, {
        type: 'error',
        data: { message: 'Moderation triggered', reasons: moderation.reasons }
      });
      return { messageId: message.id, content, turnIndex, shouldContinue: false };
    }
  }

  if (settings.enableLlmModerator) {
    await runLlmModerator({
      roomId,
      roomTitle: room.title,
      topic: room.topic,
      format: settings.format,
      phaseTitle: prompt.phase.title,
      speaker,
      content,
      turnIndex,
      moderatorModel: settings.moderatorModel
    });
  }

  if (shouldSummarize(turnIndex, settings.summaryEvery)) {
    try {
      const summary = await summarizeTranscript(roomId, transcriptLines);
      const updated = { ...settings, summary };
      await prisma.room.update({
        where: { id: roomId },
        data: { settings: serializeJson(updated) }
      });
    } catch (error) {
      emitRoomEvent(roomId, {
        type: 'error',
        data: { message: 'Summary update failed' }
      });
    }
  }

  const shouldContinue = room.status === 'running' && turnIndex + 1 < settings.maxTurns;
  return { messageId: message.id, content, turnIndex, shouldContinue };
}
