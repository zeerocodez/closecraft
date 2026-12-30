'use client';

import React from 'react';
import Link, { useLinkStatus } from 'next/link';
import { Loader2 } from 'lucide-react';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  iconLeft?: React.ReactNode;
  rightIcon?: React.ReactNode;
  iconRight?: React.ReactNode;
  href?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      loading = false,
      leftIcon,
      iconLeft,
      rightIcon,
      iconRight,
      href,
      className = '',
      disabled,
      ...props
    },
    ref
  ) => {
    const isBusy = isLoading || loading;
    const lIcon = leftIcon || iconLeft;
    const rIcon = rightIcon || iconRight;

    const baseStyle =
      'inline-flex items-center justify-center font-medium transition-[transform,background-color,border-color,color,opacity] duration-75 ease-out select-none touch-manipulation active:scale-[0.97] ' +
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ' +
      'focus-visible:ring-offset-surface disabled:opacity-50 disabled:pointer-events-none disabled:active:scale-100';

    const sizeStyles = {
      xs: 'text-xs px-2.5 py-1 rounded-md gap-1.5 min-h-[30px]',
      sm: 'text-xs px-3 py-1.5 rounded-lg gap-2 min-h-[36px]',
      md: 'text-sm px-4 py-2.5 rounded-xl gap-2 min-h-[44px]',
      lg: 'text-base px-6 py-3.5 rounded-xl gap-2.5 min-h-[50px] font-semibold',
    };

    const variantStyles = {
      primary:
        'bg-accent-lime text-deep-ink hover:bg-accent-lime-soft shadow-[0_8px_24px_-8px_rgba(199,243,107,0.45)] hover:shadow-[0_10px_28px_-8px_rgba(199,243,107,0.55)] border border-accent-lime/60 font-bold tracking-tight',
      secondary:
        'bg-surface-container-high text-on-surface hover:bg-surface-container-highest border border-outline-variant/60 shadow-sm font-medium',
      outline:
        'border border-outline-variant/80 hover:border-outline text-on-surface hover:bg-surface-container-high/60 bg-transparent font-medium',
      ghost:
        'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/70 bg-transparent font-medium',
      danger:
        'bg-error-container/30 text-error hover:bg-error-container/50 border border-error/40 font-semibold',
    };

    const combinedClassName = `${baseStyle} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`;

    if (href) {
      return (
        <Link href={href} className={combinedClassName}>
          <LinkPendingSpinner />
          {lIcon && <span className="shrink-0">{lIcon}</span>}
          <span>{children}</span>
          {rIcon && <span className="shrink-0">{rIcon}</span>}
        </Link>
      );
    }

    return (
      <button
        ref={ref}
        aria-busy={isBusy || undefined}
        disabled={disabled || isBusy}
        className={combinedClassName}
        {...props}
      >
        {isBusy ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-current" />
        ) : (
          lIcon && <span className="shrink-0">{lIcon}</span>
        )}
        <span>{children}</span>
        {!isBusy && rIcon && <span className="shrink-0">{rIcon}</span>}
      </button>
    );
  }
);

Button.displayName = 'Button';

// Instant feedback for link-buttons: Next reports the pending navigation
// the moment the tap lands, so the button answers immediately instead of
// looking dead while the next page renders on the server.
function LinkPendingSpinner() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return <Loader2 className="w-4 h-4 animate-spin shrink-0 text-current" aria-hidden="true" />;
}

export default Button;
