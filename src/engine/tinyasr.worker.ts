import type { WorkerCommand, WorkerEvent } from '../domain/tinyasr.types';
import { TinyAsrWorkerController } from './tinyasr-worker.controller';

interface WorkerScopeLike {
  postMessage: (message: WorkerEvent) => void;
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<WorkerCommand>) => void,
  ) => void;
}

const workerScope = globalThis as unknown as WorkerScopeLike;
const controller = new TinyAsrWorkerController((event) => {
  workerScope.postMessage(event);
});

workerScope.addEventListener('message', (event) => {
  controller.handleCommand(event.data);
});
