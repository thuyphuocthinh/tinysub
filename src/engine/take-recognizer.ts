/** Nghe lại bản thu của người học rồi viết ra chữ. Mở khi cần, đóng khi thoát luyện để trả lại bộ nhớ. */
import { getLanguagePack, type TinyAsrLanguageCode, type TinyAsrWord, type WorkerCommand } from '../domain/tinyasr.types';
import { joinWords } from '../domain/transcript.store';
import { toRecognizerSamples, type VoiceClip } from '../domain/voice-clip';
import { createRecognizerWorker, loadRecognizerLanguage, startRecognizer, waitForWorkerEvent } from './recognizer-worker';

interface OpenRecognizer {
  readonly lang: TinyAsrLanguageCode;
  readonly worker: Worker;
  readonly abort: AbortController;
  readonly ready: Promise<void>;
}

export class TakeRecognizer {
  private current: OpenRecognizer | null = null;

  async recognize(clip: VoiceClip, lang: TinyAsrLanguageCode): Promise<string> {
    const opened = this.open(lang);
    try {
      await opened.ready;
      const words: TinyAsrWord[] = [];
      const done = waitForWorkerEvent(opened.worker, 'file_done', opened.abort.signal, (event) => {
        if (event.type === 'file_words') words.push(...event.words);
      });
      const samples = toRecognizerSamples(clip);
      const { file } = getLanguagePack(lang);
      opened.worker.postMessage({ type: 'transcribe_file', file, lang, samples } satisfies WorkerCommand, [samples.buffer]);
      await done;
      return joinWords(words);
    } catch (error: unknown) {
      // Bộ nhận diện hỏng thì bỏ, lần sau mở cái mới.
      if (this.current === opened) this.close();
      throw error;
    }
  }

  close(): void {
    this.current?.abort.abort();
    this.current?.worker.terminate();
    this.current = null;
  }

  private open(lang: TinyAsrLanguageCode): OpenRecognizer {
    if (this.current?.lang === lang) return this.current;
    this.close();
    const worker = createRecognizerWorker();
    const abort = new AbortController();
    const ready = startRecognizer(worker, abort.signal).then(() => loadRecognizerLanguage(worker, lang, abort.signal));
    this.current = { lang, worker, abort, ready };
    return this.current;
  }
}
