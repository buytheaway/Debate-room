import { Queue, QueueScheduler, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { env } from './env';
import { runTurn } from './orchestrator';

let queue: Queue | null = null;
let worker: Worker | null = null;

export function initQueue(): void {
  if (!env.REDIS_URL) {
    return;
  }

  const connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
  queue = new Queue('debate-runner', { connection });
  new QueueScheduler('debate-runner', { connection });

  worker = new Worker(
    'debate-runner',
    async (job) => {
      const result = await runTurn(job.data.roomId, {});
      if (result.shouldContinue) {
        await enqueueRun(job.data.roomId, 500);
      }
    },
    { connection }
  );

  worker.on('failed', (job, error) => {
    console.error('Queue job failed', job?.id, error);
  });
}

export async function enqueueRun(roomId: string, delayMs = 0): Promise<void> {
  if (!queue) {
    setTimeout(async () => {
      const result = await runTurn(roomId, {});
      if (result.shouldContinue) {
        await enqueueRun(roomId, 500);
      }
    }, delayMs);
    return;
  }
  await queue.add('turn', { roomId }, { delay: delayMs, removeOnComplete: true, removeOnFail: 50 });
}
