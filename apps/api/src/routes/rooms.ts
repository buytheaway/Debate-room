import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { coerceFormat, mergeSettings, RoomSettings, Speaker } from '@debate-room/core';
import { prisma } from '../prisma';
import { env } from '../env';
import { emitRoomEvent, subscribeRoom } from '../eventBus';
import { deserializeJson, serializeJson } from '../json';
import { enqueueRun } from '../queue';
import { runTurn } from '../orchestrator';
import { exportRoomJson, exportRoomMarkdown, exportRoomPdf } from '../export';

const agentSchema = z.object({
  provider: z.enum(['openai', 'gemini', 'xai']).optional(),
  model: z.string().optional(),
  rolePrompt: z.string().optional()
});

const settingsSchema = z.object({
  format: z.enum(['oxford', 'free', 'qa']).optional(),
  maxTurns: z.coerce.number().int().positive().optional(),
  temperature: z.coerce.number().min(0).max(2).optional(),
  maxTokens: z.coerce.number().int().positive().optional(),
  rollingWindow: z.coerce.number().int().positive().optional(),
  summaryEvery: z.coerce.number().int().optional(),
  enableModeration: z.coerce.boolean().optional(),
  enableLlmModerator: z.coerce.boolean().optional(),
  moderatorModel: z.string().optional(),
  enableStreaming: z.coerce.boolean().optional(),
  wordLimit: z.coerce.number().int().positive().optional()
});

const createRoomSchema = z.object({
  title: z.string().min(1),
  topic: z.string().min(1),
  format: z.enum(['oxford', 'free', 'qa']).optional(),
  settings: settingsSchema.optional()
});

const startSchema = z.object({
  settings: settingsSchema.optional()
});

const DEFAULT_AGENTS: Array<{
  name: string;
  speaker: Speaker;
  provider: 'openai' | 'gemini' | 'xai';
  modelEnv: keyof typeof env;
  rolePrompt: string;
}> = [
  {
    name: 'Atheist',
    speaker: 'atheist',
    provider: 'openai',
    modelEnv: 'OPENAI_MODEL',
    rolePrompt:
      'You emphasize skepticism, naturalism, logic, epistemology, and moral philosophy. Be rigorous and fair.'
  },
  {
    name: 'Muslim',
    speaker: 'muslim',
    provider: 'gemini',
    modelEnv: 'GEMINI_MODEL',
    rolePrompt:
      'You emphasize Islamic theology, kalam, the Quran and Sunnah. Cite surah:ayah or hadith only when confident.'
  },
  {
    name: 'Christian',
    speaker: 'christian',
    provider: 'xai',
    modelEnv: 'XAI_MODEL',
    rolePrompt:
      'You emphasize historic Christianity, philosophical arguments, and Biblical references with book:chapter:verse when confident.'
  }
];

function applySettings(current: RoomSettings, override?: Partial<RoomSettings>): RoomSettings {
  if (!override) {
    return current;
  }
  const merged = mergeSettings({
    ...current,
    ...override,
    format: override.format ?? current.format,
    moderatorModel: override.moderatorModel ?? current.moderatorModel ?? env.MODERATOR_MODEL
  });
  return merged;
}

