import type { ButtonHTMLAttributes, ReactElement, Ref } from 'react';
import { cn } from '../lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'soft' | 'danger' | 'plain';
export type ButtonSize = 'sm' | 'md' | 'icon' | 'none';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly fullWidth?: boolean;
  readonly ref?: Ref<HTMLButtonElement>;
}

const VARIANT_CLASSES: Readonly<Record<ButtonVariant, string>> = {
  primary:
    'bg-accent-solid text-accent-on-solid hover:bg-accent-hover border border-transparent shadow-xs font-semibold',
  secondary:
    'bg-surface-card text-ink-primary hover:bg-surface-subtle hover:border-accent-ring/60 border border-border-strong font-semibold',
  ghost:
    'bg-transparent text-ink-muted hover:bg-surface-hover/75 hover:text-ink-primary border border-transparent font-medium',
  soft:
    'bg-accent-soft text-accent-ink hover:bg-accent-border/45 hover:border-accent-ring/70 border border-accent-border font-semibold',
  danger:
    'bg-danger-solid text-danger-on-solid hover:bg-danger-hover border border-transparent shadow-xs font-semibold',
  plain: 'bg-transparent text-inherit border border-transparent font-normal',
};

const SIZE_CLASSES: Readonly<Record<ButtonSize, string>> = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-10 px-4 text-[13.5px] rounded-xl gap-2',
  icon: 'h-7 w-7 p-0 rounded-lg shrink-0',
  none: 'p-0 rounded-lg',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  type = 'button',
  className,
  ref,
  ...rest
}: ButtonProps): ReactElement {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex items-center justify-center select-none cursor-pointer',
        'transition-[background-color,border-color,color,box-shadow] duration-150 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring',
        'focus-visible:ring-offset-2 focus-visible:ring-offset-surface-page',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        className,
      )}
      {...rest}
    />
  );
}
