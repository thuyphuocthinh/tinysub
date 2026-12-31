import { Check } from 'lucide-react';
import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import { cn } from '../lib/cn';
import { SearchInput } from './search-input';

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
        isHighlighted ? 'bg-surface-hover/75 text-ink-primary' : 'text-ink-secondary hover:bg-surface-hover/75 hover:text-ink-primary',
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
        <SearchInput
          inputRef={searchRef}
          name="select-search"
          variant="embedded"
          clearable={false}
          value={query}
          onChange={onQueryChange}
          placeholder={searchPlaceholder}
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
