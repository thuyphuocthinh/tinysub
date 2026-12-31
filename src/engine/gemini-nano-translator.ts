import { getLanguagePack, type TinyAsrLanguageCode } from '../domain/tinyasr.types';

export type ChromeLanguageModelAvailability =
  | 'available'
  | 'readily'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'
  | 'no';

export interface ChromeLanguageModelPromptMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

export interface ChromeLanguageModelExpectedSpec {
  readonly type: 'text';
  readonly languages: readonly string[];
}

export interface ChromeLanguageModelBaseOptions {
  readonly expectedInputs: readonly ChromeLanguageModelExpectedSpec[];
  readonly expectedOutputs: readonly ChromeLanguageModelExpectedSpec[];
}

export interface ChromeLanguageModelSession {
  readonly prompt: (input: string, options?: { readonly signal?: AbortSignal }) => Promise<string>;
  readonly clone?: () => Promise<ChromeLanguageModelSession>;
  readonly destroy?: () => void;
}

export interface ChromeLanguageModelCreateOptions extends ChromeLanguageModelBaseOptions {
  readonly initialPrompts?: readonly ChromeLanguageModelPromptMessage[];
  readonly temperature?: number;
  readonly topK?: number;
}

export interface ChromeLanguageModelStatic {
  readonly availability: (
    options?: ChromeLanguageModelBaseOptions,
  ) => Promise<ChromeLanguageModelAvailability>;
  readonly create: (
    options?: ChromeLanguageModelCreateOptions,
  ) => Promise<ChromeLanguageModelSession>;
}

const PROMPT_TIMEOUT_MS = 8_000;
const NANO_TEMPERATURE = 0.2;
/** Luôn chọn từ khả dĩ nhất: cùng một phần câu thì dịch ra cùng cách diễn đạt, không đổi chữ ngẫu nhiên. */
const NANO_TOP_K = 1;
const NANO_FALLBACK_TOP_K = 3;
const NANO_OFFICIAL_LANGUAGES = new Set<string>(['de', 'en', 'es', 'fr', 'ja']);
const CJK_SOURCE_REGEX = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

export function isNanoSupportedSource(source: TinyAsrLanguageCode): boolean {
  return NANO_OFFICIAL_LANGUAGES.has(source);
}

export function buildNanoLanguageOptions(
  target: TinyAsrLanguageCode,
  source?: TinyAsrLanguageCode,
): ChromeLanguageModelBaseOptions {
  const inputLang = source && NANO_OFFICIAL_LANGUAGES.has(source) ? source : 'en';
  const outputLang = NANO_OFFICIAL_LANGUAGES.has(target) ? target : 'en';
  return {
    expectedInputs: [{ type: 'text', languages: [inputLang] }],
    expectedOutputs: [{ type: 'text', languages: [outputLang] }],
  };
}

export function getChromeLanguageModelApi(
  scope: unknown = globalThis,
): ChromeLanguageModelStatic | null {
  if (typeof scope !== 'object' || scope === null) return null;
  const candidate = (scope as { LanguageModel?: unknown }).LanguageModel;
  if (typeof candidate !== 'function' && (typeof candidate !== 'object' || candidate === null)) {
    return null;
  }
  const api = candidate as Partial<ChromeLanguageModelStatic>;
  if (typeof api.availability !== 'function' || typeof api.create !== 'function') return null;
  return api as ChromeLanguageModelStatic;
}

export function isNanoAvailableStatus(status: ChromeLanguageModelAvailability): boolean {
  return status === 'available' || status === 'readily';
}

export function isNanoDownloadableStatus(status: ChromeLanguageModelAvailability): boolean {
  return status === 'downloadable' || status === 'downloading';
}

function buildSubtitleSystemPrompt(
  source: TinyAsrLanguageCode,
  target: TinyAsrLanguageCode,
): string {
  const sourceName = getLanguagePack(source).label;
  const targetName = getLanguagePack(target).label;
  return [
    `Translate the user's ${sourceName} subtitle strictly into natural, idiomatic ${targetName}.`,
    `Always output ONLY in ${targetName}.`,
    'Match natural spoken phrasing, appropriate pronouns, and politeness level instead of stiff word-for-word translation.',
    'The subtitle may be an unfinished sentence: translate only the words given and never guess or add the rest.',
    'Silently smooth out obvious speech-to-text typos or duplicated words from context.',
    'Return ONLY the translated subtitle line with no quotes, labels, notes, or explanations.',
  ].join(' ');
}

