import React from 'react';

/**
 * Minimal structured renderer for DSS lesson bodies.
 *
 * Lesson bodies are stored as plain text with a small markdown subset:
 * `### Heading`, `- bullet`, `1. numbered`, `**bold**`, and
 * `[text](https://…)` links. Anything else renders as a paragraph.
 * Quick-check answers (lines starting "Answer:") render inside a
 * <details> reveal so students try before they peek.
 * No HTML from the body is ever injected — text nodes only.
 */

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*)|(\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith('**')) {
      parts.push(<strong key={`${keyPrefix}-${i}`}>{token.slice(2, -2)}</strong>);
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (linkMatch) {
        parts.push(
          <a
            key={`${keyPrefix}-${i}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-brand-teal underline underline-offset-2"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        parts.push(token);
      }
    }
    last = match.index + token.length;
    i += 1;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export default function LessonBody({ body }: { body: string }) {
  const lines = body.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listOrdered = false;
  let key = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const items = listItems;
    const ordered = listOrdered;
    listItems = [];
    const ListTag = ordered ? 'ol' : 'ul';
    blocks.push(
      <ListTag
        key={`b-${key++}`}
        className={ordered ? 'list-decimal space-y-1.5 pl-5' : 'list-disc space-y-1.5 pl-5'}
      >
        {items.map((item, idx) => (
          <li key={idx}>{renderInline(item, `li-${key}-${idx}`)}</li>
        ))}
      </ListTag>,
    );
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }
    if (line.startsWith('### ')) {
      flushList();
      blocks.push(
        <h3 key={`b-${key++}`} className="pt-2 text-base font-bold text-white md:text-lg">
          {renderInline(line.slice(4), `h-${key}`)}
        </h3>,
      );
      continue;
    }
    if (line.startsWith('## ')) {
      flushList();
      blocks.push(
        <h3 key={`b-${key++}`} className="pt-2 text-lg font-bold text-white md:text-xl">
          {renderInline(line.slice(3), `h-${key}`)}
        </h3>,
      );
      continue;
    }
    if (line.startsWith('Answer:')) {
      flushList();
      blocks.push(
        <details
          key={`b-${key++}`}
          className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5"
        >
          <summary className="cursor-pointer text-sm font-semibold text-brand-teal">
            Show answer
          </summary>
          <p className="mt-1.5">{renderInline(line.slice('Answer:'.length).trim(), `a-${key}`)}</p>
        </details>,
      );
      continue;
    }
    const bullet = line.match(/^[-*]\s+(.*)$/);
    const numbered = line.match(/^\d+[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (listItems.length > 0 && ordered !== listOrdered) flushList();
      listOrdered = ordered;
      listItems.push((bullet ?? numbered)![1]);
      continue;
    }
    flushList();
    blocks.push(<p key={`b-${key++}`}>{renderInline(line, `p-${key}`)}</p>);
  }
  flushList();

  return <div className="space-y-4">{blocks}</div>;
}
