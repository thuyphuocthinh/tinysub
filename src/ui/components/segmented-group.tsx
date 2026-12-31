import { useId, type KeyboardEvent, type ReactElement } from 'react';
import { cn } from '../lib/cn';

export interface SegmentedOption<T extends string | number> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedGroupProps<T extends string | number> {
  readonly label: string;
  readonly valueLabel?: string;
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly disabled?: boolean;
  readonly className?: string;
}

function getNextSegmentIndex(key: string, current: number, total: number): number | null {
  if (total === 0) return null;
  if (key === 'ArrowRight' || key === 'ArrowDown') return (current + 1) % total;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (current - 1 + total) % total;
  return null;
}

interface SegmentedItemProps<T extends string | number> {
  readonly option: SegmentedOption<T>;
  readonly isSelected: boolean;
  readonly disabled: boolean;
  readonly onSelect: (value: T) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

function SegmentedItem<T extends string | number>({
  option,
  isSelected,
  disabled,
  onSelect,
  onKeyDown,
}: SegmentedItemProps<T>): ReactElement {
  const activeStyle = isSelected
    ? 'bg-surface-elevated text-ink-primary shadow-xs border border-border-strong font-semibold'
    : 'border border-transparent text-ink-muted hover:text-ink-primary';

  return (
    <button
      type="button"
      role="radio"
      aria-checked={isSelected}
      disabled={disabled}
      onClick={() => onSelect(option.value)}
      onKeyDown={onKeyDown}
      className={cn(
        'h-7 rounded-lg px-2 text-xs font-medium select-none cursor-pointer tabular-nums',
        'transition-[background-color,color,box-shadow,border-color] duration-150 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        activeStyle,
      )}
    >
      {option.label}
    </button>
  );
}

export function SegmentedGroup<T extends string | number>({
  label,
  valueLabel,
  options,
  value,
  onChange,
  disabled = false,
  className,
}: SegmentedGroupProps<T>): ReactElement {
  const labelId = useId();

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number): void => {
    if (disabled) return;
    const nextIndex = getNextSegmentIndex(event.key, currentIndex, options.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const targetOption = options[nextIndex];
    if (targetOption) onChange(targetOption.value);
  };

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <span id={labelId} className="text-xs font-medium text-ink-secondary">
          {label}
        </span>
        {valueLabel && (
          <span className="text-[11.5px] font-semibold text-accent-ink tabular-nums">
            {valueLabel}
          </span>
        )}
      </div>

      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="grid gap-1 rounded-xl border border-border-subtle bg-surface-subtle p-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((option, index) => (
          <SegmentedItem
            key={String(option.value)}
            option={option}
            isSelected={option.value === value}
            disabled={disabled}
            onSelect={onChange}
            onKeyDown={(event) => handleKeyDown(event, index)}
          />
        ))}
      </div>
    </div>
  );
}
