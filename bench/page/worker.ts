import { measurePace } from './pacing';
import type { BenchJob, BenchReply } from './protocol';
import { BenchSession, hearClip } from './session';

async function run(job: BenchJob): Promise<BenchReply> {
  const session = await BenchSession.create(job.lang);
  if (job.type === 'pace') {
    return { type: 'paced', result: await measurePace(session, job.lang, job.samples) };
  }
  return { type: 'recognized', clips: job.clips.map((samples) => hearClip(session, job.lang, samples)) };
}

self.onmessage = (event: MessageEvent<BenchJob>) => {
  const reply = (message: BenchReply): void => self.postMessage(message);
  run(event.data).then(reply, (error: unknown) => {
    reply({ type: 'failed', message: error instanceof Error ? error.message : String(error) });
  });
};
