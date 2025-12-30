import { buildServer } from './server';
import { env } from './env';
import { initQueue } from './queue';
import { prisma } from './prisma';

const app = await buildServer();
initQueue();

app.listen({ port: env.PORT, host: '0.0.0.0' }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});

const shutdown = async () => {
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
