'use client';

import React, { useMemo, useState } from 'react';
import { FolderOpen, FileText, PlaySquare, Link as LinkIcon, Search } from 'lucide-react';

export type ResourceRow = {
  id: string;
  title: string;
  type: string;
  courseTitle: string | null;
};

function ResourceIcon({ type }: { type: string }) {
  switch (type) {
    case 'PDF':
      return <FileText size={16} className="text-red-400" />;
    case 'VIDEO':
      return <PlaySquare size={16} className="text-purple-400" />;
    case 'LINK':
      return <LinkIcon size={16} className="text-blue-400" />;
    default:
      return <FileText size={16} className="text-on-surface-variant" />;
  }
}

// Phase 5: the All Files / Unassigned tabs and the search box on this page
// previously had no handlers — clicking or typing did nothing. The library
// is already fetched server-side, so both now filter the loaded rows.
export default function ResourcesTable({ resources }: { resources: ResourceRow[] }) {
  const [tab, setTab] = useState<'all' | 'unassigned'>('all');
  const [query, setQuery] = useState('');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resources.filter((r) => {
      if (tab === 'unassigned' && r.courseTitle) return false;
      if (q && !r.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [resources, tab, query]);

  return (
    <div className="overflow-hidden rounded-2xl border border-accent-deep/30 bg-dss-card shadow-xl">
      <div className="flex flex-col justify-between gap-4 border-b border-white/5 bg-dss-inset p-4 md:flex-row md:items-center">
        <div className="flex gap-4 text-sm font-bold" role="tablist" aria-label="Resource filters">
          <button
            role="tab"
            aria-selected={tab === 'all'}
            onClick={() => setTab('all')}
            className={`min-h-[44px] pb-2 transition-colors ${
              tab === 'all'
                ? 'border-b-2 border-brand-teal text-white'
                : 'text-on-surface-muted hover:text-white'
            }`}
          >
            All Files
          </button>
          <button
            role="tab"
            aria-selected={tab === 'unassigned'}
            onClick={() => setTab('unassigned')}
            className={`min-h-[44px] pb-2 transition-colors ${
              tab === 'unassigned'
                ? 'border-b-2 border-brand-teal text-white'
                : 'text-on-surface-muted hover:text-white'
            }`}
          >
            Unassigned
          </button>
        </div>
        <div className="relative w-full md:w-64">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-muted"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files..."
            aria-label="Search resources by title"
            className="w-full rounded-xl border border-white/10 bg-dss-field py-2 pl-9 pr-4 text-sm text-white placeholder-on-surface-muted focus:border-brand-teal focus:outline-none"
          />
        </div>
      </div>

      <table className="w-full text-left text-sm text-gray-300">
        <thead className="border-b border-white/5 bg-dss-inset">
          <tr>
            <th className="w-2/5 px-6 py-4 font-bold text-white">File Name</th>
            <th className="px-6 py-4 font-bold text-white">Course Assignment</th>
            <th className="px-6 py-4 font-bold text-white">Type</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {resources.length === 0 ? (
            <tr>
              <td colSpan={3} className="bg-dss-inset/50 py-12 text-center text-on-surface-muted">
                <FolderOpen size={32} className="mx-auto mb-4 opacity-50" />
                No resources have been added for this organization yet.
              </td>
            </tr>
          ) : visible.length === 0 ? (
            <tr>
              <td colSpan={3} className="py-12 text-center text-on-surface-muted">
                No resources match the current filter.
              </td>
            </tr>
          ) : (
            visible.map((resource) => (
              <tr key={resource.id} className="transition-colors hover:bg-white/5">
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3 truncate font-bold text-white">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-dss-field">
                      <ResourceIcon type={resource.type} />
                    </div>
                    {resource.title}
                  </div>
                </td>
                <td className="px-6 py-4">
                  {resource.courseTitle ? (
                    <span className="rounded border border-white/5 bg-white/5 px-2 py-1 text-xs text-gray-300">
                      {resource.courseTitle}
                    </span>
                  ) : (
                    <span className="text-xs italic text-on-surface-muted">Unassigned</span>
                  )}
                </td>
                <td className="px-6 py-4">
                  <span className="rounded border border-white/5 bg-dss-inset px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    {resource.type}
                  </span>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
