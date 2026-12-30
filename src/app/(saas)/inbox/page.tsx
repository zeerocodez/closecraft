import React from 'react';
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from 'next/navigation';
import InboxClient from './InboxClient';
import { MessageSquare, Sparkles, ShieldCheck } from 'lucide-react';

export const metadata = {
  title: 'Inbox — Reply, Qualify, Book | CloseCraft HQ',
  description: 'Every enquiry in one place. Follow the steps at the top of each conversation: reply, qualify, book.',
};

export default async function InboxPage({
  searchParams,
}: {
  searchParams?: Promise<{ leadId?: string }>;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect('/login');
  }

  const organizationId = (session as any).organizationId;
  if (!organizationId) {
    redirect("/login");
  }

  // Fetch leads for this tenant with assignedUser, deals, conversations, and pending revenueActions
  const [leads, members] = await Promise.all([
    db.lead.findMany({
      where: { organizationId },
      include: {
        assignedUser: {
          select: {
            id: true,
            name: true,
            email: true,
          }
        },
        deals: true,
        conversations: {
          include: {
            messages: {
              orderBy: { createdAt: 'desc' }
            }
          }
        },
        appointments: {
          where: { status: { notIn: ['CANCELLED', 'NO_SHOW'] } },
          orderBy: { scheduledAt: 'asc' },
          take: 3,
          select: { id: true, status: true, scheduledAt: true },
        },
        qualificationData: {
          select: { budget: true, need: true, timeline: true, authority: true },
        },
        revenueActions: {
          where: { status: 'PENDING' },
          orderBy: { priority: 'desc' },
          take: 1
        }
      },
      orderBy: { updatedAt: 'desc' }
    }),
    db.organizationMember.findMany({
      where: { organizationId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          }
        }
      },
      orderBy: { createdAt: 'asc' }
    })
  ]);

  const teamMembers = members.map((m) => ({
    id: m.userId,
    name: m.user.name || m.user.email?.split('@')[0] || 'Team Member',
    email: m.user.email,
    role: m.role,
  }));

  // Deep links from Overview / revenue leaks carry ?leadId= — honour it
  // so the person lands on that enquiry, not whichever lead is newest.
  // Only ids inside this workspace's own lead list are accepted.
  const requestedLeadId = searchParams ? (await searchParams)?.leadId : undefined;
  const initialLeadId =
    requestedLeadId && leads.some((lead) => lead.id === requestedLeadId)
      ? requestedLeadId
      : undefined;

  return (
    <div className="flex flex-col gap-3 w-full lg:h-[calc(100dvh-8.5rem)] min-h-[580px] p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-row items-center justify-between gap-4 border-b border-outline-variant/30 pb-3 shrink-0">
        <div>
          <div className="inline-flex items-center gap-2 text-[10px] uppercase font-bold tracking-widest text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20 mb-1 shadow-xs">
            <MessageSquare size={12} />
            <span>Reply → Qualify → Book</span>
          </div>
          <h1 className="text-xl md:text-2xl font-heading font-extrabold text-on-surface tracking-tight">
            Inbox
          </h1>
          <p className="text-sm text-on-surface-variant mt-0.5">Pick a conversation, then follow <strong>Your next step</strong> at the top. One clear action at a time.</p>
        </div>

        {/* Security & Tenant Badge */}
        <div className="flex items-center gap-2 text-xs text-on-surface-variant font-mono">
          <ShieldCheck size={14} className="text-emerald-400" />
          <span className="hidden sm:inline">WhatsApp &bull; Meta Ads &bull; Web enquiries, one place</span>
        </div>
      </div>

      {/* Main Inbox Client */}
      <InboxClient initialLeads={leads} teamMembers={teamMembers} currentUserId={session.user.id} initialLeadId={initialLeadId} />
    </div>
  );
}
