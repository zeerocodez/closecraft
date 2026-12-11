'use client';

import React, { useState } from 'react';
import {
  AlertTriangle, ArrowRight, BookOpenCheck, Check, CheckCircle2, Copy,
  Eye, Lightbulb, MessagesSquare, PlayCircle, Sparkles, Star, Target,
} from 'lucide-react';
import {
  parseLesson, plainText,
  type CalloutKind, type LessonBlock, type QuickCheckItem,
} from '@/lib/dss/lesson-parse';

/**
 * Immersive lesson renderer (Emmanuel, 11 Dec 2026: "make the learning
 * immersive and interactive, not boring blocks of text… Make it fun to
 * read and remember key points").
 *
 * Designed components per section: outcome banner, colour-coded
 * callouts, story/example cards, tap-to-copy script cards, key-points
 * recap with a say-it-back prompt, numbered practice steps, an
 * interactive quick check (answers hidden until the student taps),
 * and a next-step banner. Text nodes only — no HTML injection.
 */

function inline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g).filter(Boolean);
  return parts.map((part, i) => {
    const bold = part.match(/^\*\*([^*]+)\*\*$/);
    if (bold) return <strong key={`${keyPrefix}-${i}`} className="font-bold text-student-navy">{bold[1]}</strong>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link && /^https?:\/\//.test(link[2])) {
      return (
        <a key={`${keyPrefix}-${i}`} href={link[2]} target="_blank" rel="noreferrer"
          className="font-semibold text-student-blue underline">
          {link[1]}
        </a>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${i}`}>{part}</React.Fragment>;
  });
}

const CALLOUTS: Record<CalloutKind, { label: string; icon: React.ReactNode; box: string; chip: string }> = {
  important: {
    label: 'Important',
    icon: <Star size={16} aria-hidden />,
    box: 'border-amber-300 bg-amber-50',
    chip: 'bg-amber-400 text-amber-950',
  },
  fact: {
    label: 'Fact',
    icon: <Lightbulb size={16} aria-hidden />,
    box: 'border-student-blue/30 bg-student-blue-soft',
    chip: 'bg-student-blue text-white',
  },
  example: {
    label: 'Example',
    icon: <MessagesSquare size={16} aria-hidden />,
    box: 'border-emerald-300 bg-emerald-50',
    chip: 'bg-emerald-600 text-white',
  },
  watchout: {
    label: 'Watch out',
    icon: <AlertTriangle size={16} aria-hidden />,
    box: 'border-rose-300 bg-rose-50',
    chip: 'bg-rose-600 text-white',
  },
  think: {
    label: 'Think first',
    icon: <Lightbulb size={16} aria-hidden />,
    box: 'border-violet-300 bg-violet-50',
    chip: 'bg-violet-600 text-white',
  },
  remember: {
    label: 'Remember this',
    icon: <Sparkles size={16} aria-hidden />,
    box: 'border-student-navy bg-student-navy text-white',
    chip: 'bg-student-blue text-white',
  },
};

function Callout({ kind, text }: { kind: CalloutKind; text: string }) {
  const c = CALLOUTS[kind];
  const dark = kind === 'remember';
  return (
    <aside className={`rounded-2xl border border-l-4 p-4 ${c.box}`}>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide ${c.chip}`}>
        {c.icon} {c.label}
      </span>
      <p className={`mt-2.5 leading-relaxed ${dark ? 'text-white [&_strong]:text-white' : ''}`}>
        {inline(text, `co-${kind}`)}
      </p>
    </aside>
  );
}

function ScriptCard({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const clean = plainText(text).replace(/^"|"$/g, '');
  return (
    <figure className="rounded-2xl border border-student-line bg-student-raised p-4">
      <figcaption className="flex items-center justify-between gap-3">
        <span className="text-xs font-bold uppercase tracking-wide text-student-blue">
          Say it like this
        </span>
        <button
          type="button"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-sm font-bold text-student-navy hover:bg-student-blue-soft"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(clean);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch { /* clipboard unavailable — text is still readable */ }
          }}
        >
          {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </figcaption>
      <blockquote className="mt-1 text-[1.05rem] font-medium italic leading-relaxed text-student-navy">
        {inline(text, 'script')}
      </blockquote>
    </figure>
  );
}

