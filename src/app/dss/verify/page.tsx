'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, ShieldCheck } from 'lucide-react';
import DSSPublicHeader from '@/components/dss/DSSPublicHeader';
import DSSPublicFooter from '@/components/dss/DSSPublicFooter';

export default function CertificateVerificationPage() {
 const [code, setCode] = useState('');
 const router = useRouter();

 const handleVerify = (e: React.FormEvent) => {
 e.preventDefault();
 if (code.trim()) {
 router.push(`/dss/verify/${encodeURIComponent(code.trim())}`);
 }
 };

 return (
 <div className="min-h-screen bg-canvas text-gray-300 relative font-sans flex flex-col">
 <DSSPublicHeader />

 <main className="flex-1 flex flex-col items-center justify-center px-6 py-20 relative">
 <div className="bg-dot-grid-lg absolute inset-0 opacity-[0.03] pointer-events-none"></div>
 
 <div className="w-full max-w-xl relative z-10">
 <div className="text-center mb-10">
 <ShieldCheck size={48} className="text-dss-green mx-auto mb-6 opacity-80" />
 <h1 className="text-4xl md:text-5xl font-bold text-white mb-4">Verify a Certificate</h1>
 <p className="text-gray-400 text-lg">
 Enter the unique certificate ID found on the digital or printed certificate to verify its authenticity.
 </p>
 </div>

 <form onSubmit={handleVerify} className="bg-dss-field p-8 rounded-2xl border border-white/5 shadow-2xl">
 <div className="mb-6 relative">
 <label htmlFor="code" className="block text-sm font-bold text-gray-400 mb-2 uppercase tracking-wide">Certificate ID</label>
 <div className="relative">
 <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={20} />
 <input
 id="code"
 type="text"
 value={code}
 onChange={(e) => setCode(e.target.value)}
 placeholder="e.g. DSS-2026-X79AB9"
 className="w-full bg-canvas border border-gray-700 focus:border-dss-green rounded-xl py-4 pl-12 pr-4 text-white text-lg transition-colors outline-none font-mono"
 required
 />
 </div>
 </div>
 <button
 type="submit"
 disabled={!code.trim()}
 className="w-full py-4 bg-dss-green hover:bg-dss-green-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl transition-all shadow-lg shadow-dss-green/20 flex items-center justify-center gap-2 text-lg"
 >
 Check Records
 </button>
 </form>
 
 <p className="text-center text-sm text-gray-500 mt-8">
 This verification checks the certificate record held by Zeerocodes Automation Limited, operator of Digital Sales School.
 </p>
 </div>
 </main>
 <DSSPublicFooter />
 </div>
 );
}
