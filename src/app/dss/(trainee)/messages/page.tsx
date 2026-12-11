import React from 'react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { MessageSquare, Inbox, Search } from 'lucide-react';

export default async function MessagesPage() {
 const session = await auth();
 if (!session?.user?.id) return null;

 return (
 <div className="max-w-6xl mx-auto w-full h-[calc(100vh-4rem)] p-4 md:p-8">
 <div className="bg-student-raised border border-student-line rounded-2xl h-full flex overflow-hidden shadow-[0_1px_2px_rgba(10,46,110,0.06)]">
 
 {/* Sidebar List */}
 <div className="w-1/3 border-r border-student-line bg-student-canvas flex flex-col">
 <div className="p-4 border-b border-student-line">
 <h2 className="text-lg font-bold text-student-navy mb-4">Messages</h2>
 <div className="relative">
 <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-student-muted" />
 <input 
 type="text" 
 placeholder="Search conversations..." 
 className="w-full bg-student-canvas border border-student-line rounded-xl py-2 pl-9 pr-4 text-sm text-student-navy placeholder-gray-500 focus:outline-none focus:border-brand-teal"
 />
 </div>
 </div>
 
 <div className="flex-1 overflow-y-auto p-2">
 <div className="text-center p-8">
 <Inbox size={32} className="text-student-muted mx-auto mb-2" />
 <p className="text-sm text-student-muted">No active conversations</p>
 </div>
 </div>
 </div>
 
 {/* Chat Area */}
 <div className="flex-1 flex flex-col items-center justify-center bg-student-surface relative">
 <div className="bg-dot-grid absolute inset-0 opacity-[0.02]"></div>
 <div className="z-10 text-center">
 <div className="w-16 h-16 rounded-full bg-student-raised flex items-center justify-center text-student-muted mb-4 mx-auto border border-student-line">
 <MessageSquare size={24} />
 </div>
 <h3 className="text-xl font-bold text-student-navy mb-2">Your Inbox</h3>
 <p className="text-student-muted max-w-sm">Select a conversation to start messaging your instructors, faculty, or peers.</p>
 </div>
 </div>

 </div>
 </div>
 );
}
