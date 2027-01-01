/** Chọn đúng trình phát khi video nằm trong khung nhúng, và biết trang nào còn phải xin phép. */
import type { VideoTimes } from './video-timeline';

/** Một khung trong tab tự báo về mình. */
export interface PlayerReport {
  readonly frameId: number;
  /** Video càng lớn càng cao, đang phát thì cao hơn hẳn; 0 là khung không có video. */
  readonly score: number;
  readonly seconds: readonly number[];
  /** Khung này không có video nhưng chứa một khung lớn của trang khác. */
  readonly blockedOrigin: string | null;
  readonly blockedArea: number;
}

export function pickPlayer(reports: readonly PlayerReport[]): PlayerReport | null {
  const [best] = [...reports].sort((a, b) => b.score - a.score);
  return best && best.score > 0 ? best : null;
}

export function toVideoTimes(player: PlayerReport | null, expected: number): VideoTimes {
  if (!player || player.seconds.length !== expected) return { seconds: [], seekable: false };
  return { seconds: player.seconds, seekable: true };
}

/** Các trang có thể đang giữ trình phát, khung lớn nhất đứng trước. */
export function listBlockedOrigins(reports: readonly PlayerReport[]): readonly string[] {
  if (pickPlayer(reports)) return [];
  const origins = [...reports]
    .sort((a, b) => b.blockedArea - a.blockedArea)
    .flatMap((report) => (report.blockedOrigin ? [report.blockedOrigin] : []));
  return [...new Set(origins)];
}

export function toWebOrigin(address: string): string | null {
  try {
    const { protocol, origin } = new URL(address);
    return protocol === 'https:' || protocol === 'http:' ? origin : null;
  } catch {
    return null;
  }
}

/** Mẫu quyền của Chrome không ghi cổng. */
export function toPermissionPattern(origin: string): string {
  const { protocol, hostname } = new URL(origin);
  return `${protocol}//${hostname}/*`;
}
