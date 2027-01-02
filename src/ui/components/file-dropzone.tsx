import { Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent, type ReactElement } from 'react';
import { cn } from '../lib/cn';

export interface FileDropzoneProps {
  readonly accept: string;
  readonly title: string;
  readonly subtitle: string;
  readonly disabled?: boolean;
  /** Một dòng, dùng khi phía dưới còn nội dung khác. */
  readonly compact?: boolean;
  readonly onFileSelected: (file: File) => void;
}

function DropzoneBody(props: {
  readonly title: string;
  readonly subtitle: string;
  readonly compact: boolean;
}): ReactElement {
  return (
    <>
      {!props.compact && (
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent-ink transition-colors duration-150 group-hover:bg-accent-border/45">
          <Upload className="h-5 w-5" aria-hidden="true" />
        </span>
      )}
      <span className="text-[13px] font-semibold text-ink-primary">{props.title}</span>
      <span className="max-w-[260px] text-[11.5px] leading-relaxed text-ink-muted">
        {props.subtitle}
      </span>
    </>
  );
}

export function FileDropzone({ accept, title, subtitle, disabled = false, compact = false, onFileSelected }: FileDropzoneProps): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (picked) onFileSelected(picked);
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    setDragging(false);
    const dropped = disabled ? undefined : event.dataTransfer.files?.[0];
    if (dropped) onFileSelected(dropped);
  };

  const zoneTone = dragging
    ? 'border-accent-ring bg-accent-soft/65'
    : 'border-border-strong bg-surface-card hover:border-accent-ring hover:bg-surface-subtle/75';

  return (
    <>
      <input ref={inputRef} type="file" accept={accept} disabled={disabled} onChange={handleChange} className="sr-only" tabIndex={-1} />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDragOver={(ev) => {
          ev.preventDefault();
          if (!disabled && !dragging) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'group flex shrink-0 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 text-center cursor-pointer',
          compact ? 'py-2.5' : 'py-7',
          'transition-[background-color,border-color,color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          zoneTone,
        )}
      >
        <DropzoneBody title={title} subtitle={subtitle} compact={compact} />
      </button>
    </>
  );
}
