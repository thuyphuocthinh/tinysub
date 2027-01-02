export interface PracticeMessages {
  readonly start: string;
  readonly title: string;
  readonly linePlaying: string;
  readonly opening: string;
  readonly recording: string;
  readonly voicePlaying: string;
  readonly record: string;
  readonly recordAgain: string;
  readonly stopRecording: string;
  readonly playLine: string;
  readonly playVoice: string;
  readonly micReady: string;
  readonly silent: string;
  readonly hear: string;
  readonly hearing: string;
  readonly heardTitle: string;
  readonly heardNothing: string;
  readonly heardNote: string;
  readonly heardFailed: string;
  readonly leave: string;
  readonly replaying: (time: string) => string;
  readonly continueFrom: (time: string) => string;
  readonly previous: string;
  readonly next: string;
  readonly speed: string;
  readonly part: string;
  readonly wholeLine: string;
  readonly showTranslation: string;
  readonly hideTranslation: string;
  readonly micDenied: string;
  readonly micNotKept: string;
  readonly micMissing: string;
  readonly micFailed: string;
  readonly micPageTitle: string;
  readonly micPageWhy: string;
  readonly micPageKept: string;
  readonly micPageChoose: string;
  readonly micPageAllow: string;
  readonly micPageDone: string;
  readonly micPageDenied: string;
  readonly unavailable: string;
  readonly dismiss: string;
}

export const VI_PRACTICE_MESSAGES: PracticeMessages = {
  start: 'Luyện nói',
  title: 'Luyện nói',
  linePlaying: 'Đang phát câu gốc',
  opening: 'Đang mở micro',
  recording: 'Đang thu, bạn nói đi',
  voicePlaying: 'Đang phát giọng bạn',
  record: 'Thu âm',
  recordAgain: 'Thu lại',
  stopRecording: 'Dừng thu',
  playLine: 'Nghe câu gốc',
  playVoice: 'Nghe giọng mình',
  micReady: 'Micro đã sẵn sàng. Bấm Thu âm rồi nói theo câu trên.',
  silent: 'Chưa nghe thấy giọng bạn. Hãy lại gần micro hơn rồi thu lại.',
  hear: 'Xem máy nghe được gì',
  hearing: 'Máy đang nghe…',
  heardTitle: 'Máy nghe được',
  heardNothing: 'Máy chưa nghe ra chữ nào.',
  heardNote: 'Chỉ để tham khảo: bạn nói đúng thì máy vẫn có lúc nghe nhầm.',
  heardFailed: 'Máy chưa nghe được bản thu này. Hãy thử lại.',
  leave: 'Thoát',
  replaying: (time) => `Đang nghe lại câu ở ${time}`,
  continueFrom: (time) => `Tiếp tục từ ${time}`,
  previous: 'Câu trước',
  next: 'Câu sau',
  speed: 'Tốc độ',
  part: 'Đoạn',
  wholeLine: 'Cả câu',
  showTranslation: 'Hiện bản dịch',
  hideTranslation: 'Ẩn bản dịch',
  micDenied: 'Chrome hoặc máy tính đang chặn micro nên chưa thu âm được. Bạn vẫn nghe lại câu gốc được.',
  micNotKept:
    'Chrome chưa nhớ quyền micro. Bấm Thu âm lần nữa, rồi chọn “Cho phép mỗi khi truy cập trang web”, đừng chọn “Cho phép lần này”.',
  micMissing: 'Không tìm thấy micro. Hãy cắm micro rồi bấm Thu âm lại.',
  micFailed: 'Không mở được micro, có thể ứng dụng khác đang dùng. Hãy thử lại.',
  micPageTitle: 'Cho TinySub dùng micro?',
  micPageWhy: 'Micro chỉ bật từ lúc bạn bấm Thu âm tới lúc bấm Dừng, để bạn nghe lại giọng mình và tự so với câu trong video.',
  micPageKept:
    'Giọng của bạn chỉ nằm tạm trong máy, không lưu thành tệp và không gửi đi đâu. Sang câu khác là bản thu bị xóa.',
  micPageChoose:
    'Khi Chrome hỏi, hãy chọn “Cho phép mỗi khi truy cập trang web”. Nếu chọn “Cho phép lần này”, lần sau sẽ phải hỏi lại.',
  micPageAllow: 'Cho phép micro',
  micPageDone: 'Xong rồi. Đang quay lại video…',
  micPageDenied:
    'Chrome đang chặn micro của TinySub. Bấm biểu tượng bên trái địa chỉ trang, cho phép micro, rồi bấm nút dưới đây.',
  unavailable:
    'Chưa điều khiển được video trên trang này. Hãy bấm phát video một lần rồi thử lại.',
  dismiss: 'Đóng',
};

export const EN_PRACTICE_MESSAGES: PracticeMessages = {
  start: 'Practice',
  title: 'Speaking practice',
  linePlaying: 'Playing the line',
  opening: 'Opening microphone',
  recording: 'Recording, speak now',
  voicePlaying: 'Playing your voice',
  record: 'Record',
  recordAgain: 'Record again',
  stopRecording: 'Stop recording',
  playLine: 'Hear the line',
  playVoice: 'Hear my voice',
  micReady: 'The microphone is ready. Press Record, then say the line above.',
  silent: 'Your voice was not heard. Move closer to the microphone and record again.',
  hear: 'See what the app heard',
  hearing: 'Listening…',
  heardTitle: 'The app heard',
  heardNothing: 'No words were recognised.',
  heardNote: 'For reference only: the app can mishear you even when you say it right.',
  heardFailed: 'The app could not read this recording. Try again.',
  leave: 'Exit',
  replaying: (time) => `Replaying the line at ${time}`,
  continueFrom: (time) => `Continue from ${time}`,
  previous: 'Previous line',
  next: 'Next line',
  speed: 'Speed',
  part: 'Part',
  wholeLine: 'Whole line',
  showTranslation: 'Show translation',
  hideTranslation: 'Hide translation',
  micDenied: 'Chrome or your computer is blocking the microphone, so recording is not available. You can still hear the line.',
  micNotKept:
    'Chrome did not remember the microphone permission. Press Record again and choose “Allow while visiting the site”, not “Allow this time”.',
  micMissing: 'No microphone was found. Plug one in, then press Record again.',
  micFailed: 'The microphone could not be opened. Another app may be using it. Try again.',
  micPageTitle: 'Let TinySub use your microphone?',
  micPageWhy: 'It is on only from Record to Stop, so you can hear yourself and compare with the line in the video.',
  micPageKept:
    'Your voice stays in memory on this device. It is never saved or sent, and it is erased when you move to another line.',
  micPageChoose:
    'When Chrome asks, choose “Allow while visiting the site”. With “Allow this time”, you will be asked again next time.',
  micPageAllow: 'Allow microphone',
  micPageDone: 'Done. Returning to the video…',
  micPageDenied:
    'Chrome is blocking the microphone for TinySub. Click the icon left of the page address, allow the microphone, then press the button below.',
  unavailable: 'The video on this page could not be controlled. Press play on it once, then try again.',
  dismiss: 'Close',
};