export async function registerRoomRoutes(fastify: FastifyInstance) {
  fastify.post('/rooms', async (request, reply) => {
    const body = createRoomSchema.parse(request.body);
    const format = body.format ?? env.DEFAULT_DEBATE_FORMAT;
    const settings = mergeSettings({
      ...body.settings,
      format: coerceFormat(format),
      moderatorModel: body.settings?.moderatorModel ?? env.MODERATOR_MODEL
    });

    const room = await prisma.room.create({
      data: {
        title: body.title,
        topic: body.topic,
        format: settings.format,
        status: 'idle',
        settings: serializeJson(settings)
      }
    });

    await prisma.agent.createMany({
      data: DEFAULT_AGENTS.map((agent, index) => ({
        roomId: room.id,
        name: agent.name,
        speaker: agent.speaker,
        provider: agent.provider,
        model: env[agent.modelEnv],
        rolePrompt: agent.rolePrompt,
        speakingOrder: index
      }))
    });

    const fullRoom = await prisma.room.findUnique({
      where: { id: room.id },
      include: { agents: true }
    });

    if (!fullRoom) {
      reply.code(500).send({ error: 'Room creation failed' });
      return;
    }

    reply.code(201).send({
      ...fullRoom,
      settings: deserializeJson(fullRoom.settings, fullRoom.settings as Record<string, unknown>)
    });
  });

  fastify.get('/rooms', async () => {
    const rooms = await prisma.room.findMany({
      orderBy: { createdAt: 'desc' }
    });
    return rooms.map((room) => ({
      ...room,
      settings: deserializeJson(room.settings, room.settings as Record<string, unknown>)
    }));
  });

  fastify.get('/rooms/:id', async (request, reply) => {
    const params = request.params as { id: string };
    const room = await prisma.room.findUnique({
      where: { id: params.id },
      include: { agents: true }
    });
    if (!room) {
      reply.code(404).send({ error: 'Room not found' });
      return;
    }
    reply.send({
      ...room,
      settings: deserializeJson(room.settings, room.settings as Record<string, unknown>)
    });
  });

  fastify.delete('/rooms/:id', async (request, reply) => {
    const params = request.params as { id: string };
    await prisma.room.delete({ where: { id: params.id } });
    reply.code(204).send();
  });

  fastify.post('/rooms/:id/start', async (request, reply) => {
    const body = startSchema.parse(request.body ?? {});
    const params = request.params as { id: string };
    const room = await prisma.room.findUnique({ where: { id: params.id } });
    if (!room) {
      reply.code(404).send({ error: 'Room not found' });
      return;
    }

    const settings = applySettings(
      mergeSettings(deserializeJson(room.settings, room.settings as RoomSettings)),
      body.settings
    );

    await prisma.room.update({
      where: { id: room.id },
      data: { status: 'running', settings: serializeJson(settings), format: settings.format }
    });

    emitRoomEvent(room.id, { type: 'status', data: { roomStatus: 'running' } });

    await enqueueRun(room.id, 0);

    reply.send({ status: 'running' });
  });

  fastify.post('/rooms/:id/pause', async (request, reply) => {
    const params = request.params as { id: string };
    await prisma.room.update({ where: { id: params.id }, data: { status: 'paused' } });
    emitRoomEvent(params.id, { type: 'status', data: { roomStatus: 'paused' } });
    reply.send({ status: 'paused' });
  });

  fastify.post('/rooms/:id/resume', async (request, reply) => {
    const params = request.params as { id: string };
    await prisma.room.update({ where: { id: params.id }, data: { status: 'running' } });
    emitRoomEvent(params.id, { type: 'status', data: { roomStatus: 'running' } });
    await enqueueRun(params.id, 0);
    reply.send({ status: 'running' });
  });

  fastify.post('/rooms/:id/step', async (request, reply) => {
    const body = startSchema.parse(request.body ?? {});
    const params = request.params as { id: string };
    if (body.settings) {
      const room = await prisma.room.findUnique({ where: { id: params.id } });
      if (room) {
        const settings = applySettings(
          mergeSettings(deserializeJson(room.settings, room.settings as RoomSettings)),
          body.settings
        );
        await prisma.room.update({
          where: { id: room.id },
          data: { settings: serializeJson(settings), format: settings.format }
        });
      }
    }

    try {
      const result = await runTurn(params.id, { allowWhenPaused: true, allowWhenIdle: true });
      reply.send(result);
    } catch (error) {
      reply.code(400).send({ error: (error as Error).message });
    }
  });

  fastify.post('/rooms/:id/stop', async (request, reply) => {
    const params = request.params as { id: string };
    await prisma.room.update({ where: { id: params.id }, data: { status: 'stopped' } });
    emitRoomEvent(params.id, { type: 'status', data: { roomStatus: 'stopped' } });
    reply.send({ status: 'stopped' });
  });

  fastify.get('/rooms/:id/messages', async (request, reply) => {
    const params = request.params as { id: string };
    const messages = await prisma.message.findMany({
      where: { roomId: params.id },
      orderBy: { createdAt: 'asc' }
    });
    reply.send(
      messages.map((message) => ({
        ...message,
        meta: deserializeJson(message.meta, message.meta as Record<string, unknown> | null)
      }))
    );
  });

  fastify.get('/rooms/:id/events', async (request, reply) => {
    const params = request.params as { id: string };
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    reply.raw.write('\n');
    reply.hijack();

    const send = (event: { type: string; data: Record<string, unknown> }) => {
      reply.raw.write(`event: ${event.type}\n`);
      reply.raw.write(`data: ${JSON.stringify(event.data)}\n\n`);
    };

    const unsubscribe = subscribeRoom(params.id, send);
    const ping = setInterval(() => {
      reply.raw.write('event: ping\n');
      reply.raw.write('data: {}\n\n');
    }, 15000);

    request.raw.on('close', () => {
      clearInterval(ping);
      unsubscribe();
    });
  });

  fastify.get('/rooms/:id/export', async (request, reply) => {
    const params = request.params as { id: string };
    const format = (request.query as { format?: string }).format ?? 'md';
    const room = await prisma.room.findUnique({
      where: { id: params.id },
      include: { agents: true, messages: { orderBy: { createdAt: 'asc' } } }
    });
    if (!room) {
      reply.code(404).send({ error: 'Room not found' });
      return;
    }

    const safeTitle = room.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const normalizedRoom = {
      ...room,
      settings: deserializeJson(room.settings, room.settings as Record<string, unknown>)
    };
    const normalizedMessages = room.messages.map((message) => ({
      ...message,
      meta: deserializeJson(message.meta, message.meta as Record<string, unknown> | null)
    }));

    if (format === 'json') {
      reply.header('Content-Type', 'application/json');
      reply.header('Content-Disposition', `attachment; filename=\"${safeTitle || 'room'}.json\"`);
      reply.send(exportRoomJson(normalizedRoom, room.agents, normalizedMessages));
      return;
    }

    if (format === 'pdf') {
      const pdf = await exportRoomPdf(normalizedRoom, room.agents, room.messages);
      reply.header('Content-Type', 'application/pdf');
      reply.header('Content-Disposition', `attachment; filename=\"${safeTitle || 'room'}.pdf\"`);
      reply.send(pdf);
      return;
    }

    reply.header('Content-Type', 'text/markdown');
    reply.header('Content-Disposition', `attachment; filename=\"${safeTitle || 'room'}.md\"`);
    reply.send(exportRoomMarkdown(room, room.agents, room.messages));
  });

  fastify.post('/rooms/:id/agents/:agentId', async (request, reply) => {
    const body = agentSchema.parse(request.body);
    const params = request.params as { id: string; agentId: string };
    const agent = await prisma.agent.update({
      where: { id: params.agentId },
      data: {
        provider: body.provider,
        model: body.model,
        rolePrompt: body.rolePrompt
      }
    });
    reply.send(agent);
  });
}
