export interface HistoryMessages {
  readonly title: string;
  readonly openCount: (count: number) => string;
  readonly savedCount: (count: number) => string;
  readonly backToList: string;
  readonly searchPlaceholder: string;
  readonly foundCount: (count: number) => string;
  readonly matchCount: (count: number) => string;
  readonly showAllLines: string;
  readonly emptyTitle: string;
  readonly emptyDesc: string;
  readonly untitled: string;
  readonly clearAll: string;
  readonly clearAllWarning: string;
  readonly clearAllConfirm: string;
  readonly cancel: string;
  readonly deleteSession: (title: string) => string;
  readonly cleared: (count: number) => string;
  readonly sessionDeleted: string;
  readonly undo: string;
  readonly saveFailed: string;
  readonly reopenVideo: string;
  readonly reopenHint: string;
  readonly studySheet: string;
  readonly studySheetHint: string;
  readonly columnTime: string;
  readonly columnOriginal: string;
  readonly columnTranslation: string;
  readonly pinnedLine: string;
}

export const VI_HISTORY_MESSAGES: HistoryMessages = {
  title: 'Phiên trước',
  openCount: (count) => `Xem phiên trước (${count})`,
  savedCount: (count) => `${count} phiên lưu trên máy này`,
  backToList: 'Tất cả phiên trước',
  searchPlaceholder: 'Tìm trong các phiên trước…',
  foundCount: (count) => `Tìm thấy trong ${count} phiên`,
  matchCount: (count) => `${count} câu khớp`,
  showAllLines: 'Xem tất cả câu',
  emptyTitle: 'Chưa có phiên nào trước đó',
  emptyDesc: 'Khi bạn chuyển sang video khác, phụ đề của video cũ sẽ được cất ở đây.',
  untitled: 'Video không có tiêu đề',
  clearAll: 'Xóa tất cả',
  clearAllWarning:
    'Xóa mọi phiên, gồm cả phiên hiện tại và các câu đã ghim? Không thể hoàn tác.',
  clearAllConfirm: 'Xóa tất cả phiên',
  cancel: 'Giữ lại',
  deleteSession: (title) => `Xóa phiên: ${title}`,
  cleared: (count) => `Đã xóa ${count} câu`,
  sessionDeleted: 'Đã xóa phiên',
  undo: 'Hoàn tác',
  saveFailed:
    'Chưa lưu được lịch sử xuống máy. Hãy xuất tệp nếu cần giữ, hoặc xóa bớt phiên trước.',
  reopenVideo: 'Mở lại video',
  reopenHint: 'Bật phụ đề lại trên video đó để bấm câu là nghe lại.',
  studySheet: 'Tải trang ôn',
  studySheetHint: 'Câu gốc và bản dịch nằm cạnh nhau, mở bằng trình duyệt và in được',
  columnTime: 'Mốc giờ',
  columnOriginal: 'Câu gốc',
  columnTranslation: 'Bản dịch',
  pinnedLine: 'Câu đã ghim',
};

export const EN_HISTORY_MESSAGES: HistoryMessages = {
  title: 'Past sessions',
  openCount: (count) => `View past sessions (${count})`,
  savedCount: (count) => `${count} ${count === 1 ? 'session' : 'sessions'} on this device`,
  backToList: 'All past sessions',
  searchPlaceholder: 'Search past sessions…',
  foundCount: (count) => `Found in ${count} ${count === 1 ? 'session' : 'sessions'}`,
  matchCount: (count) => `${count} matching ${count === 1 ? 'line' : 'lines'}`,
  showAllLines: 'Show all lines',
  emptyTitle: 'No past sessions yet',
  emptyDesc: 'When you move to another video, the previous transcript is kept here.',
  untitled: 'Untitled video',
  clearAll: 'Delete all',
  clearAllWarning:
    'Delete every session, including the current one and saved lines? This cannot be undone.',
  clearAllConfirm: 'Delete all sessions',
  cancel: 'Keep them',
  deleteSession: (title) => `Delete session: ${title}`,
  cleared: (count) => (count === 1 ? 'Deleted 1 line' : `Deleted ${count} lines`),
  sessionDeleted: 'Session deleted',
  undo: 'Undo',
  saveFailed:
    'History could not be saved on this device. Export it if you need it, or delete past sessions.',
  reopenVideo: 'Reopen video',
  reopenHint: 'Turn subtitles on again there to click a line and replay it.',
  studySheet: 'Download study sheet',
  studySheetHint: 'Original and translation side by side. Opens in any browser and prints well',
  columnTime: 'Time',
  columnOriginal: 'Original',
  columnTranslation: 'Translation',
  pinnedLine: 'Saved line',
};
