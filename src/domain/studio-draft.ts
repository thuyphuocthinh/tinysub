/** Phụ đề làm từ tệp được giữ lại để đóng Side Panel không mất công sửa. Chỉ giữ chữ, không giữ tệp. */
import type {
  TinyAsrInputLanguage,
  TinyAsrLanguageCode,
  TranscriptCue,
  TranslationMode,
  TranslationState,
  TranslationTargetLanguage,
} from './tinyasr.types';

export const STUDIO_DRAFT_STORAGE_KEY = 'tinysub_studio_draft';

export interface StudioSource {
  readonly name: string;
  readonly size: number;
  readonly lastModified: number;
  readonly isVideo: boolean;
}

export interface StudioOptions {
  readonly lang: TinyAsrInputLanguage;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
}

/** Phần người dùng đã sửa tay, để hỏi trước khi làm điều gì ghi đè lên. */
export interface StudioEdits {
  readonly text: boolean;
  readonly translation: boolean;
}

export const NO_EDITS: StudioEdits = { text: false, translation: false };

export interface StudioDraft {
  readonly source: StudioSource;
  readonly options: StudioOptions;
  readonly detectedLang: TinyAsrLanguageCode;
  readonly translationState: TranslationState;
  readonly cues: readonly TranscriptCue[];
  readonly edits: StudioEdits;
}

export function normalizeStudioDraft(value: unknown): StudioDraft | null {
  if (typeof value !== 'object' || value === null) return null;
  const { source, options, detectedLang, cues, ...rest } = value as Partial<StudioDraft>;
  if (!source?.name || !options || !detectedLang || !Array.isArray(cues) || cues.length === 0) return null;
  return { translationState: 'off', edits: NO_EDITS, ...rest, source, options, detectedLang, cues };
}

export function isSameFile(
  source: StudioSource,
  file: Pick<File, 'name' | 'size' | 'lastModified'>,
): boolean {
  return (
    source.name === file.name && source.size === file.size && source.lastModified === file.lastModified
  );
}

export function removeTranslations(cues: readonly TranscriptCue[]): readonly TranscriptCue[] {
  return cues.map((cue) => ({ ...cue, translatedText: undefined }));
}
