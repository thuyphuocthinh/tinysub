import { Search, X } from 'lucide-react';
import type { ReactElement, Ref } from 'react';
import { cn } from '../lib/cn';
import { Button } from './button';

export type SearchInputVariant = 'outlined' | 'embedded';

export interface SearchInputProps {
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly placeholder: string;
  readonly ariaLabel?: string;
  readonly clearLabel?: string;
  readonly name?: string;
  readonly variant?: SearchInputVariant;
  readonly clearable?: boolean;
  readonly className?: string;
  readonly inputRef?: Ref<HTMLInputElement>;
}

const VARIANT_CLASSES: Readonly<Record<SearchInputVariant, string>> = {
  outlined:
    'h-9 rounded-xl border border-border-strong bg-surface-card px-2.5 transition-[border-color,box-shadow] duration-150 ease-out hover:border-accent-ring/60 focus-within:ring-2 focus-within:ring-accent-ring',
  embedded: 'border-b border-border-subtle px-2.5 py-2 focus-within:bg-surface-subtle',
};

export function SearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  clearLabel = 'Clear',
  name = 'search',
  variant = 'outlined',
  clearable = true,
  className,
  inputRef,
}: SearchInputProps): ReactElement {
  return (
    <div className={cn('flex items-center gap-2', VARIANT_CLASSES[variant], className)}>
      <Search className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        name={name}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className="w-full min-w-0 bg-transparent text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {clearable && value && (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onChange('')}
          aria-label={clearLabel}
          className="h-5 w-5 rounded-md focus-visible:ring-offset-0"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
