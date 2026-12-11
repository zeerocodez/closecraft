'use client';

import React from 'react';
import { Printer } from 'lucide-react';

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="dss-btn dss-btn--primary min-h-[52px] px-6"
    >
      <Printer size={20} aria-hidden /> Print / save as PDF
    </button>
  );
}
