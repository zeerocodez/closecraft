'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { HOMEPAGE_FAQS as IMPORTED_FAQS, HomepageFaqItem } from '@/lib/data/homepage-faqs';

export type { HomepageFaqItem };

export const HOMEPAGE_FAQS: HomepageFaqItem[] = IMPORTED_FAQS;

/**
 * Homepage FAQ (LIO light-theme redesign, Dec 2026): one idea per
 * question, plain answers, themed through the mk tokens so it renders
 * in both the light default and the dark theme. The questions and
 * answers come from src/lib/data/homepage-faqs.ts, which also feeds
 * the FAQ JSON-LD — visible copy and schema never diverge.
 */
export default function HomepageFaqSection() {
  // Single accordion, collapsed by default (13 Dec 2026 density pass):
  // the tail of the page stays short until a visitor asks a question.
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const faqs = HOMEPAGE_FAQS;

  const toggleFaq = (idx: number) => {
    setOpenFaqIndex(openFaqIndex === idx ? null : idx);
  };

  return (
    <section id="faq" className="py-14 sm:py-24 bg-mk-canvas border-t border-mk-line scroll-mt-24">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center space-y-3 mb-10">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-mk-accent">
            Frequently Asked Questions
          </p>
          <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-mk-ink tracking-tight">
            Questions, answered plainly.
          </h2>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={faq.q}
                className="rounded-2xl bg-mk-surface border border-mk-line overflow-hidden transition-colors"
              >
                <button
                  type="button"
                  onClick={() => toggleFaq(idx)}
                  className="w-full min-h-[56px] p-5 sm:p-6 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-mk-raised transition-colors"
                  aria-expanded={isOpen}
                >
                  <span className="font-semibold text-sm sm:text-base text-mk-ink">{faq.q}</span>
                  <ChevronDown
                    size={18}
                    className={`text-mk-faint transition-transform duration-200 shrink-0 ${
                      isOpen ? 'rotate-180 text-mk-accent' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-6 sm:px-6 text-base sm:text-sm text-mk-muted leading-relaxed border-t border-mk-line pt-4 animate-in fade-in duration-150">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
