'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { parseLesson, plainText } from '@/lib/dss/lesson-parse';
import { LESSON_BODY_TEMPLATE } from '@/lib/dss/course-builder';

/**
 * DSS course builder (Emmanuel, 11 Dec 2026: "make it possible to add
 * more relevant courses later"). Mobile-first, colour cards, plain
 * language. Loader courses (Sprint/Flagship) are listed locked.
 */

const card = 'rounded-2xl border border-[#DCE8F5] bg-white p-5 shadow-sm';
const btn =
  'dss-btn dss-btn--primary';
const btnGhost =
  'dss-btn dss-btn--quiet min-h-[44px] px-3 py-2 text-sm';
const input =
  'min-h-[48px] w-full rounded-xl border border-[#DCE8F5] bg-[#F7FAFC] px-3 text-[#10233F]';
const label = 'mb-1 block text-sm font-bold text-[#10233F]';
const help = 'mt-1 text-[13px] text-[#52627A]';

const SECTION_COLOURS = ['#036DFF', '#0E9F6E', '#7C3AED', '#D97706', '#DB2777', '#0891B2'];

export default function DssAdminCoursesPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    outcome: '',
    durationWeeks: 4,
    level: 'Beginner',
    priceNGN: 50000,
    instalments3: false,
    template: 'blank',
  });
  const [courseForm, setCourseForm] = useState<any>(null);
  const [lessonDraft, setLessonDraft] = useState<Record<string, { title: string; body: string }>>({});
  const [previewId, setPreviewId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/dss/admin/courses');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || 'Could not load courses. Please refresh.');
      return;
    }
    setData(json);
    setError('');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function call(url: string, method: string, body?: any) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'That did not save. Please try again.');
        return null;
      }
      return json;
    } finally {
      setBusy(false);
    }
  }

  async function createCourse() {
    const json = await call('/api/dss/admin/courses', 'POST', {
      title: form.title,
      description: form.description,
      outcome: form.outcome,
      durationWeeks: Number(form.durationWeeks) || null,
      level: form.level,
      priceNGN: Number(form.priceNGN),
      instalmentOptions: form.instalments3 ? '2,3' : '2',
      template: form.template,
    });
    if (!json) return;
    setNotice('Course created as a draft. Add your lessons, then publish when ready.');
    setForm({ ...form, title: '', description: '', outcome: '' });
    await load();
    openCourse(json.courseId);
  }

  async function openCourse(id: string) {
    const json = await call(`/api/dss/admin/courses/${id}`, 'GET');
    if (!json) return;
    setDetail(json);
    setCourseForm({
      title: json.course.title,
      description: json.course.description ?? '',
      outcome: json.catalogue.outcome ?? '',
      durationWeeks: json.catalogue.durationWeeks ?? '',
      level: json.catalogue.level ?? 'Beginner',
      priceNGN: json.course.price ?? 0,
      instalments3: String(json.catalogue.instalmentOptions).includes('3'),
    });
    const drafts: Record<string, { title: string; body: string }> = {};
    for (const mod of json.modules) {
      for (const lesson of mod.lessons) {
        drafts[lesson.id] = { title: lesson.title, body: lesson.transcript ?? '' };
      }
    }
    setLessonDraft(drafts);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function patch(body: any, success: string) {
    if (!detail) return;
    const json = await call(`/api/dss/admin/courses/${detail.course.id}`, 'PATCH', body);
    if (!json) return;
    setNotice(success);
    setDetail(json);
    const drafts: Record<string, { title: string; body: string }> = {};
    for (const mod of json.modules) {
      for (const lesson of mod.lessons) {
        drafts[lesson.id] = lessonDraft[lesson.id] ?? {
          title: lesson.title,
          body: lesson.transcript ?? '',
        };
      }
    }
    setLessonDraft(drafts);
    await load();
  }

  if (!data) {
    return (
      <main className="mx-auto max-w-5xl p-4">
        <div className={card}>{error || 'Loading courses…'}</div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 text-[#10233F]">
      <header>
        <h1 className="text-2xl font-extrabold">Courses</h1>
        <p className="mt-1 text-[15px] text-[#52627A]">
          Add a new course whenever DSS grows — Customer Support, Virtual Assistant, AI Tools
          for Sales. It appears in the catalogue, checkout and student dashboard by itself.
          Sprint and Flagship stay managed by their loaders.
        </p>
      </header>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 p-4 font-semibold text-red-800">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-900">{notice}</p>
      ) : null}
      {!data.builderReady ? (
        <p className="rounded-xl bg-amber-50 p-4 font-semibold text-amber-900">
          One-time setup still needed: the course builder database table has not been created
          yet. Run the SQL Zeero sent, then refresh this page.
        </p>
      ) : null}

      {/* Course list — colour cards */}
      <section aria-label="All courses" className="grid gap-4 sm:grid-cols-2">
        {data.courses.map((course: any, i: number) => (
          <article
            key={course.id}
            className={card}
            style={{ borderTop: `6px solid ${SECTION_COLOURS[i % SECTION_COLOURS.length]}` }}
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#036DFF]">
              {course.loaderManaged
                ? 'Loader-managed · locked here'
                : course.status === 'PUBLISHED'
                  ? 'Published · in catalogue'
                  : 'Draft · not visible to students'}
            </p>
            <h2 className="mt-1 text-lg font-extrabold">{course.title}</h2>
            <p className="mt-1 text-sm text-[#52627A]">
              {course.modules} modules · {course.lessons} lessons · ₦
              {Number(course.priceNGN).toLocaleString('en-NG')}
            </p>
            {course.outcome ? <p className="mt-2 text-sm">{course.outcome}</p> : null}
            {course.builderCourse ? (
              <button
                type="button"
                className={`${btn} mt-4 w-full`}
                disabled={busy} aria-busy={busy || undefined}
                onClick={() => openCourse(course.id)}
              >
                Edit course
              </button>
            ) : (
              <p className={help}>
                {course.loaderManaged
                  ? 'Use its loader on the Overview page to refresh lessons.'
                  : 'Not created in the builder.'}
              </p>
            )}
          </article>
        ))}
        {data.courses.length === 0 ? (
          <div className={card}>No courses yet. Create your first one below.</div>
        ) : null}
      </section>

      {/* Create */}
      <section className={card} aria-label="Add a new course">
        <h2 className="text-lg font-extrabold">Add a new course</h2>
        <p className={help}>Starts as a draft. Nothing is visible to students until you publish.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={label} htmlFor="nc-title">Course title</label>
            <input
              id="nc-title"
              className={input}
              placeholder="e.g. Customer Support for Remote Jobs"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="nc-outcome">Outcome — what the student can do after</label>
            <input
              id="nc-outcome"
              className={input}
              placeholder="e.g. Handle customer chats professionally and get hired remotely"
              value={form.outcome}
              onChange={(e) => setForm({ ...form, outcome: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="nc-desc">Plain description</label>
            <textarea
              id="nc-desc"
              className={`${input} py-3`}
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div>
            <label className={label} htmlFor="nc-price">Price (₦, 0 = free)</label>
            <input
              id="nc-price"
              className={input}
              type="number"
              min={0}
              value={form.priceNGN}
              onChange={(e) => setForm({ ...form, priceNGN: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className={label} htmlFor="nc-weeks">Duration (weeks)</label>
            <input
              id="nc-weeks"
              className={input}
              type="number"
              min={1}
              max={52}
              value={form.durationWeeks}
              onChange={(e) => setForm({ ...form, durationWeeks: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className={label} htmlFor="nc-level">Level</label>
            <select
              id="nc-level"
              className={input}
              value={form.level}
              onChange={(e) => setForm({ ...form, level: e.target.value })}
            >
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
              <option>All levels</option>
            </select>
          </div>
          <div>
            <label className={label} htmlFor="nc-template">Starting shape</label>
            <select
              id="nc-template"
              className={input}
              value={form.template}
              onChange={(e) => setForm({ ...form, template: e.target.value })}
            >
              <option value="blank">Blank — 1 module, 1 lesson</option>
              <option value="sprint-structure">Sprint structure — same shape as the Sprint, lessons to fill</option>
            </select>
            <p className={help}>Structure only. You write the real lessons before publishing.</p>
          </div>
          <label className="flex min-h-[48px] items-center gap-3 font-semibold sm:col-span-2">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={form.instalments3}
              onChange={(e) => setForm({ ...form, instalments3: e.target.checked })}
            />
            Also allow splitting the fee into 3 instalments (2 is always allowed)
          </label>
        </div>
        <button type="button" className={`${btn} mt-4 w-full sm:w-auto`} disabled={busy || !data.builderReady} onClick={createCourse}>
          Create draft course
        </button>
      </section>

      {/* Editor */}
      {detail && courseForm ? (
        <section className="space-y-4" aria-label="Course editor">
          <div className={card} style={{ borderTop: '6px solid #036DFF' }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold">Editing: {detail.course.title}</h2>
              <span className="rounded-full bg-[#EAF2FF] px-3 py-1 text-sm font-bold text-[#0A2E6E]">
                {detail.catalogue.status === 'PUBLISHED' ? 'Published' : 'Draft'}
              </span>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={label}>Title</label>
                <input className={input} value={courseForm.title} onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className={label}>Outcome</label>
                <input className={input} value={courseForm.outcome} onChange={(e) => setCourseForm({ ...courseForm, outcome: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className={label}>Description</label>
                <textarea className={`${input} py-3`} rows={3} value={courseForm.description} onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })} />
              </div>
              <div>
                <label className={label}>Price (₦)</label>
                <input className={input} type="number" min={0} value={courseForm.priceNGN} onChange={(e) => setCourseForm({ ...courseForm, priceNGN: Number(e.target.value) })} />
              </div>
              <div>
                <label className={label}>Weeks</label>
                <input className={input} type="number" min={1} max={52} value={courseForm.durationWeeks} onChange={(e) => setCourseForm({ ...courseForm, durationWeeks: e.target.value })} />
              </div>
              <label className="flex min-h-[48px] items-center gap-3 font-semibold sm:col-span-2">
                <input type="checkbox" className="h-5 w-5" checked={courseForm.instalments3} onChange={(e) => setCourseForm({ ...courseForm, instalments3: e.target.checked })} />
                Allow 3-instalment split
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className={btn}
                disabled={busy} aria-busy={busy || undefined}
                onClick={() =>
                  patch(
                    {
                      kind: 'course',
                      title: courseForm.title,
                      description: courseForm.description,
                      outcome: courseForm.outcome,
                      durationWeeks: Number(courseForm.durationWeeks) || null,
                      level: courseForm.level,
                      priceNGN: Number(courseForm.priceNGN),
                      instalmentOptions: courseForm.instalments3 ? '2,3' : '2',
                    },
                    'Course details saved.',
                  )
                }
              >
                Save details
              </button>
              {detail.catalogue.status === 'PUBLISHED' ? (
                <button type="button" className={btnGhost} disabled={busy} aria-busy={busy || undefined} onClick={() => patch({ kind: 'status', status: 'DRAFT' }, 'Unpublished. Students who already enrolled keep access; new enrolment is closed.')}>
                  Unpublish
                </button>
              ) : (
                <button type="button" className={btnGhost} disabled={busy} aria-busy={busy || undefined} onClick={() => patch({ kind: 'status', status: 'PUBLISHED' }, 'Published. The course is now in the catalogue and checkout.')}>
                  Publish course
                </button>
              )}
              <button type="button" className={btnGhost} onClick={() => setDetail(null)}>
                Close editor
              </button>
            </div>
          </div>

          <div className={card}>
            <h3 className="font-extrabold">How to write a lesson (immersive format)</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#33475F]">
              <li><code>### What you will be able to do</code> — outcome first, one plain sentence.</li>
              <li><code>**Think first:** …</code> — a question before teaching.</li>
              <li>Callouts: <code>**Important:**</code> <code>**Fact:**</code> <code>**Example:**</code> <code>**Watch out:**</code> <code>**Remember this:**</code> — each becomes a colour card.</li>
              <li><code>&gt; "Say it like this…"</code> — a tap-to-copy script card.</li>
              <li><code>### Quick check</code> then numbered questions, each followed by <code>Answer: …</code> — answers stay hidden until the student taps.</li>
              <li>End with <code>### Next step</code> so the student always knows what happens next.</li>
            </ul>
          </div>

          {detail.modules.map((mod: any, mi: number) => (
            <div key={mod.id} className={card} style={{ borderLeft: `6px solid ${SECTION_COLOURS[mi % SECTION_COLOURS.length]}` }}>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label="Module title"
                  className={`${input} min-w-[200px] flex-1 font-bold`}
                  defaultValue={mod.title}
                  onBlur={(e) => {
                    if (e.target.value !== mod.title) {
                      patch({ kind: 'content', action: 'updateModule', moduleId: mod.id, title: e.target.value }, 'Module renamed.');
                    }
                  }}
                />
                <button type="button" className={btnGhost} disabled={busy} aria-busy={busy || undefined} onClick={() => patch({ kind: 'content', action: 'moveModule', moduleId: mod.id, direction: 'up' }, 'Module moved up.')}>↑</button>
                <button type="button" className={btnGhost} disabled={busy} aria-busy={busy || undefined} onClick={() => patch({ kind: 'content', action: 'moveModule', moduleId: mod.id, direction: 'down' }, 'Module moved down.')}>↓</button>
                <button
                  type="button"
                  className={btnGhost}
                  disabled={busy} aria-busy={busy || undefined}
                  onClick={() => {
                    if (window.confirm('Delete this module and its lessons?')) {
                      patch({ kind: 'content', action: 'deleteModule', moduleId: mod.id }, 'Module deleted.');
                    }
                  }}
                >
                  Delete
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {mod.lessons.map((lesson: any) => {
                  const draft = lessonDraft[lesson.id] ?? { title: lesson.title, body: lesson.transcript ?? '' };
                  return (
                    <div key={lesson.id} className="rounded-xl border border-[#DCE8F5] bg-[#F7FAFC] p-4">
                      <label className={label}>Lesson title</label>
                      <input
                        className={input}
                        value={draft.title}
                        onChange={(e) => setLessonDraft({ ...lessonDraft, [lesson.id]: { ...draft, title: e.target.value } })}
                      />
                      <label className={`${label} mt-3`}>Lesson body</label>
                      <textarea
                        className={`${input} py-3 font-mono text-[13px] leading-relaxed`}
                        rows={14}
                        value={draft.body}
                        onChange={(e) => setLessonDraft({ ...lessonDraft, [lesson.id]: { ...draft, body: e.target.value } })}
                      />
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" className={btn} disabled={busy} aria-busy={busy || undefined} onClick={() => patch({ kind: 'content', action: 'updateLesson', lessonId: lesson.id, title: draft.title, body: draft.body }, 'Lesson saved.')}>
                          Save lesson
                        </button>
                        <button type="button" className={btnGhost} onClick={() => setLessonDraft({ ...lessonDraft, [lesson.id]: { ...draft, body: LESSON_BODY_TEMPLATE } })}>
                          Insert template
                        </button>
                        <button type="button" className={btnGhost} onClick={() => setPreviewId(previewId === lesson.id ? null : lesson.id)}>
                          {previewId === lesson.id ? 'Hide preview' : 'Preview as student'}
                        </button>
                        <button type="button" className={btnGhost} disabled={busy} aria-busy={busy || undefined} onClick={() => patch({ kind: 'content', action: 'moveLesson', lessonId: lesson.id, direction: 'up' }, 'Lesson moved up.')}>↑</button>
                        <button type="button" className={btnGhost} disabled={busy} aria-busy={busy || undefined} onClick={() => patch({ kind: 'content', action: 'moveLesson', lessonId: lesson.id, direction: 'down' }, 'Lesson moved down.')}>↓</button>
                        <button
                          type="button"
                          className={btnGhost}
                          disabled={busy} aria-busy={busy || undefined}
                          onClick={() => {
                            if (window.confirm('Delete this lesson?')) {
                              patch({ kind: 'content', action: 'deleteLesson', lessonId: lesson.id }, 'Lesson deleted.');
                            }
                          }}
                        >
                          Delete
                        </button>
                      </div>
                      {previewId === lesson.id ? (
                        <div className="mt-4 space-y-3 rounded-xl bg-white p-4" aria-label="Student preview">
                          {parseLesson(draft.body).map((section, si) => (
                            <div key={si}>
                              <h4 className="font-extrabold text-[#0A2E6E]">{section.heading}</h4>
                              {'blocks' in section
                                ? section.blocks.map((block, bi) =>
                                    block.type === 'callout' ? (
                                      <p key={bi} className="mt-2 rounded-lg bg-[#EAF2FF] p-3 text-sm">
                                        <strong className="capitalize">{block.kind}:</strong> {plainText(block.text)}
                                      </p>
                                    ) : block.type === 'bullets' || block.type === 'steps' ? (
                                      <ul key={bi} className="mt-2 list-disc pl-5 text-sm">
                                        {block.items.map((item, ii) => (
                                          <li key={ii}>{plainText(item)}</li>
                                        ))}
                                      </ul>
                                    ) : (
                                      <p key={bi} className="mt-2 text-sm leading-relaxed">{plainText(block.text)}</p>
                                    ),
                                  )
                                : null}
                              {'items' in section && section.kind === 'quickcheck'
                                ? section.items.map((item, qi) => (
                                    <p key={qi} className="mt-2 text-sm">
                                      <strong>Q{qi + 1}.</strong> {plainText(item.question)}{' '}
                                      <span className="text-[#52627A]">(answer hidden until tap)</span>
                                    </p>
                                  ))
                                : null}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                {mod.lessons.length === 0 ? <p className={help}>No lessons in this module yet.</p> : null}
                <button type="button" className={btnGhost} disabled={busy} aria-busy={busy || undefined} onClick={() => patch({ kind: 'content', action: 'addLesson', moduleId: mod.id }, 'Lesson added with the immersive template.')}>
                  + Add lesson
                </button>
              </div>
            </div>
          ))}

          <button type="button" className={btn} disabled={busy} aria-busy={busy || undefined} onClick={() => patch({ kind: 'content', action: 'addModule' }, 'Module added.')}>
            + Add module
          </button>
        </section>
      ) : null}
    </main>
  );
}
