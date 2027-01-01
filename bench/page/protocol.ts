import type { TinyAsrLanguageCode } from '../../src/domain/tinyasr.types';
import type { LiveTranscriptState } from '../../src/domain/transcript.store';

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

/** Phát đúng tốc độ thật và gửi dần lời thoại ra ngoài để trang dịch ngay lúc đang nghe. */
export interface LiveJob {
  readonly type: 'live';
  readonly lang: TinyAsrLanguageCode;
  readonly samples: Float32Array;
}

export type BenchJob = RecognizeJob | PaceJob | LiveJob;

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
  /** `startedAt` theo đồng hồ chung của máy, để trang và worker tính cùng một mốc. */
  | { readonly type: 'transcript'; readonly transcript: LiveTranscriptState; readonly startedAt: number }
  | { readonly type: 'finished' }
  | { readonly type: 'failed'; readonly message: string };
