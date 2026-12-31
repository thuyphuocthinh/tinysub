export interface HistoryMessages {
  readonly title: string;
  readonly openLabel: string;
  readonly openCount: (count: number) => string;
  readonly backToLive: string;
  readonly backToList: string;
  readonly emptyTitle: string;
  readonly emptyDesc: string;
  readonly untitled: string;
  readonly clearAll: string;
  readonly clearAllWarning: string;
  readonly clearAllConfirm: string;
  readonly cancel: string;
  readonly cleared: (count: number) => string;
  readonly undo: string;
  readonly saveFailed: string;
}

export const VI_HISTORY_MESSAGES: HistoryMessages = {
  title: 'Phiên trước',
  openLabel: 'Xem phiên trước',
  openCount: (count) => `Xem phiên trước (${count})`,
  backToLive: 'Quay lại phiên hiện tại',
  backToList: 'Tất cả phiên trước',
  emptyTitle: 'Chưa có phiên nào trước đó',
  emptyDesc: 'Khi bạn chuyển sang video khác, phụ đề của video cũ sẽ được cất ở đây.',
  untitled: 'Video không có tiêu đề',
  clearAll: 'Xóa tất cả',
  clearAllWarning:
    'Xóa mọi phiên, gồm cả phiên hiện tại và các câu đã ghim? Không thể hoàn tác.',
  clearAllConfirm: 'Xóa tất cả phiên',
  cancel: 'Giữ lại',
  cleared: (count) => `Đã xóa ${count} câu`,
  undo: 'Hoàn tác',
  saveFailed:
    'Chưa lưu được lịch sử xuống máy. Hãy xuất tệp nếu cần giữ, hoặc xóa bớt phiên trước.',
};

export const EN_HISTORY_MESSAGES: HistoryMessages = {
  title: 'Past sessions',
  openLabel: 'View past sessions',
  openCount: (count) => `View past sessions (${count})`,
  backToLive: 'Back to current session',
  backToList: 'All past sessions',
  emptyTitle: 'No past sessions yet',
  emptyDesc: 'When you move to another video, the previous transcript is kept here.',
  untitled: 'Untitled video',
  clearAll: 'Delete all',
  clearAllWarning:
    'Delete every session, including the current one and saved lines? This cannot be undone.',
  clearAllConfirm: 'Delete all sessions',
  cancel: 'Keep them',
  cleared: (count) => (count === 1 ? 'Deleted 1 line' : `Deleted ${count} lines`),
  undo: 'Undo',
  saveFailed:
    'History could not be saved on this device. Export it if you need it, or delete past sessions.',
};
