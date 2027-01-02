import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import {
  updateCueText,
  updateCueTranslationText,
  validateStudioFile,
  type StudioFileValidationError,
} from '../../../domain/file-cue-builder';
import { getMessages } from '../../../domain/i18n';
import {
  isSameFile,
  removeTranslations,
  type StudioDraft,
  type StudioOptions,
  type StudioSource,
} from '../../../domain/studio-draft';
import {
  DEFAULT_SETTINGS,
  type AppLocale,
  type TinyAsrInputLanguage,
} from '../../../domain/tinyasr.types';
import { readSavedSettings } from '../../lib/saved-settings';
import { EMPTY_JOB, runTranscription, runTranslation, type StudioJob } from './studio-job';
import { readStudioDraft, removeStudioDraft, useStudioDraftSaving } from './use-studio-draft';

const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.mkv'] as const;

const INITIAL_OPTIONS: StudioOptions = {
  lang: 'auto',
  translateTo: 'off',
  translationMode: DEFAULT_SETTINGS.translationMode,
};

type TranslationPatch = Partial<Pick<StudioOptions, 'translateTo' | 'translationMode'>>;

export interface FileStudio {
  readonly source: StudioSource | null;
  /** `null` khi phụ đề được khôi phục mà chưa chọn lại tệp: vẫn sửa, dịch, tải về được nhưng chưa nghe được. */
  readonly mediaUrl: string | null;
  readonly options: StudioOptions;
  readonly job: StudioJob;
  readonly mediaRef: RefObject<HTMLMediaElement | null>;
  readonly needsConfirm: boolean;
  readonly confirm: () => void;
  readonly keepEdits: () => void;
  readonly setLang: (lang: TinyAsrInputLanguage) => void;
  readonly changeTranslation: (patch: TranslationPatch) => void;
  readonly selectFile: (picked: File) => void;
  readonly resetFile: () => void;
  readonly transcribe: () => void;
  readonly translateExisting: () => void;
  readonly cancel: () => void;
  readonly playFrom: (seconds: number) => void;
  readonly editCue: (cueId: string, text: string, translated?: string) => void;
  readonly dismissNotice: () => void;
}

function toSource(file: File): StudioSource {
  const lower = file.name.toLowerCase();
  const isVideo =
    file.type.toLowerCase().startsWith('video/') || VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext));
  return { name: file.name, size: file.size, lastModified: file.lastModified, isVideo };
}

function describeInvalidFile(reason: StudioFileValidationError, locale: AppLocale): string {
  const copy = getMessages(locale).studio;
  if (reason === 'empty_file') return copy.errorEmptyFile;
  if (reason === 'file_too_large') return copy.errorFileTooLarge;
  return copy.errorUnsupportedFormat;
}

function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return undefined;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl(null);
    };
  }, [file]);
  return url;
}

function editJob(job: StudioJob, cueId: string, text: string, translated?: string): StudioJob {
  const before = job.cues.find((cue) => cue.id === cueId);
  if (!before) return job;
  const withText = updateCueText(job.cues, cueId, text);
  const cues = translated === undefined ? withText : updateCueTranslationText(withText, cueId, translated);
  const after = cues.find((cue) => cue.id === cueId);
  const edits = {
    text: job.edits.text || after?.text !== before.text,
    translation: job.edits.translation || after?.translatedText !== before.translatedText,
  };
  return { ...job, cues, edits };
}

interface JobRunner {
  readonly job: StudioJob;
  readonly patch: (change: (job: StudioJob) => Partial<StudioJob>) => void;
  /** Hủy việc đang chạy và trả về đồ nghề cho việc mới; việc cũ không còn ghi đè được nữa. */
  readonly begin: () => Pick<Parameters<typeof runTranscription>[1], 'signal' | 'update'>;
  readonly cancel: () => void;
}

function useJobRunner(): JobRunner {
  const [job, setJob] = useState<StudioJob>(EMPTY_JOB);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const patch = useCallback(
    (change: (job: StudioJob) => Partial<StudioJob>): void => setJob((cur) => ({ ...cur, ...change(cur) })),
    [],
  );
  const begin: JobRunner['begin'] = () => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const { signal } = controller;
    return { signal, update: (change) => !signal.aborted && patch(change) };
  };
  const cancel = (): void => {
    running.current?.abort();
    // Đã nhận diện xong, chỉ dừng phần dịch thì phụ đề vẫn dùng được.
    patch(({ progress }) => ({ progress: null, phase: progress?.stage === 'translating' ? 'ready' : 'idle' }));
  };
  return { job, patch, begin, cancel };
}

function toDraft(source: StudioSource | null, options: StudioOptions, job: StudioJob): StudioDraft | null {
  const { phase, detectedLang, translationState, cues, edits } = job;
  if (!source || !detectedLang || phase !== 'ready' || cues.length === 0) return null;
  return { source, options, detectedLang, translationState, cues, edits };
}

interface ConfirmGate {
  readonly needsConfirm: boolean;
  readonly confirm: () => void;
  readonly keepEdits: () => void;
  /** Sắp ghi đè lên câu người dùng đã sửa thì hỏi trước. */
  readonly guard: (overwrites: boolean, action: () => void) => void;
}

