import React from 'react';
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from 'next/navigation';
import InboxClient from './InboxClient';
import { MessageSquare, ShieldCheck } from 'lucide-react';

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
    isAvailable: m.isAvailable,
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
    <div className="flex h-full min-h-0 w-full flex-col gap-2 p-2 sm:p-3">
      {/* Compact header — one row. The thread gets the height, not chrome. */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-1">
        <h1 className="inline-flex items-center gap-2 text-lg font-heading font-extrabold tracking-tight text-on-surface">
          <MessageSquare size={18} className="text-emerald-400" /> Inbox
        </h1>
        <span className="hidden rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-emerald-400 sm:inline">
          Reply → Qualify → Book
        </span>
        <p className="hidden min-w-0 flex-1 truncate text-sm text-on-surface-variant lg:block">
          Pick a conversation, reply, qualify, then <strong>Book call</strong> at the top.
        </p>
        <span className="ml-auto hidden items-center gap-1.5 text-xs text-on-surface-variant md:inline-flex">
          <ShieldCheck size={14} className="text-emerald-400" />
          WhatsApp &bull; Meta Ads &bull; Web enquiries, one place
        </span>
      </div>

      {/* Main Inbox Client */}
      <InboxClient initialLeads={leads} teamMembers={teamMembers} currentUserId={session.user.id} initialLeadId={initialLeadId} />
    </div>
  );
}
