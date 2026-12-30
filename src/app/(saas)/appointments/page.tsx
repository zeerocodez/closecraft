import React from 'react';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { redirect } from 'next/navigation';
import { getBookingSettings } from '@/lib/booking/service';
import AppointmentsClient from './AppointmentsClient';

export const metadata = {
  title: 'Appointment Operations & Calendar | CloseCraft HQ',
  description: 'Native CloseCraft booking: availability windows, no double-booking, WhatsApp reminders, your own meeting links. Google Calendar sync is not available yet.',
};

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams?: Promise<{ leadId?: string; book?: string }>;
}) {
  const params = (await searchParams) || {};
  const session = await auth();
  if (!session?.user) {
    redirect('/login');
  }

  const organizationId = session.organizationId;
  if (!organizationId) {
    redirect('/login');
  }

  // Appointments for this organization: recent past (for no-show /
  // completed review) plus everything upcoming.
  const appointments = await db.appointment.findMany({
    where: {
      organizationId,
      scheduledAt: { gte: new Date(new Date().setDate(new Date().getDate() - 30)) },
    },
    include: {
      lead: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          buyingIntent: true,
        }
      },
      closer: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
        }
      }
    },
    orderBy: { scheduledAt: 'asc' },
    take: 300,
  });

  // Fetch leads so user can schedule an appointment for any prospect
  const leads = await db.lead.findMany({
    where: { organizationId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });

  // Fetch team members
  const teamMembers = await db.organizationMember.findMany({
    where: { organizationId },
    include: {
      user: {
        select: { id: true, name: true, email: true }
      }
    },
    orderBy: { createdAt: 'asc' }
  });

  // Fetch caller's membership (also gates booking-hours editing)
  const member = await db.organizationMember.findFirst({
    where: { userId: session.user.id, organizationId }
  });
  if (!member) {
    redirect('/login');
  }

  const bookingSettings = await getBookingSettings(organizationId);

  return (
    <div className="w-full h-full p-4 md:p-6 max-w-[1600px] mx-auto">
      <AppointmentsClient
        appointments={appointments}
        leads={leads}
        teamMembers={teamMembers}
        currentUser={{
          id: session.user.id,
          name: session.user.name,
          email: session.user.email || '',
        }}
        bookingSettings={bookingSettings}
        initialLeadId={leads.some((l) => l.id === params.leadId) ? params.leadId : undefined}
        autoOpenBooking={params.book === '1' && leads.some((l) => l.id === params.leadId)}
        canEditBookingSettings={member.role === 'OWNER' || member.role === 'ADMIN'}
      />
    </div>
  );
}
