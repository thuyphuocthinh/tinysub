import { describe, expect, it } from 'vitest';
import { mergeCommittedCue, setCueTranslation } from '../cue-builder';
import { detectDefaultLocale, getMessages, resolveLocale } from '../i18n';
import { exportToMarkdown, exportToSrt, exportToVtt } from '../subtitle-exporter';
import type { TranscriptCue } from '../tinyasr.types';
import {
  buildOverlayTranslationSource,
  LID_CANDIDATES_CSV,
  resolveEffectiveDisplayMode,
  resolveOverlayVisibility,
  resolveSubtitleDisplayMode,
  resolveSupportedLidLanguage,
  resolveTranslateTo,
  resolveTranslationMode,
  resolveTranslationPair,
  toTranslatorBcp47,
} from '../translation-policy';

describe('domain/translation-policy & bilingual export', () => {
  it('normalizes BCP-47 language codes and skips redundant pairs (TC-01)', () => {
    expect(toTranslatorBcp47('zh-Hans')).toBe('zh');
    expect(toTranslatorBcp47('vi')).toBe('vi');

    expect(resolveTranslationPair('en', 'off')).toBeNull();
    expect(resolveTranslationPair(null, 'vi')).toBeNull();
    expect(resolveTranslationPair('vi', 'vi')).toBeNull();
    expect(resolveTranslationPair('zh-Hans', 'vi')).toEqual({
      sourceLanguage: 'zh',
      targetLanguage: 'vi',
    });
  });

  it('resolves translation mode safely with ai default (TC-M1)', () => {
    expect(resolveTranslationMode('fast')).toBe('fast');
    expect(resolveTranslationMode('ai')).toBe('ai');
    expect(resolveTranslationMode(undefined)).toBe('fast');
    expect(resolveTranslationMode('unknown')).toBe('fast');
  });

  it('resolves subtitle display modes and overlay visibility across all 4 states (TC-V1..TC-V5)', () => {
    expect(resolveSubtitleDisplayMode('both')).toBe('both');
    expect(resolveSubtitleDisplayMode('original')).toBe('original');
    expect(resolveSubtitleDisplayMode('translated')).toBe('translated');
    expect(resolveSubtitleDisplayMode('hidden')).toBe('hidden');
    expect(resolveSubtitleDisplayMode(undefined)).toBe('both');
    expect(resolveSubtitleDisplayMode('legacy')).toBe('both');

    expect(resolveEffectiveDisplayMode('translated', 'off')).toBe('original');
    expect(resolveEffectiveDisplayMode('both', 'off')).toBe('original');
    expect(resolveEffectiveDisplayMode('hidden', 'off')).toBe('hidden');
    expect(resolveEffectiveDisplayMode('translated', 'vi')).toBe('translated');

    expect(resolveOverlayVisibility('both', true, true)).toEqual({
      hideBox: false,
      showOriginal: true,
      showTranslated: true,
      bilingual: true,
    });
    expect(resolveOverlayVisibility('original', true, true)).toEqual({
      hideBox: false,
      showOriginal: true,
      showTranslated: false,
      bilingual: false,
    });
    expect(resolveOverlayVisibility('translated', true, true)).toEqual({
      hideBox: false,
      showOriginal: false,
      showTranslated: true,
      bilingual: false,
    });
    expect(resolveOverlayVisibility('translated', true, false)).toEqual({
      hideBox: true,
      showOriginal: false,
      showTranslated: false,
      bilingual: false,
    });
    expect(resolveOverlayVisibility('hidden', true, true)).toEqual({
      hideBox: true,
      showOriginal: false,
      showTranslated: false,
      bilingual: false,
    });
  });

  it('resolves supported TinyLID codes including subtags and rejects unknowns (TC-02)', () => {
    expect(LID_CANDIDATES_CSV).toContain('en');
    expect(LID_CANDIDATES_CSV).toContain('vi');
    expect(LID_CANDIDATES_CSV.split(',')).toContain('zh');
    expect(LID_CANDIDATES_CSV).not.toContain('zh-Hans');
    expect(resolveSupportedLidLanguage('vi')).toBe('vi');
    expect(resolveSupportedLidLanguage('en-US')).toBe('en');
    expect(resolveSupportedLidLanguage('zh-TW')).toBe('zh-Hans');
    expect(resolveSupportedLidLanguage('sw')).toBeNull();
    expect(resolveSupportedLidLanguage('')).toBeNull();
  });

  it('merges bilingual cue translations and formats bilingual SRT/VTT/MD cleanly (TC-03)', () => {
    let cues = mergeCommittedCue([], {
      text: 'Hello everyone',
      translatedText: 'Xin chào mọi người',
      startSec: 2,
      endSec: 4,
      seekable: true,
      createdAt: 100,
    });
    cues = mergeCommittedCue(cues, {
      text: 'welcome back.',
      translatedText: 'chào mừng trở lại.',
      startSec: 4.5,
      endSec: 6.5,
      seekable: true,
      createdAt: 200,
    });
    expect(cues).toHaveLength(1);
    expect(cues[0]?.translatedText).toBe('Xin chào mọi người chào mừng trở lại.');

    const singleCue: TranscriptCue = {
      id: 'b1',
      text: 'Welcome to the session.',
      translatedText: 'Chào mừng đến buổi học.',
      startSec: 10,
      endSec: 14,
      seekable: true,
      bookmarked: true,
      createdAt: 300,
    };
    const updated = setCueTranslation([singleCue], 'b1', 'Chào mừng bạn đến buổi học.');
    expect(updated[0]?.translatedText).toBe('Chào mừng bạn đến buổi học.');

    const srt = exportToSrt(updated);
    expect(srt).toContain('Welcome to the session.\nChào mừng bạn đến buổi học.');
    const monoSrt = exportToSrt(updated, { includeTranslation: false });
    expect(monoSrt).not.toContain('Chào mừng');

    const vtt = exportToVtt(updated);
    expect(vtt).toContain('Welcome to the session.\nChào mừng bạn đến buổi học.');

    const md = exportToMarkdown(updated, { title: 'Demo' });
    expect(md).toContain(
      '- **[00:10]** ★ Welcome to the session.\n  > Chào mừng bạn đến buổi học.',
    );
  });

  it('uses committedLine only for overlay translation source to avoid homophone slips', () => {
    expect(buildOverlayTranslationSource('')).toBe('');
    expect(buildOverlayTranslationSource('  We are starting now.  ')).toBe('We are starting now.');
  });

  it('resolves VI and EN UI locales and returns complete message tables', () => {
    expect(detectDefaultLocale('vi-VN')).toBe('vi');
    expect(detectDefaultLocale('en-US')).toBe('en');
    expect(detectDefaultLocale('ja-JP')).toBe('en');
    expect(resolveLocale('vi')).toBe('vi');
    expect(resolveLocale('en')).toBe('en');

    const vi = getMessages('vi');
    const en = getMessages('en');
    expect(vi.popup.startButton).not.toBe(en.popup.startButton);
    expect(vi.popup.translationModeFast).toBe('Nhanh & Nhẹ');
    expect(en.popup.translationModeFast).toBe('Fast & Light');
    expect(vi.popup.displayModeTranslated).toBe('Chỉ dịch');
    expect(en.popup.displayModeTranslated).toBe('Trans.');
    expect(vi.overlay.jumpedTo('01:20')).toBe('Tua tới 01:20');
    expect(en.overlay.jumpedTo('01:20')).toBe('Jumped to 01:20');
    expect(en.sidepanel.tabBookmarks(3)).toBe('Saved (3)');
  });

  it('translates into the app language for new users and never changes a saved choice', () => {
    expect(resolveTranslateTo(undefined, 'vi')).toBe('vi');
    expect(resolveTranslateTo({ translateTo: 'off' }, 'vi')).toBe('off');
    expect(resolveTranslateTo({ translateTo: 'ja' }, 'vi')).toBe('ja');
    expect(resolveTranslateTo({ locale: 'vi' }, 'vi')).toBe('off');
  });
});
