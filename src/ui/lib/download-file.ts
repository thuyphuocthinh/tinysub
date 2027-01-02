export function buildFilename(title: string, ext: 'srt' | 'vtt' | 'md' | 'html' | 'csv' | 'txt'): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u1ef9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const base = slug || 'tinysub-transcript';
  return `${base}.${ext}`;
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
