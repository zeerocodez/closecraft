'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, EyeOff, X } from 'lucide-react';

type Report = {
  id: string; reason: string; reporterName: string;
  postId: string | null; replyId: string | null;
  postTitle: string | null; content: string; createdAt: string;
};

export default function HelpRoomModeration({ reports }: { reports: Report[] }) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function act(payload: any, success: string) {
    setBusy(true); setNotice(null);
    try {
      const res = await fetch('/api/dss/admin/help-room', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setNotice(data?.error || 'Moderation failed. Please try again.'); return; }
      setNotice(success);
      router.refresh();
    } catch {
      setNotice('No connection. Please try again.');
    } finally { setBusy(false); }
  }

  if (reports.length === 0) {
    return (
      <section className="rounded-2xl bg-[#F7FAFF] p-6 text-[#0A2E6E]">
        <CheckCircle2 size={28} className="text-[#036DFF]" />
        <h2 className="mt-2 text-lg font-extrabold">All clear — no reports waiting</h2>
        <p className="mt-1 text-sm">When a student reports a post or reply, it will appear here for your decision.</p>
        {notice && <p role="status" className="mt-3 text-sm font-semibold">{notice}</p>}
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {notice && <p role="status" className="rounded-xl bg-[#F7FAFF] px-4 py-3 text-sm font-semibold text-[#0A2E6E]">{notice}</p>}
      {reports.map((report) => (
        <article key={report.id} className="rounded-2xl bg-[#F7FAFF] p-5 text-[#0A2E6E]">
          <p className="text-sm font-bold">
            Reported by {report.reporterName} · {new Date(report.createdAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}
            {report.postTitle ? ` · Post: “${report.postTitle}”` : ' · A reply'}
          </p>
          <p className="mt-1 text-sm">Reason: {report.reason}</p>
          <blockquote className="mt-3 whitespace-pre-wrap rounded-xl bg-white p-4 text-base">{report.content}</blockquote>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busy} aria-busy={busy || undefined}
              onClick={() => act(
                report.replyId
                  ? { action: 'hide-reply', replyId: report.replyId, reportId: report.id }
                  : { action: 'hide-post', postId: report.postId, reportId: report.id },
                'Content hidden from the room.',
              )}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#0A2E6E] px-5 text-sm font-extrabold text-white disabled:opacity-60">
              <EyeOff size={16} /> Hide this {report.replyId ? 'reply' : 'post'}
            </button>
            <button type="button" disabled={busy} aria-busy={busy || undefined}
              onClick={() => act({ action: 'dismiss-report', reportId: report.id }, 'Report dismissed. The content stays.')}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#0A2E6E]/30 bg-white px-5 text-sm font-bold text-[#0A2E6E] disabled:opacity-60">
              <X size={16} /> Dismiss report
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
