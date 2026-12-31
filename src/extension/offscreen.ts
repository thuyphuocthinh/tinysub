import type { RuntimeMessage } from '../domain/tinyasr.types';
import { OffscreenSubtitleRunner } from './offscreen-runner';

const runner = new OffscreenSubtitleRunner();

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (!message || message.target !== 'offscreen') return false;
  switch (message.type) {
    case 'OFFSCREEN_TRANSLATE_TEXT':
      void runner.translateText(message.text).then((translated) => sendResponse({ translated }));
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
    case 'OFFSCREEN_STOP':
      runner.stop();
      break;
  }
  sendResponse({ ok: true });
  return false;
});
