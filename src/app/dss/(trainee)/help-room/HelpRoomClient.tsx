'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Flag, HeartHandshake, MessageCircle, Send, Sparkles } from 'lucide-react';

type Reply = { id: string; body: string; helpful: boolean; authorName: string; authorStudentId: string; createdAt: string };
type Post = {
  id: string; kind: string; title: string; body: string; status: string;
  authorName: string | null; authorStudentId: string | null; createdAt: string; replies: Reply[];
};

async function act(payload: any): Promise<{ ok: boolean; error?: string; message?: string }> {
  try {
    const res = await fetch('/api/dss/help-room', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.error || 'Something went wrong. Please try again.' };
    return { ok: true, message: data?.message };
  } catch {
    return { ok: false, error: 'No connection. Your words are still here — tap again when you are back online.' };
  }
}

export default function HelpRoomClient({
  cohortId, myStudentId, posts, rules,
}: { cohortId: string; myStudentId: string; posts: Post[]; rules: string[] }) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showRules, setShowRules] = useState(true);

  async function run(payload: any, success: string) {
    setBusy(true); setNotice(null);
    const result = await act(payload);
    setBusy(false);
    if (!result.ok) { setNotice(result.error || 'Something went wrong.'); return false; }
    setNotice(result.message || success);
    router.refresh();
    return true;
  }

  const questions = posts.filter((p) => p.kind === 'QUESTION');

  return (
    <div className="space-y-5">
      {showRules && (
        <section aria-label="Help room rules" className="rounded-2xl border border-student-line bg-student-blue-soft p-5">
          <h2 className="text-base font-extrabold text-student-navy">How this room works</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-student-navy">
            {rules.map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
          <button type="button" onClick={() => setShowRules(false)}
            className="mt-3 min-h-[44px] rounded-xl bg-student-navy px-4 text-sm font-bold text-white">
            I understand — let me in
          </button>
        </section>
      )}

      <section aria-label="Ask your classmates" className="rounded-2xl border border-student-line bg-student-surface p-5 shadow-[0_1px_2px_rgba(10,46,110,0.06)]">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-student-navy">
          <MessageCircle size={20} className="text-student-blue" /> Ask your classmates
        </h2>
        <p className="mt-1 text-sm text-student-muted">
          Example of a good question: “In Lesson 3, the buyer says ‘send me details’. I tried asking one question back, but they went quiet. What would you say next?”
        </p>
        <label className="mt-4 block text-sm font-bold text-student-navy" htmlFor="hr-title">Your question in one line</label>
        <input id="hr-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140}
          placeholder="e.g. How do I reply when a buyer asks for price too early?"
          className="mt-1 min-h-[48px] w-full rounded-xl border border-student-line bg-student-canvas px-4 text-base text-student-navy" />
        <label className="mt-3 block text-sm font-bold text-student-navy" htmlFor="hr-body">What did you try? Where are you stuck?</label>
        <textarea id="hr-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={4}
          placeholder="Tell the story in plain words. The more honest detail, the better the help."
          className="mt-1 w-full rounded-xl border border-student-line bg-student-canvas px-4 py-3 text-base text-student-navy" />
        <button type="button" disabled={busy} aria-busy={busy || undefined}
          onClick={async () => { if (await run({ action: 'create-post', cohortId, title, body }, 'Posted. Classmates in your cohort can now reply.')) { setTitle(''); setBody(''); } }}
          className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-student-navy px-5 text-base font-extrabold text-white disabled:opacity-60 sm:w-auto">
          <Send size={18} /> Post my question
        </button>
      </section>

      {notice && (
        <p role="status" className="rounded-xl border border-student-line bg-student-surface px-4 py-3 text-sm font-semibold text-student-navy">{notice}</p>
      )}

      {questions.length === 0 && (
        <section className="rounded-2xl border border-dashed border-student-line bg-student-surface p-6 text-center">
          <HeartHandshake size={32} className="mx-auto text-student-blue" />
          <h2 className="mt-2 text-lg font-extrabold text-student-navy">No questions yet — yours can be the first</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-student-muted">
            Stuck on a lesson, a drill, or a real client message? Ask above. Helping each other is how this class reaches the finish line together.
          </p>
        </section>
      )}

      {posts.map((post) => (
        <article key={post.id} className="rounded-2xl border border-student-line bg-student-surface p-5 shadow-[0_1px_2px_rgba(10,46,110,0.06)]">
          <div className="flex flex-wrap items-center gap-2">
            {post.kind === 'STUDY_PROMPT' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-student-blue-soft px-3 py-1 text-xs font-extrabold text-student-navy">
                <Sparkles size={14} /> From the DSS team
              </span>
            ) : (
              <span className="text-sm font-bold text-student-navy">{post.authorName || 'A classmate'}</span>
            )}
            {post.status === 'ANSWERED' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                <CheckCircle2 size={14} /> Answered
              </span>
            )}
            <span className="text-xs text-student-muted">{new Date(post.createdAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}</span>
            {post.kind === 'QUESTION' && post.authorStudentId !== myStudentId && (
              <button type="button" aria-label="Report this post" disabled={busy} aria-busy={busy || undefined}
                onClick={() => run({ action: 'report', postId: post.id }, 'Thank you. The DSS team will look at this.')}
                className="ml-auto inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-xs font-bold text-student-muted">
                <Flag size={14} /> Report
              </button>
            )}
          </div>
          <h3 className="mt-2 text-lg font-extrabold text-student-navy">{post.title}</h3>
          <p className="mt-1 whitespace-pre-wrap text-base text-student-navy">{post.body}</p>

          <div className="mt-4 space-y-3">
            {post.replies.map((reply) => (
              <div key={reply.id} className={`rounded-xl border p-4 ${reply.helpful ? 'border-emerald-300 bg-emerald-50' : 'border-student-line bg-student-canvas'}`}>
                <p className="text-sm font-bold text-student-navy">
                  {reply.authorName}
                  {reply.helpful && <span className="ml-2 inline-flex items-center gap-1 text-xs font-extrabold text-emerald-800"><CheckCircle2 size={14} /> Helpful answer</span>}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-base text-student-navy">{reply.body}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {post.authorStudentId === myStudentId && reply.authorStudentId !== myStudentId && !reply.helpful && (
                    <button type="button" disabled={busy} aria-busy={busy || undefined}
                      onClick={() => run({ action: 'mark-helpful', replyId: reply.id }, 'Marked as the helpful answer. Thank you for closing the loop.')}
                      className="min-h-[44px] rounded-lg bg-emerald-700 px-3 text-sm font-bold text-white">
                      This helped me
                    </button>
                  )}
                  {reply.authorStudentId !== myStudentId && (
                    <button type="button" aria-label="Report this reply" disabled={busy} aria-busy={busy || undefined}
                      onClick={() => run({ action: 'report', replyId: reply.id }, 'Thank you. The DSS team will look at this.')}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-xs font-bold text-student-muted">
                      <Flag size={14} /> Report
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <label className="mt-4 block text-sm font-bold text-student-navy" htmlFor={`reply-${post.id}`}>
            {post.kind === 'STUDY_PROMPT' ? 'Share what you learned' : 'Help your classmate'}
          </label>
          <textarea id={`reply-${post.id}`} rows={3} maxLength={2000}
            value={replyDrafts[post.id] || ''}
            onChange={(e) => setReplyDrafts((d) => ({ ...d, [post.id]: e.target.value }))}
            placeholder="Explain the idea in plain words. Help them learn — do not hand over answers for scored work."
            className="mt-1 w-full rounded-xl border border-student-line bg-student-canvas px-4 py-3 text-base text-student-navy" />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy} aria-busy={busy || undefined}
              onClick={async () => {
                if (await run({ action: 'create-reply', postId: post.id, body: replyDrafts[post.id] || '' }, 'Reply posted.')) {
                  setReplyDrafts((d) => ({ ...d, [post.id]: '' }));
                }
              }}
              className="min-h-[48px] rounded-xl bg-student-navy px-5 text-sm font-extrabold text-white disabled:opacity-60">
              Post reply
            </button>
            {post.authorStudentId === myStudentId && post.status !== 'ANSWERED' && (
              <button type="button" disabled={busy} aria-busy={busy || undefined}
                onClick={() => run({ action: 'mark-answered', postId: post.id }, 'Marked answered.')}
                className="min-h-[48px] rounded-xl border border-student-line bg-student-surface px-5 text-sm font-bold text-student-navy">
                Mark answered
              </button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
