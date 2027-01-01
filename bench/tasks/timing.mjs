/** Mốc thời gian trong lịch sử, đo trên bản build thật: có tua và có tạm dừng. */
import path from 'node:path';
import { withChrome, wait, waitUntil } from '../lib/chrome.mjs';
import { mean, round } from '../lib/metrics.mjs';
import { withServer } from '../lib/server.mjs';
import { encodeWav, joinClips } from '../lib/wav.mjs';

const GAP_SEC = 0.6;
const SKIPPED_CLIP = 2;
const PAUSED_AFTER_CLIP = 3;
const CLIP_COUNT = 5;
const PAUSE_MS = 2_000;
const VIDEO_PAGE = '<!doctype html><title>bench</title><video id="v" src="/speech.wav" style="width:900px;height:500px"></video>';

async function openPopup(chrome, extensionId, url) {
  const { targetInfos } = await chrome.send('Target.getTargets', { filter: [{ type: 'tab' }] });
  const tab = targetInfos.find((item) => item.url === url);
  await chrome.send('Extensions.triggerAction', { id: extensionId, targetId: tab.targetId });
  const popup = await waitUntil(() => chrome.findTarget((item) => item.url.includes('/popup.html')), 10_000);
  return chrome.attach(popup.targetId);
}

async function startSubtitles(popup) {
  await popup.evaluate(`(async () => {
    await Promise.all([chrome.storage.local.clear(), chrome.storage.session.clear()]);
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    void chrome.runtime.sendMessage({ target: 'background', type: 'START_TAB_SUBTITLES', tabId: tab.id, lang: 'en', translateTo: 'off' });
  })()`);
  await waitUntil(async () => {
    const state = await popup.evaluate(`chrome.runtime.sendMessage({ target: 'background', type: 'GET_STATUS' })`);
    if (state.status === 'error') throw new Error(`Không bật được phụ đề: ${state.errorCode}`);
    return state.status === 'listening';
  }, 180_000);
}

async function playThrough(video, spans) {
  const playUntil = (sec) => waitUntil(() => video.evaluate(`v.currentTime >= ${sec} || v.ended`), 90_000, 50);
  await video.evaluate('v.play().then(() => true)');
  await playUntil(spans[SKIPPED_CLIP - 1].endSec + 0.2);
  // Tua ngay khi vừa nói xong: câu đó còn chưa được chốt.
  await video.evaluate(`v.currentTime = ${spans[SKIPPED_CLIP + 1].startSec - 0.4}; true`);
  await playUntil(spans[PAUSED_AFTER_CLIP].endSec + 0.2);
  await video.evaluate('v.pause(); true');
  await wait(PAUSE_MS);
  await video.evaluate('v.play().then(() => true)');
  await playUntil(spans.at(-1).endSec + 0.3);
}

const readCues = (popup) =>
  popup.evaluate(`chrome.storage.session.get('tinysub_session_transcript')
    .then((items) => items.tinysub_session_transcript?.cues ?? [])`);

/** Một câu có thể tách thành nhiều mục: lấy mốc đầu của mục đầu và mốc cuối của mục cuối. */
function compare(cues, span) {
  const inside = cues.filter((cue) => {
    const middle = (cue.startSec + cue.endSec) / 2;
    return middle > span.startSec - GAP_SEC / 2 && middle < span.endSec + GAP_SEC / 2;
  });
  if (inside.length === 0) return null;
  return {
    start: Math.abs(Math.min(...inside.map((cue) => cue.startSec)) - span.startSec),
    end: Math.abs(Math.max(...inside.map((cue) => cue.endSec)) - span.endSec),
  };
}

export async function measureTiming({ root, cacheDir, clips }) {
  const { samples, spans } = joinClips(clips.slice(0, CLIP_COUNT), GAP_SEC);
  const files = new Map([
    ['/video', Buffer.from(VIDEO_PAGE)],
    ['/speech.wav', encodeWav(samples)],
  ]);
  const args = ['--enable-unsafe-extension-debugging', '--autoplay-policy=no-user-gesture-required'];
  const cues = await withServer({ root: path.join(root, 'bench/page'), files }, (origin) =>
    withChrome({ cacheDir, profile: 'extension', args }, async (chrome) => {
      const { id } = await chrome.send('Extensions.loadUnpacked', { path: path.join(root, 'dist') });
      const video = await chrome.open(`${origin}/video`);
      await chrome.send('Target.activateTarget', { targetId: video.targetId });
      const popup = await openPopup(chrome, id, `${origin}/video`);
      await startSubtitles(popup);
      await playThrough(video, spans);
      await waitUntil(async () => compare(await readCues(popup), spans.at(-1)) !== null, 15_000).catch(() => false);
      return readCues(popup);
    }),
  );
  const played = spans.filter((_, index) => index !== SKIPPED_CLIP);
  const errors = played.map((span) => compare(cues, span)).filter((item) => item !== null);
  return {
    linesFound: errors.length,
    linesPlayed: played.length,
    startErrorMeanSec: round(mean(errors.map((item) => item.start)), 2),
    startErrorMaxSec: round(Math.max(0, ...errors.map((item) => item.start)), 2),
    endErrorMeanSec: round(mean(errors.map((item) => item.end)), 2),
  };
}
