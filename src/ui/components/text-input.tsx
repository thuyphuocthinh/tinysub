import type { InputHTMLAttributes, ReactElement, Ref } from 'react';
import { cn } from '../lib/cn';

export interface TextInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly inputRef?: Ref<HTMLInputElement>;
}

export function TextInput({
  value,
  onChange,
  inputRef,
  className,
  ...rest
}: TextInputProps): ReactElement {
  return (
    <input
      ref={inputRef}
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        'h-8 w-full min-w-0 rounded-lg border border-border-strong bg-surface-card px-2.5 text-xs text-ink-primary',
        'placeholder:text-ink-muted transition-[border-color,box-shadow] duration-150 ease-out',
        'hover:border-accent-ring/70 focus:outline-none focus:ring-2 focus:ring-accent-ring',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        className,
      )}
      {...rest}
    />
  );
}
