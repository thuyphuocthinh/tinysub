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

const HTML_ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Tệp tự đứng một mình: không script, không tải phông chữ hay hình từ mạng. */
const CONTENT_POLICY = "default-src 'none'; style-src 'unsafe-inline'";
const STYLES = `
body { margin: 0 auto; max-width: 960px; padding: 32px 24px; background: #fff; color: #18181b;
  font: 16px/1.55 system-ui, "Segoe UI", sans-serif; }
h1 { margin: 0; font-size: 22px; line-height: 1.3; }
p { margin: 6px 0 20px; color: #52525b; font-size: 14px; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th { padding: 8px 12px; border-bottom: 2px solid #0f766e; text-align: left; font-size: 13px; color: #0f766e; }
td { padding: 10px 12px; border-bottom: 1px solid #e4e4e7; vertical-align: top; overflow-wrap: anywhere; }
th:first-child { width: 84px; }
td:first-child { color: #52525b; font-size: 13px; line-height: 1.9; font-variant-numeric: tabular-nums; }
tr { break-inside: avoid; }
.pinned { background: #ecfdf5; }
.star { color: #0f766e; }
@media (max-width: 560px) { body { padding: 20px 12px; } td, th { padding: 8px 6px; } th:first-child { width: 58px; } }
@media print { body { max-width: none; padding: 0; font-size: 12pt; } .pinned { print-color-adjust: exact; } }
`;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char] ?? char);
}

function buildRow(cue: TranscriptCue, pinnedLabel: string): string {
  const star = `<span class="star" role="img" aria-label="${escapeHtml(pinnedLabel)}">★</span> `;
  const time = `${cue.bookmarked ? star : ''}${formatDisplayTimestamp(cue.startSec)}`;
  const cells = [time, escapeHtml(cue.text), escapeHtml(cue.translatedText?.trim() ?? '')];
  const rowClass = cue.bookmarked ? ' class="pinned"' : '';
  return `<tr${rowClass}>${cells.map((cell) => `<td dir="auto">${cell}</td>`).join('')}</tr>`;
}

/** Trang ôn mở được bằng mọi trình duyệt: mỗi câu một hàng, câu gốc và câu dịch nằm cạnh nhau. */
export function exportToStudySheet(
  cues: readonly TranscriptCue[],
  { title, locale, labels }: StudySheetOptions,
): string {
  const heading = escapeHtml(title);
  const headers = [labels.time, labels.original, labels.translation];
  return `<!doctype html>
<html lang="${escapeHtml(locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CONTENT_POLICY}">
<title>${heading}</title>
<style>${STYLES}</style>
</head>
<body>
<h1>${heading}</h1>
<p>${escapeHtml(labels.lineCount)}</p>
<table>
<thead><tr>${headers.map((label) => `<th scope="col">${escapeHtml(label)}</th>`).join('')}</tr></thead>
<tbody>
${sortForExport(cues).map((cue) => buildRow(cue, labels.pinned)).join('\n')}
</tbody>
</table>
</body>
</html>
`;
}
