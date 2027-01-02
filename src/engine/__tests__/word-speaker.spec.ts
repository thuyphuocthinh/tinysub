import { describe, expect, it } from 'vitest';
import { pickLocalVoice } from '../word-speaker';

const voice = (voiceURI: string, lang: string, localService: boolean) => ({ voiceURI, lang, localService });

describe('engine/word-speaker', () => {
  it('prefers a US voice on this device and never picks an online one', () => {
    const online = voice('online', 'en-US', false);
    const british = voice('british', 'en-GB', true);
    const american = voice('american', 'en-US', true);
    expect(pickLocalVoice([online, british, american], 'en')).toBe(american);
    expect(pickLocalVoice([online, british], 'en')).toBe(british);
    expect(pickLocalVoice([online, voice('vi', 'vi-VN', true)], 'en')).toBeNull();
  });

  it('never reads Japanese with an English or an online voice', () => {
    const others = [voice('us', 'en-US', true), voice('google', 'ja-JP', false)];
    const haruka = voice('haruka', 'ja_JP', true);
    expect(pickLocalVoice(others, 'ja')).toBeNull();
    expect(pickLocalVoice([...others, haruka], 'ja')).toBe(haruka);
  });
});
