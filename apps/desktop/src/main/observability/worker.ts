import { parentPort, workerData } from 'node:worker_threads';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { TraceStore } from './store';
import type { Request, Reply } from './protocol';

const dir: string = workerData.dir;
mkdirSync(dir, { recursive: true });
const store = new TraceStore(join(dir, 'telemetry.sqlite'));
const reply = (result: Reply) => parentPort!.postMessage(result);
parentPort!.on('message', (request: Request) => {
  if ('batch' in request) {
    store.write(request.batch);
    const started = request.batch.flatMap(p => p.start ? [p.start.project] : []);
    reply({ ack: request.batch.length, started });
  } else reply({ id: request.id, report: store.query(request) });
});
parentPort!.on('close', () => store.close());
