import React from 'react';

/**
 * Shared DSS button (11 Dec 2026, Emmanuel: buttons must visibly respond
 * to a press). One component + the `.dss-btn` classes in globals.css give
 * every DSS surface the same states:
 *   hover (desktop) · pressed/active (colour shift + slight scale) ·
 *   focus-visible ring · loading (spinner + label, disabled so a second
 *   tap cannot double-submit) · success (tick + green) · disabled.
 * prefers-reduced-motion removes the scale/transition in CSS.
 * Minimum height 48px (above the 44px touch target); state changes swap
 * labels inside a fixed grid stack so the button never changes size.
 *
 * Buttons that cannot use this component still get press/hover/focus
 * feedback from the `.dss-student` / `.dss-admin` / `.dss-public` scope
 * rules in globals.css; add `dss-btn` classes + aria-busy to opt them
 * into the loading/success look.
 */

export type DssButtonVariant = 'primary' | 'accent' | 'quiet' | 'success' | 'danger';

export function dssBtnClass(variant: DssButtonVariant = 'primary', extra = ''): string {
  return `dss-btn dss-btn--${variant}${extra ? ` ${extra}` : ''}`;
}

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: DssButtonVariant;
  /** Async action in flight: spinner, busy label, disabled. */
  loading?: boolean;
  loadingLabel?: string;
  /** Action just completed: tick + green, disabled until caller clears. */
  success?: boolean;
  successLabel?: string;
};

export default function DssButton({
  variant = 'primary',
  loading = false,
  loadingLabel = 'Working…',
  success = false,
  successLabel = 'Done',
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: Props) {
  const state = loading ? 'loading' : success ? 'success' : 'idle';
  return (
    <button
      type={type}
      disabled={disabled || loading || success}
      aria-busy={loading || undefined}
      data-dss-state={state}
      className={dssBtnClass(success ? 'success' : variant, className)}
      {...rest}
    >
      <span className="dss-btn__stack" aria-live="polite">
        <span className={state === 'idle' ? 'dss-btn__label' : 'dss-btn__label dss-btn__label--hidden'} aria-hidden={state !== 'idle'}>
          {children}
        </span>
        <span className={state === 'loading' ? 'dss-btn__label' : 'dss-btn__label dss-btn__label--hidden'} aria-hidden={state !== 'loading'}>
          <span className="dss-btn__spinner" aria-hidden="true" />
          {loadingLabel}
        </span>
        <span className={state === 'success' ? 'dss-btn__label' : 'dss-btn__label dss-btn__label--hidden'} aria-hidden={state !== 'success'}>
          <span aria-hidden="true">✓</span>
          {successLabel}
        </span>
      </span>
    </button>
  );
}
