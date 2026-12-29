import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { scoreboardRows, type NextAction, type ScoreRow } from '@/lib/dashboard/premium';
export default function PremiumDashboardShell({eyebrow,title,subtitle,next,rows,empty}:{eyebrow:string;title:string;subtitle:string;next:NextAction;rows:ScoreRow[];empty?:string}){
 const scored=scoreboardRows(rows);
 return <section aria-label={`${eyebrow} premium dashboard`} className="w-full max-w-7xl mx-auto space-y-4">
  <div className="rounded-3xl border border-outline-variant/40 bg-surface-container-low p-5 sm:p-7 shadow-sm">
   <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-on-surface-variant">{eyebrow}</p>
   <h2 className="mt-2 text-2xl sm:text-3xl font-heading font-extrabold tracking-tight text-on-surface">{title}</h2>
   <p className="mt-1 text-sm text-on-surface-variant max-w-2xl">{subtitle}</p>
   <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
    <Link href={next.href} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2">{next.label}<ArrowRight size={16}/></Link>
    <p className="text-xs text-on-surface-variant"><strong className="text-on-surface">{next.whoseMove}.</strong> {next.why}</p>
   </div>
  </div>
  {scored.length===0?<div role="status" className="rounded-2xl border border-dashed border-outline-variant/50 p-5 text-sm text-on-surface-variant">{empty||'Nothing here yet — your next step above starts the scoreboard. Zero is shown as zero.'}</div>:
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{scored.map(r=><div key={r.label} className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4">
   <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">{r.label}</p>
   <p className="mt-1 text-2xl font-mono font-extrabold text-on-surface">{r.display}</p>
   <p className="text-xs text-on-surface-variant">{r.rate===null?'No denominator yet':`${r.rate}% of ${r.denominator}`}</p>
  </div>)}</div>}
 </section>;
}
export function DashboardState({kind,message,href,label}:{kind:'loading'|'error'|'empty';message:string;href?:string;label?:string}){
 return <div role={kind==='error'?'alert':'status'} aria-busy={kind==='loading'} className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-5 text-sm text-on-surface">
  <p>{message}</p>{href&&label?<Link className="mt-3 inline-flex min-h-11 items-center font-bold underline" href={href}>{label}</Link>:null}</div>;
}
