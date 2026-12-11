import React from 'react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { resolveDssOrganizationId } from '@/lib/dss/home-org';
import { FileText, Download, PlaySquare, Link as LinkIcon, Search, FolderOpen } from 'lucide-react';

export default async function ResourcesPage() {
 const session = await auth();
 if (!session?.user?.id) return null;
 const organizationId = await resolveDssOrganizationId(db as any, (session as any)?.organizationId);
 
 if (!organizationId) {
 return <div className="text-student-navy p-8">We could not load this page. Go back to your home page, or ask for help.</div>;
 }

 const resources = await db.resource.findMany({
 where: { organizationId },
 include: { course: true },
 orderBy: { createdAt: 'desc' }
 });

 const getIcon = (type: string) => {
 switch(type) {
 case 'PDF': return <FileText size={20} className="text-student-danger" />;
 case 'VIDEO': return <PlaySquare size={20} className="text-purple-400" />;
 case 'LINK': return <LinkIcon size={20} className="text-blue-400" />;
 default: return <FileText size={20} className="text-student-muted" />;
 }
 };

 return (
 <div className="max-w-6xl mx-auto w-full px-4 pb-28 pt-8 sm:px-6 md:pt-12 relative">
 <div className="mb-10">
 <div className="inline-flex items-center gap-2 text-[10px] uppercase font-bold tracking-widest text-student-blue bg-student-blue-soft px-3 py-1.5 rounded-full border border-student-line mb-4">
 <FolderOpen size={14} /> Library
 </div>
 <h1 className="text-4xl font-bold text-student-navy tracking-tight mb-4">
 Resource Library
 </h1>
 <p className="text-student-muted text-lg">
 Download templates, scripts, and extra materials provided by your instructors.
 </p>
 </div>

 <div className="bg-student-surface border border-student-line rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(10,46,110,0.06)] mb-8">
 <div className="p-4 border-b border-student-line bg-student-raised flex items-center justify-between">
 <h2 className="font-bold text-student-navy">All Resources</h2>
 <div className="relative">
 <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-student-muted" />
 <input 
 type="text" 
 placeholder="Search library..." 
 className="bg-student-canvas border border-student-line rounded-xl py-2 pl-9 pr-4 text-sm text-student-navy placeholder-gray-500 focus:outline-none focus:border-brand-teal"
 />
 </div>
 </div>

 <div className="divide-y divide-student-line">
 {resources.length === 0 ? (
 <div className="p-12 text-center text-student-muted">
 <FolderOpen size={48} className="mx-auto mb-4 opacity-50" />
 <p>No resources have been uploaded to the library yet.</p>
 </div>
 ) : (
 resources.map(resource => (
 <div key={resource.id} className="p-4 hover:bg-student-raised transition-colors flex items-center justify-between group">
 <div className="flex items-center gap-4">
 <div className="w-10 h-10 rounded-xl bg-student-raised border border-student-line flex items-center justify-center">
 {getIcon(resource.type)}
 </div>
 <div>
 <h3 className="font-bold text-student-navy text-sm">{resource.title}</h3>
 <div className="flex items-center gap-2 text-xs text-student-muted mt-1">
 <span className="uppercase tracking-widest font-bold">{resource.type}</span>
 {resource.course && (
 <>
 <span>•</span>
 <span>{resource.course.title}</span>
 </>
 )}
 </div>
 </div>
 </div>
 <div className="flex items-center gap-3">
 <a href={resource.url} target="_blank" rel="noopener noreferrer" className="p-2 text-student-muted hover:text-student-blue bg-student-raised hover:bg-student-blue-soft rounded-lg transition-colors border border-student-line hover:border-student-line opacity-0 group-hover:opacity-100 flex items-center gap-2">
 <span className="text-xs font-bold hidden sm:block">Open</span>
 <Download size={16} />
 </a>
 </div>
 </div>
 ))
 )}
 </div>
 </div>
 </div>
 );
}
