import { ChevronDown } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import { cn } from '../lib/cn';
import { SelectPopover, type SelectOption } from './select-popover';

export type { SelectOption } from './select-popover';

export interface SelectProps<T extends string> {
  readonly label: string;
  readonly labelAction?: ReactNode;
  readonly options: readonly SelectOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly disabled?: boolean;
  readonly searchable?: boolean;
  readonly searchPlaceholder?: string;
  readonly emptyLabel?: string;
  readonly className?: string;
}

function filterSelectOptions<T extends string>(
  options: readonly SelectOption<T>[],
  query: string,
): readonly SelectOption<T>[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return options;
  return options.filter((option) => {
    const labelMatch = option.label.toLowerCase().includes(normalized);
    const badgeMatch = option.badge?.toLowerCase().includes(normalized) ?? false;
    const codeMatch = option.value.toLowerCase().includes(normalized);
    return labelMatch || badgeMatch || codeMatch;
  });
}

function computeNextActiveIndex(key: string, current: number, count: number): number | null {
  if (count === 0) return null;
  if (key === 'ArrowDown') return (current + 1) % count;
  if (key === 'ArrowUp') return (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

function resolvePopoverAction<T extends string>(
  key: string,
  activeIndex: number,
  options: readonly SelectOption<T>[],
): { type: 'close' } | { type: 'pick'; value: T } | { type: 'move'; index: number } | null {
  if (key === 'Escape') return { type: 'close' };
  if (key === 'Enter') {
    const chosen = options[activeIndex];
    return chosen ? { type: 'pick', value: chosen.value } : null;
  }
  const nextIdx = computeNextActiveIndex(key, activeIndex, options.length);
  return nextIdx !== null ? { type: 'move', index: nextIdx } : null;
}

interface SelectTriggerProps<T extends string> {
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly labelId: string;
  readonly listboxId: string;
  readonly open: boolean;
  readonly disabled: boolean;
  readonly selectedOption: SelectOption<T> | undefined;
  readonly onToggle: () => void;
  readonly onOpenWithKeys: () => void;
}

function SelectTrigger<T extends string>({
  triggerRef,
  labelId,
  listboxId,
  open,
  disabled,
  selectedOption,
  onToggle,
  onOpenWithKeys,
}: SelectTriggerProps<T>): ReactElement {
  return (
    <button
      ref={triggerRef}
      type="button"
      role="combobox"
      aria-labelledby={labelId}
      aria-expanded={open}
      aria-haspopup="listbox"
      aria-controls={listboxId}
      disabled={disabled}
      onClick={onToggle}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          onOpenWithKeys();
        }
      }}
      className={cn(
        'flex h-9 w-full items-center gap-2 rounded-xl border px-2.5 text-left text-[13px] cursor-pointer',
        'bg-surface-card text-ink-primary border-border-strong hover:bg-surface-subtle/70 hover:border-accent-ring',
        'transition-[border-color,background-color,box-shadow] duration-150 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring',
        'disabled:opacity-55 disabled:cursor-not-allowed disabled:hover:border-border-strong',
      )}
    >
      {selectedOption?.badge && (
        <span
          translate="no"
          className="inline-flex h-5 min-w-7 shrink-0 items-center justify-center rounded-md border border-accent-border bg-accent-soft px-1 text-[10px] font-bold tracking-wide text-accent-ink uppercase"
        >
          {selectedOption.badge}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate font-medium">{selectedOption?.label ?? ''}</span>
      <ChevronDown
        className={cn(
          'h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 ease-out',
          open ? 'rotate-180' : '',
        )}
        aria-hidden="true"
      />
    </button>
  );
}

function useSelectMenuEffects<T extends string>(params: {
  readonly open: boolean;
  readonly searchable: boolean;
  readonly value: T;
  readonly filteredOptions: readonly SelectOption<T>[];
  readonly rootRef: RefObject<HTMLDivElement | null>;
  readonly searchRef: RefObject<HTMLInputElement | null>;
  readonly onActiveIndexChange: (index: number) => void;
  readonly onDismiss: () => void;
}): void {
  const { open, searchable, value, filteredOptions, rootRef, searchRef, onActiveIndexChange, onDismiss } =
    params;
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    if (!open) return;
    const selectedIndex = filteredOptions.findIndex((item) => item.value === value);
    onActiveIndexChange(selectedIndex >= 0 ? selectedIndex : 0);
    if (searchable) searchRef.current?.focus();
  }, [open, filteredOptions, value, searchable, searchRef, onActiveIndexChange]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (target instanceof Node && !rootRef.current?.contains(target)) {
        dismissRef.current();
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [open, rootRef]);
}

