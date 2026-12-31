import type { TranscriptCue } from './tinyasr.types';

const DEFAULT_MAX_CHARS_PER_LINE = 42;
const DEFAULT_MAX_LINES_PER_CUE = 2;
const MIN_CUE_DURATION_SEC = 0.5;

export interface FormattedCueSegment {
  readonly startSec: number;
  readonly endSec: number;
  readonly lines: readonly string[];
}

export interface MarkdownExportOptions {
  readonly title?: string;
  readonly bookmarksOnly?: boolean;
}

function clampSeconds(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) return 0;
  return seconds;
}

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatDisplayTimestamp(seconds: number): string {
  const totalSec = Math.floor(clampSeconds(seconds));
  const hours = Math.floor(totalSec / 3_600);
  const minutes = Math.floor((totalSec % 3_600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}:${padTwo(minutes)}:${padTwo(secs)}`;
  return `${padTwo(minutes)}:${padTwo(secs)}`;
}

function formatCueTimestamp(seconds: number, msSeparator: ',' | '.'): string {
  const totalMs = Math.round(clampSeconds(seconds) * 1_000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1_000);
  const ms = totalMs % 1_000;
  return `${padTwo(hours)}:${padTwo(minutes)}:${padTwo(secs)}${msSeparator}${String(ms).padStart(3, '0')}`;
}

export function formatSrtTimestamp(seconds: number): string {
  return formatCueTimestamp(seconds, ',');
}

export function formatVttTimestamp(seconds: number): string {
  return formatCueTimestamp(seconds, '.');
}

function pushWordToLines(lines: string[], word: string, maxChars: number): void {
  const current = lines[lines.length - 1];
  if (current !== undefined && current.length + 1 + word.length <= maxChars) {
    lines[lines.length - 1] = `${current} ${word}`;
    return;
  }
  if (word.length <= maxChars) {
    lines.push(word);
    return;
  }
  for (let offset = 0; offset < word.length; offset += maxChars) {
    lines.push(word.slice(offset, offset + maxChars));
  }
}

export function wrapSubtitleLines(
  text: string,
  maxCharsPerLine = DEFAULT_MAX_CHARS_PER_LINE,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const limit = Math.max(8, maxCharsPerLine);
  const lines: string[] = [];
  for (const word of words) {
    pushWordToLines(lines, word, limit);
  }
  return lines;
}

export function splitCueForSubtitleFormat(
  cue: TranscriptCue,
  maxCharsPerLine = DEFAULT_MAX_CHARS_PER_LINE,
  maxLines = DEFAULT_MAX_LINES_PER_CUE,
): readonly FormattedCueSegment[] {
  const allLines = wrapSubtitleLines(cue.text, maxCharsPerLine);
  if (allLines.length === 0) return [];

  const startSec = clampSeconds(cue.startSec);
  const endSec = Math.max(startSec + MIN_CUE_DURATION_SEC, clampSeconds(cue.endSec));
  const groups: string[][] = [];
  for (let index = 0; index < allLines.length; index += maxLines) {
    groups.push(allLines.slice(index, index + maxLines));
  }

  if (groups.length === 1) {
    return [{ startSec, endSec, lines: groups[0] ?? [] }];
  }

  const weights = groups.map((group) => Math.max(1, group.join(' ').length));
  const totalWeight = weights.reduce((acc, value) => acc + value, 0);
  const totalDuration = endSec - startSec;

  const segments: FormattedCueSegment[] = [];
  let cursor = startSec;
  for (let idx = 0; idx < groups.length; idx++) {
    const group = groups[idx] ?? [];
    const weight = weights[idx] ?? 1;
    const isLast = idx === groups.length - 1;
    const nextCursor = isLast ? endSec : cursor + (totalDuration * weight) / totalWeight;
    segments.push({ startSec: cursor, endSec: nextCursor, lines: group });
    cursor = nextCursor;
  }
  return segments;
}

function collectExportSegments(cues: readonly TranscriptCue[]): FormattedCueSegment[] {
  const segments: FormattedCueSegment[] = [];
  for (const cue of cues) {
    segments.push(...splitCueForSubtitleFormat(cue));
  }
  return segments;
}

export function exportToSrt(cues: readonly TranscriptCue[]): string {
  const segments = collectExportSegments(cues);
  return segments
    .map((segment, index) => {
      const range = `${formatSrtTimestamp(segment.startSec)} --> ${formatSrtTimestamp(segment.endSec)}`;
      return `${index + 1}\n${range}\n${segment.lines.join('\n')}`;
    })
    .join('\n\n');
}

export function exportToVtt(cues: readonly TranscriptCue[]): string {
  const segments = collectExportSegments(cues);
  if (segments.length === 0) return 'WEBVTT\n';
  const blocks = segments.map((segment) => {
    const range = `${formatVttTimestamp(segment.startSec)} --> ${formatVttTimestamp(segment.endSec)}`;
    return `${range}\n${segment.lines.join('\n')}`;
  });
  return `WEBVTT\n\n${blocks.join('\n\n')}`;
}

export function exportToMarkdown(
  cues: readonly TranscriptCue[],
  options: MarkdownExportOptions = {},
): string {
  const filtered = options.bookmarksOnly ? cues.filter((cue) => cue.bookmarked) : cues;
  const heading = options.title?.trim() ? `# ${options.title.trim()}\n\n` : '';
  if (filtered.length === 0) return heading.trimEnd();

  const lines = filtered.map((cue) => {
    const stamp = formatDisplayTimestamp(cue.startSec);
    if (cue.bookmarked) return `- **[${stamp}]** ★ ${cue.text}`;
    return `- [${stamp}] ${cue.text}`;
  });
  return `${heading}${lines.join('\n')}`;
}
