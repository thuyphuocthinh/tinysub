import { buildPrintableSheet, escapeHtml } from './printable-sheet';
import { formatDisplayTimestamp, sortForExport } from './subtitle-exporter';
import type { TranscriptCue } from './tinyasr.types';

export interface StudySheetLabels {
  readonly time: string;
  readonly original: string;
  readonly translation: string;
  readonly pinned: string;
  readonly lineCount: string;
}

export interface StudySheetOptions {
  readonly title: string;
  readonly locale: string;
  readonly labels: StudySheetLabels;
}

const STYLES = `
th:first-child { width: 84px; }
td:first-child { color: #52525b; font-size: 13px; line-height: 1.9; font-variant-numeric: tabular-nums; }
.pinned { background: #ecfdf5; }
.star { color: #0f766e; }
@media (max-width: 560px) { th:first-child { width: 58px; } }
@media print { .pinned { print-color-adjust: exact; } }
`;

function buildRow(cue: TranscriptCue, pinnedLabel: string): string {
  const star = `<span class="star" role="img" aria-label="${escapeHtml(pinnedLabel)}">★</span> `;
  const time = `${cue.bookmarked ? star : ''}${formatDisplayTimestamp(cue.startSec)}`;
  const cells = [time, escapeHtml(cue.text), escapeHtml(cue.translatedText?.trim() ?? '')];
  const rowClass = cue.bookmarked ? ' class="pinned"' : '';
  return `<tr${rowClass}>${cells.map((cell) => `<td dir="auto">${cell}</td>`).join('')}</tr>`;
}

/** Trang ôn: mỗi câu một hàng, câu gốc và câu dịch nằm cạnh nhau. */
export function exportToStudySheet(
  cues: readonly TranscriptCue[],
  { title, locale, labels }: StudySheetOptions,
): string {
  return buildPrintableSheet({
    title,
    locale,
    summary: labels.lineCount,
    columns: [labels.time, labels.original, labels.translation],
    rows: sortForExport(cues).map((cue) => buildRow(cue, labels.pinned)),
    styles: STYLES,
  });
}