function sanitizeTranslationOutput(raw: string, original: string): string {
  const firstLine = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return '';
  const cleaned = firstLine.replace(/^["'“”「」『』]+|["'“”「」『』]+$/g, '').trim();
  if (!cleaned || !/[\p{L}\p{N}]/u.test(cleaned)) return '';
  const trimmedSource = original.trim();
  if (cleaned.toLowerCase() === trimmedSource.toLowerCase()) return '';
  const maxFactor = CJK_SOURCE_REGEX.test(trimmedSource) ? 6 : 3.5;
  const maxAllowedLength = Math.max(160, Math.ceil(trimmedSource.length * maxFactor));
  if (cleaned.length > maxAllowedLength) return '';
  return cleaned;
}

/** Tài liệu Chrome không nêu topK tối thiểu; nếu giá trị 1 bị từ chối thì vẫn giữ được chế độ AI. */
async function createSteadySession(
  api: ChromeLanguageModelStatic,
  options: ChromeLanguageModelCreateOptions,
): Promise<ChromeLanguageModelSession> {
  const sampled = { ...options, temperature: NANO_TEMPERATURE };
  try {
    return await api.create({ ...sampled, topK: NANO_TOP_K });
  } catch (error: unknown) {
    console.warn('TinySub Gemini Nano steady sampling rejected, retrying:', error);
    return api.create({ ...sampled, topK: NANO_FALLBACK_TOP_K });
  }
}

async function promptWithTimeout(
  session: ChromeLanguageModelSession,
  text: string,
): Promise<string> {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), PROMPT_TIMEOUT_MS);
  try {
    return await session.prompt(text, { signal: controller.signal });
  } finally {
    clearTimeout(timerId);
  }
}

/** Không chặn UI khi Gemini Nano cần tải nền (~1.7 GB): kích tải trong user gesture rồi trả false để fallback Translator chạy ngay. */
export async function prepareGeminiNanoModel(
  target: TinyAsrLanguageCode,
  scope: unknown = globalThis,
  source?: TinyAsrLanguageCode,
): Promise<boolean> {
  const api = getChromeLanguageModelApi(scope);
  if (!api) return false;
  const langOpts = buildNanoLanguageOptions(target, source);
  try {
    const status = await api.availability(langOpts);
    if (isNanoAvailableStatus(status)) return true;
    if (!isNanoDownloadableStatus(status)) return false;

    void createSteadySession(api, langOpts)
      .then((temp) => temp.destroy?.())
      .catch((error: unknown) => {
        console.warn('TinySub Gemini Nano background download skipped:', error);
      });
    return false;
  } catch (error: unknown) {
    console.warn('TinySub Gemini Nano prepare skipped:', error);
    return false;
  }
}

export class GeminiNanoTranslator {
  private baseSession: ChromeLanguageModelSession | null = null;
  private activeKey: string | null = null;
  private configSeq = 0;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly scope: unknown = globalThis) {}

  isReady(): boolean {
    return this.baseSession !== null;
  }

  async configure(
    source: TinyAsrLanguageCode,
    target: TinyAsrLanguageCode,
  ): Promise<'ready' | 'needs_download' | 'unavailable'> {
    const pairKey = `${source}->${target}`;
    if (this.activeKey === pairKey && this.baseSession) return 'ready';

    this.dispose();
    const seq = this.configSeq;
    const api = getChromeLanguageModelApi(this.scope);
    if (!api) return 'unavailable';
    const langOpts = buildNanoLanguageOptions(target, source);

    try {
      const status = await api.availability(langOpts);
      if (seq !== this.configSeq) return 'unavailable';
      if (isNanoDownloadableStatus(status)) return 'needs_download';
      if (!isNanoAvailableStatus(status)) return 'unavailable';

      const session = await createSteadySession(api, {
        ...langOpts,
        initialPrompts: [
          { role: 'system', content: buildSubtitleSystemPrompt(source, target) },
        ],
      });
      if (seq !== this.configSeq) {
        session.destroy?.();
        return 'unavailable';
      }
      this.baseSession = session;
      this.activeKey = pairKey;
      return 'ready';
    } catch (error: unknown) {
      console.warn('TinySub Gemini Nano init fallback:', error);
      return 'unavailable';
    }
  }

  translate(text: string): Promise<string> {
    const clean = text.trim();
    if (!clean || !this.baseSession) return Promise.resolve('');

    const run = async (): Promise<string> => {
      const base = this.baseSession;
      if (!base) return '';
      let turn: ChromeLanguageModelSession = base;
      try {
        if (base.clone) turn = await base.clone();
        const raw = await promptWithTimeout(turn, clean);
        return sanitizeTranslationOutput(raw, clean);
      } catch (error: unknown) {
        console.warn('TinySub Gemini Nano prompt fallback:', error);
        return '';
      } finally {
        if (turn !== base) turn.destroy?.();
      }
    };

    const next = this.queue.then(run, run);
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  dispose(): void {
    this.configSeq++;
    this.baseSession?.destroy?.();
    this.baseSession = null;
    this.activeKey = null;
  }
}
