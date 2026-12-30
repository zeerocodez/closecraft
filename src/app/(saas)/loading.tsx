// Instant route feedback for every workspace page (30 Dec 2026,
// Emmanuel: buttons slow sitewide). Without this, tapping a nav item
// showed nothing until the server finished auth + database work for the
// next page, so every button felt dead. The shell (sidebar/header) stays
// mounted; only the page area swaps to this skeleton immediately.
export default function SaasLoading() {
  return (
    <div aria-busy="true" className="mx-auto w-full max-w-5xl space-y-6 py-2">
      <span className="sr-only">Loading…</span>
      <div className="space-y-2" aria-hidden="true">
        <div className="h-8 w-56 max-w-full animate-pulse rounded-lg bg-surface-container-high" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-surface-container" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-2xl border border-outline-variant/40 bg-surface-container"
          />
        ))}
      </div>
      <div
        className="h-64 animate-pulse rounded-2xl border border-outline-variant/40 bg-surface-container"
        aria-hidden="true"
      />
    </div>
  );
}
