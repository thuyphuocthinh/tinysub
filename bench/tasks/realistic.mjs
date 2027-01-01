/** Ba mục đo gần với video thật: video YouTube, âm thanh khó, và bản dịch lúc đang phát. */
import fs from 'node:fs';
import path from 'node:path';
import { addBackground, makeConversations } from '../lib/conditions.mjs';
import { loadBackgrounds } from '../lib/musan.mjs';
import { loadPassages } from '../lib/yodas.mjs';
import { measureHardAudio, measureVideos } from './hard-audio.mjs';
import { joinForLive, measureLiveTranslation } from './live-translation.mjs';

const MUSIC_SNR_DB = 10;
const NOISE_SNR_DB = 5;
const SPEAKERS = 4;
const TURN_GAP_SEC = 0.2;
const LIVE_LANGUAGES = ['en', 'ja', 'ko', 'zh-Hans'];
const LIVE_SENTENCES = 10;

const toBuffer = ({ buffer, byteOffset, byteLength }) => Buffer.from(buffer, byteOffset, byteLength);
const joinBytes = (clips) => Buffer.concat(clips.map(({ samples }) => toBuffer(samples)));

/** `files`: các tệp âm thanh mà trang đo đọc được. Từng câu nghe được giữ trong cache để đọc lại khi cần. */
export function createRealisticTasks({ page, clipsByLang, files, workers, cacheDir, videosFile }) {
  const keepDetails = (name, details) => fs.writeFileSync(path.join(cacheDir, `${name}.json`), JSON.stringify(details, null, 1));
  return {
    video: async () => {
      const passagesByLang = {};
      for (const [lang, passages] of Object.entries(JSON.parse(fs.readFileSync(videosFile, 'utf8')))) {
        passagesByLang[lang] = await loadPassages(lang, passages, path.join(cacheDir, 'yodas'));
        files.set(`/clips/video-${lang}.f32`, joinBytes(passagesByLang[lang]));
      }
      const { scores, details } = await measureVideos({ page, passagesByLang, workers });
      keepDetails('video', details);
      return scores;
    },
    'hard-audio': async () => {
      const { music, noise } = await loadBackgrounds(path.join(cacheDir, 'musan'));
      const sets = Object.entries(clipsByLang).flatMap(([lang, original]) => {
        const clips = original.map((clip) => ({ ...clip, sentences: [[clip.text, clip.normalized]] }));
        return [
          { lang, kind: 'music', clips: addBackground(clips, music, MUSIC_SNR_DB) },
          { lang, kind: 'noise', clips: addBackground(clips, noise, NOISE_SNR_DB) },
          { lang, kind: 'conversation', clips: makeConversations(clips, { size: SPEAKERS, gapSec: TURN_GAP_SEC }) },
        ];
      });
      for (const { lang, kind, clips } of sets) files.set(`/clips/${kind}-${lang}.f32`, joinBytes(clips));
      return measureHardAudio({ page, sets, workers });
    },
    'live-translation': async () => {
      const chosen = Object.fromEntries(LIVE_LANGUAGES.map((lang) => [lang, clipsByLang[lang].slice(0, LIVE_SENTENCES)]));
      for (const lang of LIVE_LANGUAGES) files.set(`/live/${lang}.f32`, toBuffer(joinForLive(chosen[lang]).samples));
      const { scores, details } = await measureLiveTranslation({ page, clipsByLang: chosen });
      keepDetails('live-translation', details);
      return scores;
    },
  };
}
