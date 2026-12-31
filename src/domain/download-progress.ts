/** Tỉ lệ 0–1; null khi không biết dung lượng. */
export type DownloadRatio = number | null;
export type DownloadListener = (ratio: DownloadRatio) => void;

/** Gộp các tệp tải song song thành một thanh; tệp đã có sẵn trên máy không báo gì nên không được tính. */
export function joinDownloads(count: number, listener: DownloadListener): readonly DownloadListener[] {
  const active = new Map<number, DownloadRatio>();
  return Array.from({ length: count }, (_, index) => (ratio: DownloadRatio) => {
    active.set(index, ratio);
    const ratios = [...active.values()];
    const known = ratios.filter((value) => value !== null);
    const isKnown = known.length === ratios.length;
    listener(isKnown ? known.reduce((sum, value) => sum + value, 0) / known.length : null);
  });
}

/** Đặt một chặng tải vào đúng đoạn [from, to] của cả thanh để thanh không chạy lùi. */
export function scaleDownload(from: number, to: number, listener: DownloadListener): DownloadListener {
  return (ratio) => listener(ratio === null ? null : from + (to - from) * ratio);
}
