import { auth } from '@/lib/auth'; import { redirect } from 'next/navigation'; import { db } from '@/lib/db';
import PremiumDashboardShell from '@/components/dashboard/PremiumDashboardShell';
import { pickNextAction, grantMetric, DEMO_LABEL } from '@/lib/dashboard/premium';
export const metadata={title:'Grants & Metrics | CloseCraft HQ',description:'Honest startup metrics with denominators and sources.'};
export default async function GrantsPage(){
 const session=await auth(); if(!session?.user)redirect('/login');
 const me=await db.user.findUnique({where:{id:session.user.id},select:{role:true}});
 if(me?.role!=='SUPER_ADMIN'&&me?.role!=='OPERATOR')redirect('/dashboard');
 const [orgs,leads,booked,won,students,certs]=await Promise.all([
  db.organization.count(),db.lead.count(),
  db.appointment.count().catch(()=>0),
  db.lead.count({where:{status:'WON'}}),
  db.studentProfile.count().catch(()=>0),
  db.certificationAttempt.count({where:{status:'PASSED'}}).catch(()=>0),
 ]);
 const metrics=[grantMetric('Workspaces',orgs,'Database count'),grantMetric('Leads captured',leads,'Database count'),grantMetric('Appointments',booked,'Database count'),grantMetric('Deals won',won,'Lead status WON'),grantMetric('DSS student profiles',students,'Database count'),grantMetric('Certificates issued',certs,'Database count'),grantMetric('Revenue collected',null,'Verify in billing before quoting'),grantMetric('Client retention',null,'Needs cohort window')];
 return <main className="w-full max-w-7xl mx-auto pb-16 space-y-6">
  <PremiumDashboardShell eyebrow="Admin · Grants & metrics" title="Proof, not promises." subtitle="Startup and grant readiness: every number sourced, denominators shown, unknown labelled not yet measured. Demo data is never traction." next={pickNextAction('admin',{})} rows={[{label:'Booked',value:booked,denominator:leads},{label:'Won',value:won,denominator:leads},{label:'Certified',value:certs,denominator:students},{label:'Workspaces',value:orgs,denominator:orgs}]}/>
  <section className="rounded-3xl border border-outline-variant/40 bg-surface-container-low p-5 sm:p-7">
   <h2 className="text-xl font-extrabold text-on-surface">Grant-ready evidence pack</h2>
   <div className="mt-4 grid sm:grid-cols-2 gap-3">{metrics.map(m=><div key={m.label} className="rounded-2xl border border-outline-variant/30 p-4"><p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">{m.label}</p><p className="mt-1 text-2xl font-mono font-extrabold text-on-surface">{m.display}</p><p className="text-xs text-on-surface-variant">Source: {m.source}</p></div>)}</div>
   <ul className="mt-5 space-y-2 text-sm text-on-surface-variant list-disc pl-5">
    <li>Impact story: premium clinics/education first, qualified booked calls, client-owned assets, DSS setters/closers academy, no job guarantee.</li>
    <li>Security: tenant isolation, role ceilings, audit log, STOP/opt-out, approval for money/customer sends, token fail-closed.</li>
    <li>{DEMO_LABEL}. Sample mentors/demo profiles never presented as real.</li>
    <li>Before any application: verify revenue in billing, cohort dates, and founder eligibility from primary documents.</li>
   </ul>
  </section></main>;
}