function useConfirmGate(): ConfirmGate {
  const [pending, setPending] = useState<(() => void) | null>(null);
  return {
    needsConfirm: pending !== null,
    confirm: () => {
      setPending(null);
      pending?.();
    },
    keepEdits: () => setPending(null),
    guard: (overwrites, action) => {
      if (overwrites) setPending(() => action);
      else action();
    },
  };
}

interface StudioState extends JobRunner {
  readonly source: StudioSource | null;
  readonly file: File | null;
  readonly options: StudioOptions;
  readonly setOptions: Dispatch<SetStateAction<StudioOptions>>;
  /** Chọn lại đúng tệp của phụ đề đang có: giữ nguyên phụ đề, chỉ nối lại âm thanh. */
  readonly attachFile: (file: File) => void;
  readonly open: (next: File | null) => void;
}

/** Tệp, lựa chọn và phụ đề đang làm; tự khôi phục và tự lưu bản nháp. */
function useStudioState(): StudioState {
  const [source, setSource] = useState<StudioSource | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [options, setOptions] = useState<StudioOptions>(INITIAL_OPTIONS);
  const runner = useJobRunner();
  const { job, patch, begin } = runner;
  useStudioDraftSaving(useMemo(() => toDraft(source, options, job), [source, options, job]));

  useEffect(() => {
    void Promise.all([readSavedSettings(), readStudioDraft()]).then(([saved, draft]) => {
      const { translateTo, translationMode } = saved;
      setOptions(draft?.options ?? { lang: 'auto', translateTo, translationMode });
      if (!draft) return;
      const { detectedLang, translationState, cues, edits } = draft;
      setSource(draft.source);
      patch(() => ({ phase: 'ready', detectedLang, translationState, cues, edits }));
    });
  }, [patch]);

  const open = (next: File | null): void => {
    begin();
    setFile(next);
    setSource(next && toSource(next));
    patch(() => EMPTY_JOB);
  };
  const attachFile = (picked: File): void => {
    setFile(picked);
    patch(() => ({ errorMessage: null }));
  };
  return { ...runner, source, file, options, setOptions, open, attachFile };
}

type StudioActions = Pick<
  FileStudio,
  'changeTranslation' | 'selectFile' | 'resetFile' | 'transcribe' | 'translateExisting'
>;

function createStudioActions(state: StudioState, guard: ConfirmGate['guard'], locale: AppLocale): StudioActions {
  const { source, file, options, setOptions, job, patch, begin, open } = state;
  const hasEdits = job.edits.text || job.edits.translation;

  const translateWith = (next: StudioOptions): void => {
    setOptions(next);
    const { detectedLang } = job;
    if (!detectedLang) return;
    const cues = next.translateTo === options.translateTo ? job.cues : removeTranslations(job.cues);
    if (next.translateTo === 'off' || next.translateTo === detectedLang) {
      patch(() => ({ cues, translationState: 'off', edits: { ...job.edits, translation: false } }));
      return;
    }
    void runTranslation(cues, detectedLang, { options: next, locale, ...begin() });
  };

  return {
    changeTranslation: (change) => {
      const next = { ...options, ...change };
      if (job.phase === 'ready') guard(job.edits.translation, () => translateWith(next));
      else setOptions(next);
    },
    selectFile: (picked) => {
      const check = validateStudioFile(picked.name, picked.type, picked.size);
      if (!check.ok) patch(() => ({ errorMessage: describeInvalidFile(check.reason, locale) }));
      else if (source && isSameFile(source, picked) && job.phase === 'ready') state.attachFile(picked);
      else guard(hasEdits, () => open(picked));
    },
    resetFile: () =>
      guard(hasEdits, () => {
        open(null);
        removeStudioDraft();
      }),
    transcribe: () => {
      if (file) guard(hasEdits, () => void runTranscription(file, { options, locale, ...begin() }));
    },
    translateExisting: () => guard(job.edits.translation, () => translateWith(options)),
  };
}

export function useFileStudio(locale: AppLocale): FileStudio {
  const state = useStudioState();
  const { guard, ...gate } = useConfirmGate();
  const { source, options, setOptions, job, patch, cancel } = state;
  const mediaRef = useRef<HTMLMediaElement | null>(null);

  const playFrom = useCallback((seconds: number): void => {
    const media = mediaRef.current;
    if (!media) return;
    media.currentTime = Math.max(0, seconds);
    media.play().catch((error: unknown) => console.warn('TinySub studio playback skipped:', error));
  }, []);
  const editCue = useCallback(
    (cueId: string, text: string, translated?: string): void => patch((cur) => editJob(cur, cueId, text, translated)),
    [patch],
  );

  return {
    ...gate,
    ...createStudioActions(state, guard, locale),
    source,
    mediaUrl: useObjectUrl(state.file),
    options,
    job,
    mediaRef,
    setLang: (lang) => setOptions((cur) => ({ ...cur, lang })),
    cancel,
    playFrom,
    editCue,
    dismissNotice: () => patch(() => ({ noticeMessage: null })),
  };
}
