import { useId, type KeyboardEvent, type ReactElement } from 'react';
import { cn } from '../lib/cn';

export interface SegmentedOption<T extends string | number> {
  readonly value: T;
  readonly label: string;
  readonly title?: string;
  readonly disabled?: boolean;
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
    ? 'bg-surface-elevated text-ink-primary shadow-xs border border-border-strong hover:border-accent-ring/50 font-semibold'
    : 'border border-transparent text-ink-muted hover:bg-surface-hover/75 hover:text-ink-primary';

  return (
    <button
      type="button"
      role="radio"
      aria-checked={isSelected}
      title={option.title}
      disabled={disabled}
      onClick={() => onSelect(option.value)}
      onKeyDown={onKeyDown}
      className={cn(
        'h-7 rounded-lg px-1.5 text-xs font-medium whitespace-nowrap select-none cursor-pointer tabular-nums',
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

export interface InlineSegmentedSwitchProps<T extends string> {
  readonly ariaLabel: string;
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly disabled?: boolean;
  /** Chia đều hết bề ngang, dùng làm thanh chuyển màn hình. */
  readonly stretch?: boolean;
  readonly onChange: (value: T) => void;
}

export function InlineSegmentedSwitch<T extends string>({
  ariaLabel,
  options,
  value,
  disabled = false,
  stretch = false,
  onChange,
}: InlineSegmentedSwitchProps<T>): ReactElement {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'shrink-0 items-center gap-0.5 rounded-lg border border-border-subtle bg-surface-subtle p-0.5',
        stretch ? 'flex' : 'inline-flex',
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const tone = selected
          ? 'bg-surface-elevated text-accent-ink shadow-xs hover:bg-surface-card font-semibold'
          : 'text-ink-muted hover:bg-surface-hover/80 hover:text-ink-primary font-medium';
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled || option.disabled === true}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-md leading-none whitespace-nowrap cursor-pointer select-none',
              stretch ? 'h-8 flex-1 px-1.5 text-xs' : 'h-7 px-2.5 text-[11px]',
              'transition-[background-color,color,box-shadow] duration-150 ease-out',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              tone,
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
