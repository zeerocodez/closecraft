'use client';

import React from 'react';
import { Card } from './Card';
import { Icon } from './Icon';

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  sublabel?: string;
  /** Change indicator, e.g. "+12% this week". Rendered as a small pill. */
  delta?: string;
  deltaTone?: 'success' | 'warning' | 'error' | 'info' | 'neutral';
  /** Lucide icon name (see Icon) shown in a tile beside the label. */
  icon?: string;
  className?: string;
}

const deltaToneStyles = {
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  error: 'bg-error/10 text-error',
  info: 'bg-info/10 text-info',
  neutral: 'bg-surface-container-high text-on-surface-variant',
};

/**
 * StatCard — the standard metric tile (Platform Upgrade Phase 2), built on
 * Card and sized on the §1.1 scale: caption 12 for the label, 32/24 for
 * the value, small 14 for the sublabel. Use for dashboard KPIs instead of
 * hand-rolled stat markup.
 */
export const StatCard = ({
  label,
  value,
  sublabel,
  delta,
  deltaTone = 'neutral',
  icon,
  className = '',
}: StatCardProps) => {
  return (
    <Card className={className}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          {label}
        </p>
        {icon && (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-container-high border border-outline-variant/40 text-primary">
            <Icon name={icon} size={18} />
          </div>
        )}
      </div>
      <p className="mt-2 font-heading text-2xl font-bold text-on-surface md:text-[2rem] md:leading-tight">
        {value}
      </p>
      {(sublabel || delta) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {delta && (
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${deltaToneStyles[deltaTone]}`}
            >
              {delta}
            </span>
          )}
          {sublabel && (
            <span className="text-sm text-on-surface-variant">{sublabel}</span>
          )}
        </div>
      )}
    </Card>
  );
};

export default StatCard;
