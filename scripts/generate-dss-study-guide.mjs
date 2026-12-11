/**
 * Regenerates the DSS Sprint + Flagship study guides (markdown +
 * styled HTML) from the single sources of truth:
 * src/lib/dss/sprint-lesson-bodies.ts / flagship-lesson-bodies.ts
 * (lesson text incl. colour callouts) and the lesson titles in
 * sprint-content.ts / flagship-content.ts. Never hand-edit outputs.
 *
 * Run: node scripts/generate-dss-study-guide.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
function loadBodies(rel) {
  const src = readFileSync(join(root, rel), 'utf8');
  const bodies = {};
  for (const m of src.matchAll(/\n {2}(\d+): ("(?:[^"\\]|\\.)*"),/g)) {
    bodies[Number(m[1])] = JSON.parse(m[2]);
  }
  return bodies;
}

// Sprint display order is workshop order; bodyKey is the explicit
// topic→body mapping (WS3 runs 7, 25, 8), so titles carry their key.
const sprintLessons = [...readFileSync(join(root, 'src/lib/dss/sprint-content.ts'), 'utf8')
  .matchAll(/\{ bodyKey: (\d+), title: '([^']+)', outcomeIndexes/g)]
  .map((m) => ({ bodyKey: Number(m[1]), title: m[2] }));
const flagshipSrc = readFileSync(join(root, 'src/lib/dss/flagship-content.ts'), 'utf8');
const flagshipTitles = [...flagshipSrc.matchAll(/lessons: \[([\s\S]*?)\],/g)]
  .flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]));

const GUIDES = [
  {
    bodies: loadBodies('src/lib/dss/sprint-lesson-bodies.ts'),
    lessons: sprintLessons,
    count: 28,
    name: 'Sprint Study Guide',
    subtitle: 'DSS Four-Week Remote Sales Sprint · Student learning guide',
    introFirst:
      'Welcome. This guide has all 28 Sprint lessons in one place. Read it on your phone, print it, or keep it beside you during practice. Each lesson tells you what you will be able to do, teaches the skill in plain English, gives you a practice task, and ends with a quick check. Try each quick-check question before you read its answer.',
    outBase: 'public/dss-sprint-study-guide',
  },
  {
    bodies: loadBodies('src/lib/dss/flagship-lesson-bodies.ts'),
    lessons: flagshipTitles.map((title, i) => ({ bodyKey: i + 1, title })),
    count: 32,
    name: 'Flagship Study Guide',
    subtitle: 'DSS 8-Week Flagship · Student learning guide',
    introFirst:
      'Welcome. This guide has all 32 Flagship lessons in one place — Foundations, Setter, Closer Core and Closer Professional. Read it on your phone, print it, or keep it beside you during practice. Each lesson tells you what you will be able to do, teaches the skill in plain English, gives you a practice task, and ends with a quick check. Try each quick-check question before you read its answer.',
    outBase: 'public/dss-flagship-study-guide',
  },
];

for (const guide of GUIDES) {
  const { bodies, lessons, count } = guide;
  const titles = lessons.map((l) => l.title);
  if (
    Object.keys(bodies).length !== count ||
    lessons.length !== count ||
    lessons.some((l) => !bodies[l.bodyKey]) ||
    new Set(lessons.map((l) => l.bodyKey)).size !== count
  ) {
    throw new Error(
      `Expected ${count} bodies and ${count} mapped titles for ${guide.name}, got ${Object.keys(bodies).length}/${lessons.length}`,
    );
  }
  const intro = [
    guide.introFirst,
    '',
    'New to sales? Good. This guide assumes you know nothing yet. Every new word is explained the first time it appears.',
    '',
    'Coloured boxes in the lessons appear here with labels: **Important** (do not miss this), **Fact** (a word or truth to know), **Example** (a story that shows it), **Watch out** (a common mistake), **Remember this** (the line to carry with you).',
  ].join('\n');

// ---- Markdown guide -------------------------------------------------------
const md = [
  `# Digital Sales School — ${guide.name}`,
  '',
  `**${guide.subtitle}**`,
  '',
  intro,
  '',
  '## Contents',
  '',
  ...titles.map((t, i) => `${i + 1}. ${t}`),
  '',
];
lessons.forEach((lesson, i) => {
  md.push(`## Lesson ${i + 1}: ${lesson.title}`, '', bodies[lesson.bodyKey], '');
});
writeFileSync(join(root, `${guide.outBase}.md`), md.join('\n'));

// ---- Styled HTML guide (print-friendly, same content) ---------------------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) =>
  esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2">$1</a>');

const CALLOUT_CLASS = {
  Important: 'important', Fact: 'fact', Example: 'example',
  'Watch out': 'watchout', 'Remember this': 'remember', 'Think first': 'think',
};

function bodyToHtml(body) {
  const out = [];
  let inQuickCheck = false;
  for (const rawBlock of body.split(/\n{2,}/)) {
    const lines = rawBlock.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const heading = line.match(/^#{1,4}\s+(.*)$/);
      if (heading) {
        inQuickCheck = /quick check/i.test(heading[1]);
        out.push(`<h3>${inline(heading[1])}</h3>`);
        i += 1;
      } else if (/^[-•]\s/.test(line)) {
        const items = [];
        while (i < lines.length && /^[-•]\s/.test(lines[i])) { items.push(lines[i].replace(/^[-•]\s/, '')); i += 1; }
        out.push(`<ul>${items.map((it) => `<li>${inline(it)}</li>`).join('')}</ul>`);
      } else if (/^\d+[.)]\s/.test(line) && !inQuickCheck) {
        const items = [];
        while (i < lines.length && /^\d+[.)]\s/.test(lines[i])) { items.push(lines[i].replace(/^\d+[.)]\s/, '')); i += 1; }
        out.push(`<ol>${items.map((it) => `<li>${inline(it)}</li>`).join('')}</ol>`);
      } else if (/^>\s?/.test(line)) {
        const quote = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) { quote.push(lines[i].replace(/^>\s?/, '')); i += 1; }
        out.push(`<blockquote><span class="script-label">Say it like this</span>${inline(quote.join(' '))}</blockquote>`);
      } else if (inQuickCheck && /^\d+[.)]\s/.test(line)) {
        const question = line.replace(/^\d+[.)]\s/, '');
        i += 1;
        let answer = '';
        if (i < lines.length && /^Answer:/i.test(lines[i])) { answer = lines[i].replace(/^Answer:\s*/i, ''); i += 1; }
        out.push(
          `<div class="quiz"><p><strong>${inline(question)}</strong></p>` +
          (answer ? `<details><summary>Tap to see the answer</summary><p>${inline(answer)}</p></details>` : '') +
          '</div>',
        );
      } else {
        const para = [line];
        i += 1;
        while (i < lines.length && !/^#{1,4}\s/.test(lines[i]) && !/^[-•]\s/.test(lines[i]) && !/^\d+[.)]\s/.test(lines[i]) && !/^>\s?/.test(lines[i])) {
          para.push(lines[i]); i += 1;
        }
        const text = para.join(' ');
        const callout = text.match(/^\*\*(Important|Fact|Example|Watch out|Remember this|Think first):\*\*\s*(.*)$/);
        if (callout) {
          out.push(`<aside class="callout ${CALLOUT_CLASS[callout[1]]}"><span class="chip">${callout[1]}</span><p>${inline(callout[2])}</p></aside>`);
        } else {
          out.push(`<p>${inline(text)}</p>`);
        }
      }
    }
  }
  return out.join('\n');
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Digital Sales School — ${guide.name}</title>
<style>
  body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#F7FAFC;color:#1e293b;margin:0;padding:20px 16px 64px;line-height:1.7}
  main{max-width:720px;margin:0 auto}
  h1{color:#0A2E6E;line-height:1.2} h2{color:#0A2E6E;margin-top:48px;border-top:3px solid #036DFF;padding-top:20px}
  h3{color:#0A2E6E;margin-top:28px} a{color:#036DFF}
  .callout{border:1px solid;border-left-width:5px;border-radius:14px;padding:14px 16px;margin:16px 0}
  .callout p{margin:8px 0 0}.chip{display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#fff}
  .important{background:#fffbeb;border-color:#fcd34d}.important .chip{background:#f59e0b;color:#451a03}
  .fact{background:#eff6ff;border-color:#93c5fd}.fact .chip{background:#036DFF}
  .example{background:#ecfdf5;border-color:#6ee7b7}.example .chip{background:#059669}
  .watchout{background:#fff1f2;border-color:#fda4af}.watchout .chip{background:#e11d48}
  .think{background:#f5f3ff;border-color:#c4b5fd}.think .chip{background:#7c3aed}
  .remember{background:#0A2E6E;border-color:#0A2E6E;color:#fff}.remember .chip{background:#036DFF}
  blockquote{background:#f1f5f9;border:1px solid #e2e8f0;border-radius:14px;padding:14px 16px;margin:16px 0;font-style:italic;color:#0A2E6E}
  .script-label{display:block;font-style:normal;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#036DFF;margin-bottom:6px}
  .quiz{background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:14px 16px;margin:12px 0}
  summary{cursor:pointer;font-weight:700;color:#0A2E6E;min-height:44px}
  @media print{body{background:#fff}h2{break-before:page}}
</style>
</head>
<body>
<main>
<h1>Digital Sales School — ${guide.name}</h1>
<p><strong>${guide.subtitle}</strong></p>
${intro.split('\n\n').map((p) => `<p>${inline(p)}</p>`).join('\n')}
<h2>Contents</h2>
<ol>${titles.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
${lessons.map((lesson, i) => `<h2>Lesson ${i + 1}: ${esc(lesson.title)}</h2>\n${bodyToHtml(bodies[lesson.bodyKey])}`).join('\n')}
</main>
</body>
</html>
`;
writeFileSync(join(root, `${guide.outBase}.html`), html);
console.log(`Study guide regenerated: ${guide.outBase}.md + .html (${count} lessons)`);
}
