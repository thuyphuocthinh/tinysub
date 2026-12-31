import { Check, Search } from 'lucide-react';
import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import { cn } from '../lib/cn';

export interface SelectOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly badge?: string;
}

interface SelectOptionRowProps<T extends string> {
  readonly option: SelectOption<T>;
  readonly isSelected: boolean;
  readonly isHighlighted: boolean;
  readonly onPick: (value: T) => void;
  readonly onHover: () => void;
}

function SelectOptionRow<T extends string>({
  option,
  isSelected,
  isHighlighted,
  onPick,
  onHover,
}: SelectOptionRowProps<T>): ReactElement {
  const rowRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isHighlighted) rowRef.current?.scrollIntoView({ block: 'nearest' });
  }, [isHighlighted]);

  const badgeTone = isSelected
    ? 'bg-accent-soft text-accent-ink border border-accent-border'
    : 'bg-surface-subtle text-ink-muted border border-border-subtle';

  return (
    <button
      ref={rowRef}
      type="button"
      role="option"
      aria-selected={isSelected}
      onClick={() => onPick(option.value)}
      onMouseEnter={onHover}
      className={cn(
        'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs cursor-pointer',
        'transition-[background-color,color] duration-100 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring',
        isHighlighted ? 'bg-surface-subtle text-ink-primary' : 'text-ink-secondary',
        isSelected ? 'font-semibold text-ink-primary' : 'font-medium',
      )}
    >
      {option.badge && (
        <span
          translate="no"
          className={cn(
            'inline-flex h-5 min-w-7 shrink-0 items-center justify-center rounded-md px-1',
            'text-[10px] font-bold tracking-wide uppercase',
            badgeTone,
          )}
        >
          {option.badge}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{option.label}</span>
      {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden="true" />}
    </button>
  );
}

interface SelectSearchBoxProps {
  readonly searchRef: RefObject<HTMLInputElement | null>;
  readonly query: string;
  readonly placeholder: string;
  readonly onQueryChange: (next: string) => void;
}

function SelectSearchBox({
  searchRef,
  query,
  placeholder,
  onQueryChange,
}: SelectSearchBoxProps): ReactElement {
  return (
    <div className="flex items-center gap-2 border-b border-border-subtle px-2.5 py-2 focus-within:bg-surface-subtle">
      <Search className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
      <input
        ref={searchRef}
        type="search"
        name="select-search"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full min-w-0 bg-transparent text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none"
      />
    </div>
  );
}

export interface SelectPopoverProps<T extends string> {
  readonly listboxId: string;
  readonly labelId: string;
  readonly searchable: boolean;
  readonly searchPlaceholder: string;
  readonly emptyLabel: string;
  readonly query: string;
  readonly options: readonly SelectOption<T>[];
  readonly selectedValue: T;
  readonly activeIndex: number;
  readonly searchRef: RefObject<HTMLInputElement | null>;
  readonly onQueryChange: (next: string) => void;
  readonly onHoverIndex: (index: number) => void;
  readonly onPick: (value: T) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

export function SelectPopover<T extends string>({
  listboxId,
  labelId,
  searchable,
  searchPlaceholder,
  emptyLabel,
  query,
  options,
  selectedValue,
  activeIndex,
  searchRef,
  onQueryChange,
  onHoverIndex,
  onPick,
  onKeyDown,
}: SelectPopoverProps<T>): ReactElement {
  return (
    <div
      onKeyDown={onKeyDown}
      className="absolute top-full right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-border-strong bg-surface-elevated shadow-lg"
    >
      {searchable && (
        <SelectSearchBox
          searchRef={searchRef}
          query={query}
          placeholder={searchPlaceholder}
          onQueryChange={onQueryChange}
        />
      )}

      <div
        id={listboxId}
        role="listbox"
        aria-labelledby={labelId}
        className="max-h-40 overflow-y-auto overscroll-contain p-1"
      >
        {options.length === 0 && (
          <div className="px-2.5 py-3 text-center text-xs text-ink-muted">{emptyLabel}</div>
        )}
        {options.map((option, index) => (
          <SelectOptionRow
            key={option.value}
            option={option}
            isSelected={option.value === selectedValue}
            isHighlighted={index === activeIndex}
            onPick={onPick}
            onHover={() => onHoverIndex(index)}
          />
        ))}
      </div>
    </div>
  );
}
