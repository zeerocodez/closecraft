'use client';

import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';

export type StudentRow = {
  id: string;
  name: string;
  email: string;
  progressPercent: number;
  finalScore: number | null;
  statusLabel: string;
  statusTone: 'certified' | 'failed' | 'ready' | 'progress';
};

const STATUS_TONES: Record<StudentRow['statusTone'], string> = {
  certified: 'border-accent-deep/30 bg-accent-deep/20 text-brand-teal',
  failed: 'border-red-400/20 bg-red-400/10 text-red-700',
  ready: 'border-yellow-400/20 bg-yellow-400/10 text-amber-700',
  progress: 'border-blue-400/20 bg-blue-400/10 text-student-blue',
};

// Phase 5: the search box on this page previously had no handler at all —
// typing did nothing. The roster is already fetched server-side, so the
// search filters the loaded rows client-side.
export default function StudentsTable({ students }: { students: StudentRow[] }) {
  const [query, setQuery] = useState('');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q),
    );
  }, [students, query]);

  return (
    <div>
      <div className="relative mb-6 w-full md:w-64">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-muted"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search students..."
          aria-label="Search students by name or email"
          className="w-full rounded-xl border border-student-line bg-dss-field py-2.5 pl-9 pr-4 text-sm text-student-navy placeholder-on-surface-muted transition-colors focus:border-brand-teal focus:outline-none"
        />
      </div>

      <div className="space-y-3 md:hidden">
        {students.length === 0 ? (
          <p className="rounded-2xl border border-student-line bg-white p-6 text-center text-sm text-on-surface-muted">No students enrolled in this organization yet.</p>
        ) : visible.length === 0 ? (
          <p className="rounded-2xl border border-student-line bg-white p-6 text-center text-sm text-on-surface-muted">No students match &ldquo;{query.trim()}&rdquo;.</p>
        ) : visible.map((student) => (
          <article key={student.id} className="rounded-3xl border border-student-line bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words font-bold text-student-navy">{student.name}</p>
                <p className="break-all text-xs text-on-surface-muted">{student.email}</p>
              </div>
              <span className={`shrink-0 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${STATUS_TONES[student.statusTone]}`}>{student.statusLabel}</span>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-student-raised">
                <div className="h-full bg-gradient-to-r from-student-navy to-student-blue" style={{ width: `${student.progressPercent}%` }} />
              </div>
              <span className="text-sm font-extrabold text-student-navy">{student.progressPercent}%</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">Final AI grade: <strong className="text-student-navy">{student.finalScore !== null ? `${student.finalScore}%` : '—'}</strong></p>
          </article>
        ))}
      </div>
      <div className="hidden overflow-hidden rounded-2xl border border-student-line bg-white shadow-sm md:block">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="border-b border-student-line bg-dss-inset">
            <tr>
              <th className="px-6 py-4 font-bold text-student-navy">Student</th>
              <th className="px-6 py-4 text-center font-bold text-student-navy">Module Progress</th>
              <th className="px-6 py-4 text-center font-bold text-student-navy">Final AI Grade</th>
              <th className="px-6 py-4 text-center font-bold text-student-navy">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-student-raised">
            {students.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-12 text-center text-on-surface-muted">
                  No students enrolled in this organization yet.
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-12 text-center text-on-surface-muted">
                  No students match &ldquo;{query.trim()}&rdquo;.
                </td>
              </tr>
            ) : (
              visible.map((student) => (
                <tr key={student.id} className="transition-colors hover:bg-student-raised">
                  <td className="px-6 py-4">
                    <div className="font-bold text-student-navy">{student.name}</div>
                    <div className="text-xs text-on-surface-muted">{student.email}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-center gap-3">
                      <div className="h-1.5 w-24 overflow-hidden rounded-full border border-student-line bg-dss-panel">
                        <div
                          className="h-full bg-accent-deep"
                          style={{ width: `${student.progressPercent}%` }}
                        ></div>
                      </div>
                      <span className="w-8 text-right text-xs font-bold text-brand-teal">
                        {student.progressPercent}%
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-center">
                    {student.finalScore !== null ? (
                      <span className="text-lg font-bold text-student-navy">{student.finalScore}%</span>
                    ) : (
                      <span className="text-gray-600">--</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span
                      className={`inline-block rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${STATUS_TONES[student.statusTone]}`}
                    >
                      {student.statusLabel}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
