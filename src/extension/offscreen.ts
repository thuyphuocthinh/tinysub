import type { PackRequest, RuntimeMessage, TranslationState } from '../domain/tinyasr.types';
import { prefetchCommonPack, prepareTranslationPack } from '../engine/translator.service';
import { OffscreenSubtitleRunner } from './offscreen-runner';
import { watchPractice } from './practice-session';

const runner = new OffscreenSubtitleRunner();
watchPractice((practising) => runner.setPractising(practising));

/** Tải ở đây vì Popup đóng là Chrome bỏ dở; tin nhắn mang theo cú bấm của người dùng nên được phép tải. */
async function preparePack(request: PackRequest): Promise<TranslationState> {
  const { source, translateTo, translationMode } = request;
  if (source) return prepareTranslationPack(source, translateTo, { mode: translationMode });
  await prefetchCommonPack(translateTo);
  return 'off';
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (!message || message.target !== 'offscreen') return false;
  switch (message.type) {
    case 'OFFSCREEN_TRANSLATE_TEXT':
      void runner.translateText(message.text).then((translated) => sendResponse({ translated }));
      return true;
    case 'OFFSCREEN_PREPARE_PACK':
      void preparePack(message).then((state) => sendResponse({ state }));
      return true;
    case 'OFFSCREEN_START':
      void runner.start(message);
      break;
    case 'OFFSCREEN_SET_LANGUAGE':
      void runner.setLanguage(message.lang);
      break;
    case 'OFFSCREEN_SET_TRANSLATION':
      runner.setTranslationConfig(message.translateTo, message.translationMode);
      break;
    case 'OFFSCREEN_NEW_VIDEO':
      runner.startNewVideo();
      break;
    case 'OFFSCREEN_STOP':
      runner.stop();
      break;
  }
  sendResponse({ ok: true });
  return false;
});
