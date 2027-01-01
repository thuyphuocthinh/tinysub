import type { TinyAsrLanguageCode } from '../../src/domain/tinyasr.types';

export interface RecognizeJob {
  readonly type: 'recognize';
  readonly lang: TinyAsrLanguageCode;
  readonly clips: readonly Float32Array[];
}

export interface PaceJob {
  readonly type: 'pace';
  readonly lang: TinyAsrLanguageCode;
  readonly samples: Float32Array;
}

export type BenchJob = RecognizeJob | PaceJob;

export interface HeardClip {
  readonly text: string;
  /** Từng mục như trong lịch sử của app: bộ dịch nhận đúng những mục này. */
  readonly cues: readonly string[];
}

export interface PaceResult {
  /** Giây từ lúc nói xong một từ tới lúc từ đó hiện trên phụ đề. */
  readonly delays: readonly number[];
  /** Số lần chữ đã hiện bị sửa lại. */
  readonly rewrites: number;
  /** Thời gian máy làm một phép tính cố định: độ trễ chỉ so được khi số này gần nhau. */
  readonly cpuMs: number;
}

export type BenchReply =
  | { readonly type: 'recognized'; readonly clips: readonly HeardClip[] }
  | { readonly type: 'paced'; readonly result: PaceResult }
  | { readonly type: 'failed'; readonly message: string };
