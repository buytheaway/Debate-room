import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildServer } from '../src/server';
import { prisma } from '../src/prisma';

const roomPayload = {
  title: 'Test Room',
  topic: 'Is morality objective?',
  format: 'oxford'
};

describe('rooms integration', () => {
  beforeEach(async () => {
    await prisma.message.deleteMany();
    await prisma.agent.deleteMany();
    await prisma.room.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('creates a room, runs a step, persists and exports', async () => {
    const app = await buildServer();

    const create = await app.inject({
      method: 'POST',
      url: '/rooms',
      payload: roomPayload
    });

    expect(create.statusCode).toBe(201);
    const created = create.json();

    const step = await app.inject({
      method: 'POST',
      url: `/rooms/${created.id}/step`
    });

    expect(step.statusCode).toBe(200);

    const messages = await app.inject({
      method: 'GET',
      url: `/rooms/${created.id}/messages`
    });

    const messageList = messages.json();
    expect(messageList.length).toBeGreaterThan(0);

    const exportMd = await app.inject({
      method: 'GET',
      url: `/rooms/${created.id}/export?format=md`
    });

    expect(exportMd.statusCode).toBe(200);
    expect(exportMd.body).toContain('#');

    const exportJson = await app.inject({
      method: 'GET',
      url: `/rooms/${created.id}/export?format=json`
    });

    expect(exportJson.statusCode).toBe(200);
    expect(exportJson.body).toContain('"room"');

    const exportPdf = await app.inject({
      method: 'GET',
      url: `/rooms/${created.id}/export?format=pdf`
    });

    expect(exportPdf.statusCode).toBe(200);
    expect(exportPdf.headers['content-type']).toContain('application/pdf');

    await app.close();
  });
});