function Blocks({ blocks }: { blocks: LessonBlock[] }) {
  return (
    <div className="space-y-4">
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'callout':
            return <Callout key={i} kind={block.kind} text={block.text} />;
          case 'script':
            return <ScriptCard key={i} text={block.text} />;
          case 'bullets':
            return (
              <ul key={i} className="space-y-2">
                {block.items.map((item, j) => (
                  <li key={j} className="flex gap-2.5">
                    <CheckCircle2 size={19} aria-hidden className="mt-0.5 shrink-0 text-student-blue" />
                    <span>{inline(item, `b${i}-${j}`)}</span>
                  </li>
                ))}
              </ul>
            );
          case 'steps':
            return (
              <ol key={i} className="space-y-3">
                {block.items.map((item, j) => (
                  <li key={j} className="flex gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-student-navy text-sm font-bold text-white">
                      {j + 1}
                    </span>
                    <span className="pt-1">{inline(item, `s${i}-${j}`)}</span>
                  </li>
                ))}
              </ol>
            );
          default: {
            const chunks = block.text.length > 340
              ? block.text.match(/[^.!?]+[.!?]+\s*/g)?.reduce<string[]>((acc, sentence) => {
                  const last = acc[acc.length - 1];
                  if (last && last.length + sentence.length <= 340) acc[acc.length - 1] = last + sentence;
                  else acc.push(sentence);
                  return acc;
                }, []) ?? [block.text]
              : [block.text];
            return (
              <div key={i} className="space-y-3">
                {chunks.map((chunk, j) => (
                  <p key={j} className="max-w-[65ch] leading-[1.75]">{inline(chunk.trim(), `p${i}-${j}`)}</p>
                ))}
              </div>
            );
          }
        }
      })}
    </div>
  );
}

function KeyPoints({ items }: { items: string[] }) {
  const [said, setSaid] = useState(false);
  return (
    <section aria-label="Key points" className="rounded-2xl border-2 border-student-navy bg-student-blue-soft p-5">
      <h3 className="flex items-center gap-2 text-lg font-bold text-student-navy">
        <BookOpenCheck size={21} aria-hidden className="text-student-blue" /> Key points — remember these
      </h3>
      <ul className="mt-3 space-y-2.5">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2.5 rounded-xl bg-white/80 p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-student-blue text-xs font-bold text-white">
              {i + 1}
            </span>
            <span className="font-medium text-student-navy">{inline(item, `kp${i}`)}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => setSaid((v) => !v)}
        className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-student-navy px-4 font-bold text-white sm:w-auto"
      >
        <MessagesSquare size={18} aria-hidden />
        {said ? 'Well done — saying it back locks it in' : 'Say these back out loud, then tap here'}
      </button>
    </section>
  );
}

