/** Khung chung cho các trang tải về: mở bằng mọi trình duyệt, in được, không cần mạng. */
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
tr { break-inside: avoid; }
@media (max-width: 560px) { body { padding: 20px 12px; } td, th { padding: 8px 6px; } }
@media print { body { max-width: none; padding: 0; font-size: 12pt; } }
`;

export interface PrintableSheet {
  readonly title: string;
  readonly locale: string;
  readonly summary: string;
  readonly columns: readonly string[];
  /** Mỗi hàng là HTML đã được escape sẵn. */
  readonly rows: readonly string[];
  readonly styles: string;
  readonly note?: string;
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char] ?? char);
}

export function buildPrintableSheet({ title, locale, summary, columns, rows, styles, note }: PrintableSheet): string {
  const heading = escapeHtml(title);
  return `<!doctype html>
<html lang="${escapeHtml(locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CONTENT_POLICY}">
<title>${heading}</title>
<style>${STYLES}${styles}</style>
</head>
<body>
<h1>${heading}</h1>
<p>${escapeHtml(summary)}</p>
<table>
<thead><tr>${columns.map((label) => `<th scope="col">${escapeHtml(label)}</th>`).join('')}</tr></thead>
<tbody>
${rows.join('\n')}
</tbody>
</table>
${note ? `<p class="note">${escapeHtml(note)}</p>\n` : ''}</body>
</html>
`;
}
