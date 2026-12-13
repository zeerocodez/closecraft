import React from 'react';
import AdsManagerDashboard from '@/components/ads/AdsManagerDashboard';

export const metadata = {
  title: 'Ads | CloseCraft HQ',
  description: 'Connected Meta ad accounts: spend, pipeline leads, cost per lead, pause/resume and budgets.',
  robots: { index: false, follow: false },
};

// Auth + workspace gating lives in the (saas) layout; data loads from
// the manager-guarded /api/ads/* routes.
export default function AdsPage() {
  return <AdsManagerDashboard />;
}
