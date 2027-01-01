/** Nhạc không lời và tiếng ồn nền từ MUSAN (CC BY 4.0). Nhạc: Airglow, album Memory Bank (CC BY). */
import fs from 'node:fs';
import path from 'node:path';
import { readClips, readTarFiles, request, saveClips } from './download.mjs';
import { print } from './log.mjs';
import { parseWav } from './wav.mjs';

const MUSIC_URL =
  'https://huggingface.co/datasets/EaseZh/musan/resolve/b7c81ac875bd102de0e9104386412c5fa68cd23d/musan.tar.gz';
const NOISE_URL =
  'https://huggingface.co/datasets/FluidInference/musan/resolve/3edcfdf89b56dbe6a395ff29f9c29489e03d1321/noise/free-sound';
const MUSIC = ['music-fma-0001.wav', 'music-fma-0003.wav', 'music-fma-0005.wav'];
const NOISE = ['noise-free-sound-0232.wav', 'noise-free-sound-0840.wav', 'noise-free-sound-0841.wav'];

async function downloadMusic() {
  const tracks = [];
  for await (const { name, data } of readTarFiles(MUSIC_URL)) {
    if (MUSIC.includes(name)) tracks.push({ id: name, samples: parseWav(data) });
    if (tracks.length === MUSIC.length) break;
  }
  return tracks;
}

async function downloadNoise() {
  const tracks = [];
  for (const id of NOISE) {
    const data = Buffer.from(await (await request(`${NOISE_URL}/${id}`)).arrayBuffer());
    tracks.push({ id, samples: parseWav(data) });
  }
  return tracks;
}

async function loadTracks(kind, cacheDir, download) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const base = path.join(cacheDir, kind);
  if (!fs.existsSync(`${base}.json`)) {
    print(`  Tải ${kind === 'music' ? 'nhạc nền' : 'tiếng ồn'}…`);
    saveClips(base, await download());
  }
  return readClips(base).map(({ samples }) => samples);
}

export async function loadBackgrounds(cacheDir) {
  return {
    music: await loadTracks('music', cacheDir, downloadMusic),
    noise: await loadTracks('noise', cacheDir, downloadNoise),
  };
}