function QuickCheck({ items, title = 'Quick check', intro }: { items: QuickCheckItem[]; title?: string; intro?: string }) {
  const [revealed, setRevealed] = useState<Record<number, 'knew' | 'learning'>>({});
  const done = Object.keys(revealed).length;
  const knew = Object.values(revealed).filter((v) => v === 'knew').length;
  return (
    <section aria-label="Quick check" className="rounded-2xl border border-student-line bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-lg font-bold text-student-navy">
          <Target size={21} aria-hidden className="text-student-blue" /> {title}
        </h3>
        <span className="flex items-center gap-1.5" aria-label={`${done} of ${items.length} answered`}>
          {items.map((_, i) => (
            <span key={i} className={`h-2.5 w-2.5 rounded-full ${revealed[i] ? 'bg-emerald-500' : 'bg-student-line'}`} />
          ))}
          <span className="ml-1 text-sm font-semibold text-student-muted">{done}/{items.length}</span>
        </span>
      </div>
      <p className="mt-1 text-sm text-student-muted">
{intro ?? 'Think of your answer first — say it out loud — then tap to check yourself.'}
      </p>
      <div className="mt-4 space-y-4">
        {items.map((item, i) => (
          <div key={i} className="rounded-xl bg-student-raised p-4">
            <p className="font-semibold text-student-navy">
              <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-student-blue text-xs font-bold text-white">
                {i + 1}
              </span>
              {inline(item.question, `q${i}`)}
            </p>
            {revealed[i] ? (
              <div className="mt-3 rounded-lg border-l-4 border-emerald-500 bg-emerald-50 p-3">
                <p className="text-sm font-bold text-emerald-800">
                  {revealed[i] === 'knew' ? 'Correct — well done. Here is why:' : 'No wahala — here is the answer to remember:'}
                </p>
                <p className="mt-1 leading-relaxed">{inline(item.answer, `a${i}`)}</p>
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setRevealed((r) => ({ ...r, [i]: 'knew' }))}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-student-navy px-4 font-bold text-white"
                >
                  <Eye size={18} aria-hidden /> I have my answer — show me
                </button>
                <button
                  type="button"
                  onClick={() => setRevealed((r) => ({ ...r, [i]: 'learning' }))}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-student-line bg-white px-4 font-bold text-student-navy"
                >
                  Not sure — teach me
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      {done === items.length && items.length > 0 && (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 font-bold text-emerald-800" role="status">
          <CheckCircle2 size={20} aria-hidden />
          {title} done — {items.length} of {items.length} seen{knew > 0 ? `, ${knew} you knew cold` : ''}.
          Now do the practice, then mark the lesson complete below.
        </p>
      )}
    </section>
  );
}

const WORKSHOP_IMAGES = [
  { src: '/images/dss/hero-sales-woman.webp', alt: 'A sales professional wearing a headset, working at her laptop' },
  { src: '/images/dss/practice-notebook.webp', alt: 'A trainee wearing a headset, taking notes during practice' },
  { src: '/images/dss/portfolio-at-work.jpg', alt: 'A professional using a laptop and headset for customer support' },
];

function WorkshopBanner({ workshopNumber, label }: { workshopNumber: number; label?: string }) {
  const img = WORKSHOP_IMAGES[(workshopNumber - 1) % WORKSHOP_IMAGES.length];
  const stages = ['Learn', 'Practise', 'Get scored', 'Certified'];
  return (
    <div className="overflow-hidden rounded-2xl border border-student-line">
      <div className="relative aspect-[16/7] w-full bg-student-navy sm:aspect-[16/5]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img.src} alt={img.alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top opacity-90" />
        <span className="absolute bottom-3 left-3 rounded-full bg-student-navy/90 px-3 py-1 text-sm font-bold text-white">
          {label ?? `Workshop ${workshopNumber} of 12`}
        </span>
      </div>
      <ol className="flex items-center justify-between gap-1 bg-student-blue-soft px-3 py-2.5" aria-label="Your journey: learn, practise, get scored, certified">
        {stages.map((stage, i) => (
          <li key={stage} className="flex items-center gap-1 text-xs font-bold sm:text-sm">
            <span className={i === 0 ? 'rounded-full bg-student-navy px-2.5 py-1 text-white' : 'px-1 text-student-muted'}>
              {stage}
            </span>
            {i < stages.length - 1 && <ArrowRight size={14} aria-hidden className="text-student-muted" />}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function LessonText({
  text,
  workshopNumber,
  bannerLabel,
}: {
  text: string;
  workshopNumber?: number;
  bannerLabel?: string;
}) {
  const sections = parseLesson(text);
  const outcome = sections.find((s) => s.kind === 'outcome');
  const outcomeText = outcome && 'blocks' in outcome
    ? outcome.blocks.map((b) => ('text' in b ? plainText(b.text) : '')).join(' ')
    : '';
  const chips: [string, string][] = [
    ['outcome', 'Goal'], ['learn', 'Learn'], ['microcheck', 'Think'],
    ['keypoints', 'Key points'], ['practice', 'Practise'], ['quickcheck', 'Quick check'],
  ];
  return (
    <div className="space-y-6 text-base text-student-body">
      {workshopNumber ? <WorkshopBanner workshopNumber={workshopNumber} label={bannerLabel} /> : null}
      <nav aria-label="Lesson progress" className="flex flex-wrap gap-1.5">
        {chips.filter(([kind]) => sections.some((s) => s.kind === kind)).map(([kind, label], i) => (
          <span key={kind} className="inline-flex items-center gap-1.5 rounded-full bg-student-blue-soft px-2.5 py-1 text-xs font-bold text-student-navy">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-student-blue text-[10px] text-white">{i + 1}</span>
            {label}
          </span>
        ))}
      </nav>
      {sections.map((section, si) => {
        switch (section.kind) {
          case 'outcome':
            return (
              <section key={si} className="rounded-2xl bg-student-navy p-5 text-white">
                <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-sky-300">
                  <Target size={18} aria-hidden /> {section.heading}
                </h3>
                <div className="mt-2 text-lg font-semibold leading-relaxed [&_strong]:text-white">
                  <Blocks blocks={section.blocks} />
                </div>
              </section>
            );
          case 'keypoints':
            return (
              <div key={si} className="space-y-4">
                <KeyPoints items={section.items} />
                <Blocks blocks={section.blocks} />
              </div>
            );
          case 'quickcheck':
            return section.items.length ? <QuickCheck key={si} items={section.items} /> : null;
          case 'microcheck':
            return section.items.length ? (
              <QuickCheck key={si} items={section.items} title="Pause and think"
                intro="Stop scrolling. Reason it out in your own words first — judgement, not memorised scripts, is the goal." />
            ) : null;
          case 'scenario':
            return (
              <section key={si} className="rounded-2xl border-2 border-emerald-600/40 bg-emerald-50/60 p-5">
                <h3 className="flex items-center gap-2 text-lg font-bold text-emerald-900">
                  <MessagesSquare size={21} aria-hidden className="text-emerald-700" /> {section.heading}
                </h3>
                <p className="mt-1 text-sm font-semibold text-emerald-800">
                  Real life, Nigeria and the world — weak vs strong professional responses.
                </p>
                <div className="mt-3"><Blocks blocks={section.blocks} /></div>
              </section>
            );
          case 'practice':
            return (
              <section key={si} className="rounded-2xl border-2 border-dashed border-student-blue/50 bg-student-blue-soft/50 p-5">
                <h3 className="flex items-center gap-2 text-lg font-bold text-student-navy">
                  <PlayCircle size={21} aria-hidden className="text-student-blue" /> {section.heading} — your turn
                </h3>
                <div className="mt-3"><Blocks blocks={section.blocks} /></div>
              </section>
            );
          case 'nextstep':
            return (
              <section key={si} className="flex gap-3 rounded-2xl bg-emerald-50 p-5">
                <ArrowRight size={22} aria-hidden className="mt-0.5 shrink-0 text-emerald-700" />
                <div>
                  <h3 className="font-bold text-emerald-900">{section.heading}</h3>
                  <div className="mt-1 text-emerald-900"><Blocks blocks={section.blocks} /></div>
                </div>
              </section>
            );
          case 'learn':
            return (
              <section key={si}>
                <h3 className="mb-3 flex items-center gap-2 text-xl font-bold text-student-navy">
                  <BookOpenCheck size={22} aria-hidden className="text-student-blue" /> Learn
                </h3>
                <Blocks blocks={section.blocks} />
              </section>
            );
          default:
            return (
              <section key={si}>
                {section.heading && (
                  <h3 className="mb-3 text-lg font-bold text-student-navy">{section.heading}</h3>
                )}
                <Blocks blocks={section.blocks} />
              </section>
            );
        }
      })}
      {outcomeText && (
        <section className="rounded-2xl bg-student-navy p-5 text-center text-white" aria-label="Lesson win">
          <Sparkles size={26} aria-hidden className="mx-auto text-sky-300" />
          <h3 className="mt-2 text-lg font-bold">Your win from this lesson</h3>
          <p className="mx-auto mt-1 max-w-[55ch] leading-relaxed">{outcomeText}</p>
          <p className="mt-2 text-sm text-sky-200">Say it back in your own words, do the practice, then mark the lesson complete.</p>
        </section>
      )}
    </div>
  );
}
