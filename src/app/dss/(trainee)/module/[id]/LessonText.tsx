import React from 'react';

/**
 * Safe plain-text lesson renderer: headings, lists, bold and links
 * from the stored lesson text. Text nodes only — no HTML injection.
 * Compatible with the Sprint lesson bodies (outcome line, teaching,
 * key points, practice, quick check, next step).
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

export default function LessonText({ text }: { text: string }) {
  const blocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/);
  return (
    <div className="space-y-4 text-base leading-relaxed text-student-body">
      {blocks.map((block, bi) => {
        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length === 0) return null;
        const first = lines[0];
        if (/^#{1,3}\s/.test(first) && lines.length === 1) {
          return (
            <h3 key={bi} className="pt-2 text-xl font-bold text-student-navy">
              {inline(first.replace(/^#{1,3}\s/, ''), `h${bi}`)}
            </h3>
          );
        }
        if (lines.every((l) => /^[-•]\s/.test(l))) {
          return (
            <ul key={bi} className="list-disc space-y-1.5 pl-6">
              {lines.map((l, i) => <li key={i}>{inline(l.replace(/^[-•]\s/, ''), `u${bi}-${i}`)}</li>)}
            </ul>
          );
        }
        if (lines.every((l) => /^\d+[.)]\s/.test(l))) {
          return (
            <ol key={bi} className="list-decimal space-y-1.5 pl-6">
              {lines.map((l, i) => <li key={i}>{inline(l.replace(/^\d+[.)]\s/, ''), `o${bi}-${i}`)}</li>)}
            </ol>
          );
        }
        if (/^answer[:\s]/i.test(first)) {
          return (
            <details key={bi} className="rounded-xl bg-student-raised p-4">
              <summary className="min-h-[44px] cursor-pointer font-bold text-student-navy">
                Tap to see the answer
              </summary>
              <p className="mt-2">{inline(lines.join(' ').replace(/^answer[:\s]*/i, ''), `a${bi}`)}</p>
            </details>
          );
        }
        return <p key={bi}>{inline(lines.join(' '), `p${bi}`)}</p>;
      })}
    </div>
  );
}
