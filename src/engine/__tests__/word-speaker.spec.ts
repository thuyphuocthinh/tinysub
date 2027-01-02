import { describe, expect, it } from 'vitest';
import { pickLocalEnglishVoice } from '../word-speaker';

const voice = (voiceURI: string, lang: string, localService: boolean) => ({ voiceURI, lang, localService });

describe('engine/word-speaker', () => {
  it('prefers a US voice on this device and never picks an online one', () => {
    const online = voice('online', 'en-US', false);
    const british = voice('british', 'en-GB', true);
    const american = voice('american', 'en-US', true);
    expect(pickLocalEnglishVoice([online, british, american])).toBe(american);
    expect(pickLocalEnglishVoice([online, british])).toBe(british);
    expect(pickLocalEnglishVoice([online, voice('vi', 'vi-VN', true)])).toBeNull();
  });
});