function applyPopoverKey<T extends string>(
  event: KeyboardEvent<HTMLElement>,
  activeIndex: number,
  options: readonly SelectOption<T>[],
  handlers: { onClose: () => void; onMove: (index: number) => void; onPick: (value: T) => void },
): void {
  const action = resolvePopoverAction(event.key, activeIndex, options);
  if (!action) return;
  event.preventDefault();
  if (action.type === 'close') handlers.onClose();
  else if (action.type === 'move') handlers.onMove(action.index);
  else handlers.onPick(action.value);
}

interface UseSelectStateParams<T extends string> {
  readonly options: readonly SelectOption<T>[];
  readonly value: T;
  readonly searchable: boolean;
  readonly onChange: (value: T) => void;
  readonly rootRef: RefObject<HTMLDivElement | null>;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly searchRef: RefObject<HTMLInputElement | null>;
}

function useSelectState<T extends string>(params: UseSelectStateParams<T>) {
  const { options, value, searchable, onChange, rootRef, triggerRef, searchRef } = params;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const selectedOption = useMemo(
    () => options.find((item) => item.value === value) ?? options[0],
    [options, value],
  );
  const filteredOptions = useMemo(() => filterSelectOptions(options, query), [options, query]);

  const closeMenu = useCallback(
    (restoreFocus: boolean): void => {
      setOpen(false);
      setQuery('');
      if (restoreFocus) triggerRef.current?.focus();
    },
    [triggerRef],
  );

  useSelectMenuEffects({
    open,
    searchable,
    value,
    filteredOptions,
    rootRef,
    searchRef,
    onActiveIndexChange: setActiveIndex,
    onDismiss: () => closeMenu(false),
  });

  const pickOption = (picked: T): void => {
    onChange(picked);
    closeMenu(true);
  };

  return {
    open,
    query,
    activeIndex,
    selectedOption,
    filteredOptions,
    setActiveIndex,
    toggleOpen: () => setOpen((prev) => !prev),
    openMenu: () => setOpen(true),
    updateQuery: (next: string) => {
      setQuery(next);
      setActiveIndex(0);
    },
    pickOption,
    handleMenuKeyDown: (event: KeyboardEvent<HTMLElement>) =>
      applyPopoverKey(event, activeIndex, filteredOptions, {
        onClose: () => closeMenu(true),
        onMove: setActiveIndex,
        onPick: pickOption,
      }),
  };
}

export function Select<T extends string>({
  label,
  labelAction,
  options,
  value,
  onChange,
  disabled = false,
  searchable = true,
  searchPlaceholder = 'Tìm nhanh…',
  emptyLabel = 'Không tìm thấy kết quả phù hợp',
  className,
}: SelectProps<T>): ReactElement {
  const labelId = useId();
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const state = useSelectState({ options, value, searchable, onChange, rootRef, triggerRef, searchRef });

  return (
    <div ref={rootRef} className={cn('relative flex flex-col gap-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <span id={labelId} className="text-xs font-medium text-ink-secondary">
          {label}
        </span>
        {labelAction}
      </div>
      <SelectTrigger
        triggerRef={triggerRef}
        labelId={labelId}
        listboxId={listboxId}
        open={state.open}
        disabled={disabled}
        selectedOption={state.selectedOption}
        onToggle={state.toggleOpen}
        onOpenWithKeys={state.openMenu}
      />
      {state.open && (
        <SelectPopover
          listboxId={listboxId}
          labelId={labelId}
          searchable={searchable}
          searchPlaceholder={searchPlaceholder}
          emptyLabel={emptyLabel}
          query={state.query}
          options={state.filteredOptions}
          selectedValue={value}
          activeIndex={state.activeIndex}
          searchRef={searchRef}
          onQueryChange={state.updateQuery}
          onHoverIndex={state.setActiveIndex}
          onPick={state.pickOption}
          onKeyDown={state.handleMenuKeyDown}
        />
      )}
    </div>
  );
}
