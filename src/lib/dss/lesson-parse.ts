/**
 * Pure parser for DSS lesson bodies (Sprint today, Flagship later).
 *
 * Lesson text is a small markdown subset stored in the database:
 * `### Heading` sections, paragraphs, `-` bullets, `1.` steps,
 * `> "script"` quote blocks, `**bold**`, links, and colour callouts
 * written as `**Important:** …` / `**Fact:** …` / `**Example:** …` /
 * `**Watch out:** …` / `**Remember this:** …`.
 *
 * Headings may share a block with the text under them
 * ("### Quick check\n1. …"), which the old renderer leaked as raw
 * "###" text on students' phones (Emmanuel's screenshot, 11 Dec 2026).
 * This parser splits sections by heading line first, so no raw
 * markdown marker can reach the page.
 */

export type CalloutKind = 'important' | 'fact' | 'example' | 'watchout' | 'remember' | 'think';

export type LessonBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'steps'; items: string[] }
  | { type: 'script'; text: string }
  | { type: 'callout'; kind: CalloutKind; text: string };

export type QuickCheckItem = { question: string; answer: string };

export type LessonSection =
  | { kind: 'outcome'; heading: string; blocks: LessonBlock[] }
  | { kind: 'learn'; heading: string; blocks: LessonBlock[] }
  | { kind: 'keypoints'; heading: string; items: string[]; blocks: LessonBlock[] }
  | { kind: 'practice'; heading: string; blocks: LessonBlock[] }
  | { kind: 'quickcheck'; heading: string; items: QuickCheckItem[] }
  | { kind: 'microcheck'; heading: string; items: QuickCheckItem[] }
  | { kind: 'scenario'; heading: string; blocks: LessonBlock[] }
  | { kind: 'nextstep'; heading: string; blocks: LessonBlock[] }
  | { kind: 'watch'; heading: string; blocks: LessonBlock[] }
  | { kind: 'generic'; heading: string; blocks: LessonBlock[] };

const CALLOUT_LABELS: Record<string, CalloutKind> = {
  important: 'important',
  fact: 'fact',
  example: 'example',
  'watch out': 'watchout',
  'remember this': 'remember',
  remember: 'remember',
  'think first': 'think',
};

function sectionKind(heading: string): LessonSection['kind'] {
  const h = heading.toLowerCase();
  if (h.includes('able to do') || h.includes('outcome')) return 'outcome';
  if (h.startsWith('learn')) return 'learn';
  if (h.includes('key point')) return 'keypoints';
  if (h.includes('practice')) return 'practice';
  if (h.includes('quick check')) return 'quickcheck';
  if (h.includes('pause and think')) return 'microcheck';
  if (h.includes('scenario') || h.includes('case study')) return 'scenario';
  if (h.includes('next step')) return 'nextstep';
  if (h.startsWith('watch')) return 'watch';
  return 'generic';
}

/** Split raw text into (heading, body) pairs; text before the first heading is a generic section. */
function splitSections(text: string): { heading: string; body: string }[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const sections: { heading: string; bodyLines: string[] }[] = [];
  let current: { heading: string; bodyLines: string[] } = { heading: '', bodyLines: [] };
  for (const line of lines) {
    const m = line.trim().match(/^#{1,4}\s+(.*)$/);
    if (m) {
      if (current.heading || current.bodyLines.some((l) => l.trim())) sections.push(current);
      current = { heading: m[1].trim(), bodyLines: [] };
    } else {
      current.bodyLines.push(line);
    }
  }
  if (current.heading || current.bodyLines.some((l) => l.trim())) sections.push(current);
  return sections.map((s) => ({ heading: s.heading, body: s.bodyLines.join('\n').trim() }));
}

function parseBlocks(body: string): LessonBlock[] {
  const blocks: LessonBlock[] = [];
  for (const raw of body.split(/\n{2,}/)) {
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    // A block may mix a lead-in line with a list; split list runs out.
    let buffer: string[] = [];
    const flush = () => {
      if (buffer.length === 0) return;
      const text = buffer.join(' ');
      buffer = [];
      const callout = text.match(/^\*\*([A-Za-z ]+):\*\*\s*(.*)$/);
      if (callout && CALLOUT_LABELS[callout[1].toLowerCase()]) {
        blocks.push({ type: 'callout', kind: CALLOUT_LABELS[callout[1].toLowerCase()], text: callout[2] });
        return;
      }
      if (/^(here is a short story|a short story|story:)/i.test(text)) {
        blocks.push({ type: 'callout', kind: 'example', text });
        return;
      }
      if (/^common beginner mistakes/i.test(text)) {
        blocks.push({ type: 'callout', kind: 'watchout', text });
        return;
      }
      blocks.push({ type: 'paragraph', text });
    };
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^>\s?/.test(line)) {
        flush();
        const quote: string[] = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^>\s?/, ''));
          i += 1;
        }
        blocks.push({ type: 'script', text: quote.join(' ') });
      } else if (/^[-•]\s/.test(line)) {
        flush();
        const items: string[] = [];
        while (i < lines.length && /^[-•]\s/.test(lines[i])) {
          items.push(lines[i].replace(/^[-•]\s/, ''));
          i += 1;
        }
        blocks.push({ type: 'bullets', items });
      } else if (/^\d+[.)]\s/.test(line)) {
        flush();
        const items: string[] = [];
        while (i < lines.length && /^\d+[.)]\s/.test(lines[i])) {
          items.push(lines[i].replace(/^\d+[.)]\s/, ''));
          i += 1;
        }
        blocks.push({ type: 'steps', items });
      } else {
        buffer.push(line);
        i += 1;
      }
    }
    flush();
  }
  return blocks;
}

function parseQuickCheck(body: string): QuickCheckItem[] {
  const items: QuickCheckItem[] = [];
  const chunks = body.split(/\n(?=\d+[.)]\s)/);
  for (const chunk of chunks) {
    const text = chunk.trim();
    if (!text) continue;
    const m = text.match(/^\d+[.)]\s*([\s\S]*?)\nAnswer:\s*([\s\S]*)$/i);
    if (m) {
      items.push({
        question: m[1].replace(/\s+/g, ' ').trim(),
        answer: m[2].replace(/\s+/g, ' ').trim(),
      });
    }
  }
  return items;
}

export function parseLesson(text: string): LessonSection[] {
  return splitSections(text).map(({ heading, body }) => {
    const kind = sectionKind(heading);
    if (kind === 'keypoints') {
      const items = body
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => /^[-•]\s/.test(l))
        .map((l) => l.replace(/^[-•]\s/, ''));
      // Fall back to paragraph text if a future body has no bullets.
      const fallback = items.length ? items : parseBlocks(body).flatMap((b) => (b.type === 'paragraph' ? [b.text] : []));
      const extra = parseBlocks(body.split('\n').filter((l) => !/^[-•]\s/.test(l.trim())).join('\n'));
      return { kind, heading: heading || 'Key points', items: fallback, blocks: extra } as LessonSection;
    }
    if (kind === 'quickcheck' || kind === 'microcheck') {
      return { kind, heading: heading || 'Quick check', items: parseQuickCheck(body) } as LessonSection;
    }
    return { kind, heading, blocks: parseBlocks(body) } as LessonSection;
  });
}

/** Strip inline markdown for plain-text uses (copy-to-clipboard, guide). */
export function plainText(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}
