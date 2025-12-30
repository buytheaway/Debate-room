import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import sensible from '@fastify/sensible';
import { env } from './env';
import { registerRoomRoutes } from './routes/rooms';

export async function buildServer() {
  const app = Fastify({
    logger: {
      transport: {
        target: 'pino-pretty',
        options: { colorize: true }
      }
    }
  });

  await app.register(cors, {
    origin: [env.APP_URL, env.API_URL],
    credentials: true
  });

  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute'
  });

  await app.register(sensible);

  app.get('/health', async () => ({ status: 'ok' }));

  await registerRoomRoutes(app);

  return app;
}
