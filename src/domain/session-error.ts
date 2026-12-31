export type SessionErrorCode =
  | 'unsupported_page'
  | 'capture_failed'
  | 'download_failed'
  | 'start_failed'
  | 'audio_failed';

/** Lỗi đã phân loại để giao diện hiện đúng ngôn ngữ; chi tiết kỹ thuật chỉ nằm trong console. */
export class SessionError extends Error {
  constructor(
    readonly code: SessionErrorCode,
    cause?: unknown,
  ) {
    super(code, { cause });
    this.name = 'SessionError';
  }
}

export function toSessionErrorCode(error: unknown): SessionErrorCode {
  return error instanceof SessionError ? error.code : 'start_failed';
}
