'use client';

import React, { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import {
  bookOrUpdateAppointment,
  cancelAppointmentAction,
  getAvailableSlots,
  updateAppointmentStatus,
  updateBookingSettingsAction,
} from '@/app/(saas)/actions';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatWhatsAppUrl } from '@/lib/whatsapp';
import {
  formatInTimezone,
  weekdayOfDate,
  zonedDateString,
  type BookingSettings,
  type BookingSlot,
} from '@/lib/booking/availability';
import {
  Calendar,
  Clock,
  Video,
  User,
  Plus,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  ShieldCheck,
  X,
  Bell,
  RotateCcw,
  Check,
  CalendarDays,
  UserCheck,
  CalendarClock,
  Ban,
} from 'lucide-react';

interface AppointmentRecord {
  id: string;
  title?: string | null;
  scheduledAt: Date;
  durationMinutes: number;
  status: string;
  meetingUrl?: string | null;
  notes?: string | null;
  closerId?: string | null;
  reminderSent?: boolean;
  lead: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    buyingIntent?: number | null;
  };
  closer?: {
    id: string;
    name: string | null;
    email: string;
    image?: string | null;
  } | null;
}

interface AppointmentsClientProps {
  appointments: AppointmentRecord[];
  leads: Array<{ id: string; name: string; email: string; phone?: string | null }>;
  teamMembers: Array<{ id: string; role: string; user: { id: string; name: string | null; email: string } }>;
  currentUser: { id: string; name?: string | null; email: string };
  bookingSettings: BookingSettings;
  canEditBookingSettings: boolean;
  initialLeadId?: string;
  autoOpenBooking?: boolean;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TIMEZONE_OPTIONS = [
  'Africa/Lagos', 'Africa/Accra', 'Africa/Nairobi', 'Africa/Johannesburg',
  'Europe/London', 'America/New_York', 'UTC',
];

function addDaysToDateString(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return next.toISOString().slice(0, 10);
}

export default function AppointmentsClient({
  appointments,
  leads,
  teamMembers,
  currentUser,
  bookingSettings,
  canEditBookingSettings,
  initialLeadId,
  autoOpenBooking,
}: AppointmentsClientProps) {
  const timezone = bookingSettings.timezone;
  const [activeView, setActiveView] = useState<'AGENDA' | 'CALENDAR' | 'SYNC'>('AGENDA');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [showScheduleModal, setShowScheduleModal] = useState(Boolean(autoOpenBooking));
  const [editingAppointment, setEditingAppointment] = useState<AppointmentRecord | null>(null);
  const [isPending, startTransition] = useTransition();
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Booking form state
  const [selectedLeadId, setSelectedLeadId] = useState(initialLeadId || leads[0]?.id || '');
  const [apptTitle, setApptTitle] = useState('');
  const [bookingDate, setBookingDate] = useState(() => zonedDateString(new Date(), timezone));
  const [slots, setSlots] = useState<BookingSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlotIso, setSelectedSlotIso] = useState('');
  const [outsideHours, setOutsideHours] = useState(false);
  const [manualDateTime, setManualDateTime] = useState('');
  const [duration, setDuration] = useState(bookingSettings.defaultDurationMinutes);
  const [selectedCloserId, setSelectedCloserId] = useState(currentUser.id);
  const [notes, setNotes] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');

  // Booking-hours editor state (one window per day in this UI; the
  // service supports several, editing here keeps the first per day).
  const [settingsDraft, setSettingsDraft] = useState<BookingSettings>(bookingSettings);
  const [dayDraft, setDayDraft] = useState(() =>
    DAY_NAMES.map((_, dayOfWeek) => {
      const window = bookingSettings.windows.find((w) => w.dayOfWeek === dayOfWeek);
      return {
        enabled: Boolean(window),
        start: window?.start ?? '09:00',
        end: window?.end ?? '17:00',
      };
    }),
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const filteredAppointments = appointments.filter((appt) => {
    if (filterStatus === 'ALL') return true;
    return appt.status === filterStatus;
  });

  const loadSlots = useCallback(async () => {
    if (!showScheduleModal || outsideHours || !selectedCloserId || !bookingDate) return;
    setSlotsLoading(true);
    setSlotsError(null);
    try {
      const result = await getAvailableSlots({
        closerId: selectedCloserId,
        date: bookingDate,
        durationMinutes: Number(duration),
        excludeAppointmentId: editingAppointment?.id,
      });
      setSlots(result.slots);
      setSelectedSlotIso((prev) =>
        result.slots.some((s) => s.startIso === prev) ? prev : '',
      );
    } catch (err: any) {
      setSlots([]);
      setSlotsError(err.message || 'Could not load available slots');
    } finally {
      setSlotsLoading(false);
    }
  }, [showScheduleModal, outsideHours, selectedCloserId, bookingDate, duration, editingAppointment]);

  useEffect(() => {
    const timer = setTimeout(() => void loadSlots(), 0);
    return () => clearTimeout(timer);
  }, [loadSlots]);

  const openBookModal = () => {
    setEditingAppointment(null);
    setApptTitle('');
    setNotes('');
    setMeetingUrl('');
    setOutsideHours(false);
    setManualDateTime('');
    setSelectedSlotIso('');
    setBookingDate(zonedDateString(new Date(), timezone));
    setShowScheduleModal(true);
  };

  const openRescheduleModal = (appt: AppointmentRecord) => {
    setEditingAppointment(appt);
    setSelectedLeadId(appt.lead.id);
    setApptTitle(appt.title || '');
    setNotes(appt.notes || '');
    setMeetingUrl(appt.meetingUrl || '');
    setDuration(appt.durationMinutes);
    setSelectedCloserId(appt.closerId || currentUser.id);
    setOutsideHours(false);
    setManualDateTime('');
    setSelectedSlotIso('');
    setBookingDate(zonedDateString(new Date(appt.scheduledAt), timezone));
    setShowScheduleModal(true);
  };

  const handleStatusChange = (apptId: string, nextStatus: 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'NO_SHOW' | 'CANCELLED') => {
    startTransition(async () => {
      try {
        await updateAppointmentStatus(apptId, nextStatus);
        showToast(
          nextStatus === 'NO_SHOW'
            ? 'Marked as no-show. Up to two WhatsApp recovery messages are queued (stops if they rebook or opt out).'
            : `Meeting status marked as ${nextStatus}.`,
        );
      } catch (err: any) {
        alert(err.message || 'Failed to update status');
      }
    });
  };

  const handleCancel = (appt: AppointmentRecord) => {
    if (!window.confirm(`Cancel the appointment with ${appt.lead.name}? Queued reminders will stop.`)) return;
    startTransition(async () => {
      try {
        await cancelAppointmentAction(appt.id);
        showToast('Appointment cancelled and reminders stopped.');
      } catch (err: any) {
        alert(err.message || 'Failed to cancel appointment');
      }
    });
  };

  const handleCreateAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    const scheduledAtIso = outsideHours
      ? (manualDateTime ? new Date(manualDateTime).toISOString() : '')
      : selectedSlotIso;
    if (!selectedLeadId || !scheduledAtIso) {
      alert(outsideHours
        ? 'Please select a prospect and date/time'
        : 'Please select a prospect and an available slot');
      return;
    }

    startTransition(async () => {
      try {
        const lead = leads.find((l) => l.id === selectedLeadId);
        await bookOrUpdateAppointment({
          id: editingAppointment?.id,
          leadId: selectedLeadId,
          title: apptTitle || `Sales Presentation with ${lead?.name || 'Prospect'}`,
          scheduledAt: scheduledAtIso,
          durationMinutes: Number(duration),
          notes,
          closerId: selectedCloserId,
          meetingUrl: meetingUrl.trim() || undefined,
          allowOutsideAvailability: outsideHours,
        });
        setShowScheduleModal(false);
        setEditingAppointment(null);
        showToast(editingAppointment
          ? '✅ Appointment rescheduled. Reminders re-queued for the new time.'
          : '✅ Appointment booked in CloseCraft. WhatsApp reminders queued.');
      } catch (err: any) {
        alert(err.message || 'Failed to book appointment');
        void loadSlots();
      }
    });
  };

  const handleSaveSettings = () => {
    const windows = dayDraft
      .map((day, dayOfWeek) => ({ dayOfWeek, start: day.start, end: day.end, enabled: day.enabled }))
      .filter((day) => day.enabled)
      .map(({ dayOfWeek, start, end }) => ({ dayOfWeek, start, end }));
    startTransition(async () => {
      try {
        const result = await updateBookingSettingsAction({ ...settingsDraft, windows });
        setSettingsDraft(result.settings);
        showToast('Booking hours saved.');
      } catch (err: any) {
        alert(err.message || 'Failed to save booking hours');
      }
    });
  };

  const [renderNowMs] = useState(() => Date.now());
  const upcomingCount = appointments.filter(
    (a) => (a.status === 'CONFIRMED' || a.status === 'SCHEDULED') && new Date(a.scheduledAt).getTime() >= renderNowMs,
  ).length;
  const completedCount = appointments.filter((a) => a.status === 'COMPLETED').length;
  const noShowCount = appointments.filter((a) => a.status === 'NO_SHOW').length;

  // This week's Mon–Fri columns in the booking timezone, with the
  // appointments that actually fall on each local date.
  const weekColumns = useMemo(() => {
    const today = zonedDateString(new Date(), timezone);
    const mondayOffset = (weekdayOfDate(today) + 6) % 7;
    const monday = addDaysToDateString(today, -mondayOffset);
    return [0, 1, 2, 3, 4].map((i) => {
      const date = addDaysToDateString(monday, i);
      return {
        date,
        dayName: DAY_NAMES[weekdayOfDate(date)],
        items: appointments.filter(
          (a) => a.status !== 'CANCELLED' && zonedDateString(new Date(a.scheduledAt), timezone) === date,
        ),
      };
    });
  }, [appointments, timezone]);

  const reminderOffsetsLabel = bookingSettings.reminderOffsetsMinutes
    .map((m) => (m >= 60 ? `${m / 60}h` : `${m}m`))
    .join(' and ');

  return (
    <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto pb-16 font-sans">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl bg-[#121c1a] border border-[#248277]/40 text-white shadow-2xl flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 size={18} className="text-[#45bfae]" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Operational Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-6">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <span className="text-2xl md:text-3xl font-serif font-bold text-white tracking-tight">
              Appointments & Calendar
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#248277]/15 border border-[#248277]/30 text-xs font-bold text-[#45bfae]">
              <span className="w-2 h-2 rounded-full bg-[#45bfae] animate-pulse"></span>
              CloseCraft Calendar
            </span>
          </div>
          <p className="text-xs md:text-sm text-gray-400">
            Native booking in {timezone}: pick from real available slots — double-booking is blocked.
            Google Calendar sync is not available yet, so add your own meeting link when booking.
          </p>
        </div>

        <button
          type="button"
          onClick={openBookModal}
          className="px-5 py-2.5 rounded-xl bg-[#45bfae] hover:bg-[#5cd4c3] text-[#0f1214] font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-[#248277]/20 transition-all"
        >
          <Plus size={16} />
          <span>Schedule Appointment</span>
        </button>
      </div>

      {/* 4-KPI Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#0f1214] border border-white/5 shadow-md">
          <div className="text-xs text-gray-400 mb-1 flex items-center gap-1.5 font-medium">
            <Calendar size={14} className="text-[#45bfae]" />
            <span>Upcoming Demos</span>
          </div>
          <div className="text-2xl font-serif font-bold text-white">{upcomingCount}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">Scheduled or confirmed, still ahead</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0f1214] border border-white/5 shadow-md">
          <div className="text-xs text-gray-400 mb-1 flex items-center gap-1.5 font-medium">
            <CheckCircle2 size={14} className="text-emerald-400" />
            <span>Completed Calls</span>
          </div>
          <div className="text-2xl font-serif font-bold text-white">{completedCount}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">Last 30 days</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#121c1a] border border-[#248277]/30 shadow-md">
          <div className="text-xs text-[#45bfae] mb-1 flex items-center gap-1.5 font-semibold">
            <ShieldCheck size={14} />
            <span>Anti-No-Show Shield</span>
          </div>
          <div className="text-2xl font-serif font-bold text-white">{reminderOffsetsLabel}</div>
          <div className="text-[11px] text-gray-400 mt-0.5">WhatsApp reminders queued before each call</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0f1214] border border-white/5 shadow-md">
          <div className="text-xs text-gray-400 mb-1 flex items-center gap-1.5 font-medium">
            <Bell size={14} className="text-amber-400" />
            <span>No-Show Incidents</span>
          </div>
          <div className="text-2xl font-serif font-bold text-white">{noShowCount}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">Marked as no-show (last 30 days)</div>
        </div>
      </div>

      {/* View Switcher & Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0a0d12] p-2 rounded-2xl border border-white/5 shadow-sm">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveView('AGENDA')}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 ${
              activeView === 'AGENDA'
                ? 'bg-[#248277] text-white shadow-md'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <CalendarDays size={15} />
            <span>Upcoming Agenda</span>
            <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[#45bfae] text-[10px] font-mono">
              {appointments.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('CALENDAR')}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 ${
              activeView === 'CALENDAR'
                ? 'bg-[#248277] text-white shadow-md'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Calendar size={15} />
            <span>Weekly Distribution</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('SYNC')}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 ${
              activeView === 'SYNC'
                ? 'bg-[#248277] text-white shadow-md'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <RotateCcw size={15} />
            <span>Calendar & Reminders</span>
          </button>
        </div>

        {activeView === 'AGENDA' && (
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            {['ALL', 'CONFIRMED', 'SCHEDULED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilterStatus(status)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                  filterStatus === status
                    ? 'bg-white/10 text-white font-bold border border-white/15'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {status.charAt(0) + status.slice(1).toLowerCase().replace('_', '-')}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Agenda */}
      {activeView === 'AGENDA' && (
        <div className="space-y-3">
          {filteredAppointments.length === 0 ? (
            <EmptyState
              title="No appointments here yet"
              description="Book your first sales discovery call from an available slot."
              icon="Calendar"
              action={{
                label: 'Schedule Appointment',
                onClick: openBookModal,
              }}
            />
          ) : (
            filteredAppointments.map((appt) => {
              const dateObj = new Date(appt.scheduledAt);
              const whenLabel = formatInTimezone(dateObj, timezone);
              const closerName = appt.closer?.name || appt.closer?.email?.split('@')[0] || 'Unassigned Rep';
              const isActive = appt.status === 'CONFIRMED' || appt.status === 'SCHEDULED';
              const isCompleted = appt.status === 'COMPLETED';
              const isNoShow = appt.status === 'NO_SHOW';

              return (
                <div
                  key={appt.id}
                  className="p-5 rounded-2xl bg-[#0f1214] border border-white/5 hover:border-[#248277]/40 shadow-sm transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-24 p-2.5 rounded-xl bg-[#121c1a] border border-[#248277]/30 flex flex-col items-center justify-center text-center shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#45bfae]">
                        {new Intl.DateTimeFormat('en-GB', { timeZone: timezone, weekday: 'short', day: 'numeric', month: 'short' }).format(dateObj)}
                      </span>
                      <span className="text-sm font-bold text-white font-mono">
                        {new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(dateObj)}
                      </span>
                      <span className="text-[9px] text-gray-500 font-mono">{appt.durationMinutes}m · {timezone}</span>
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-serif font-bold text-base text-white">
                          {appt.title || `Discovery Call with ${appt.lead.name}`}
                        </h3>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          isActive
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : isCompleted
                            ? 'bg-[#248277]/20 text-[#45bfae] border border-[#248277]/30'
                            : isNoShow
                            ? 'bg-red-500/10 text-red-400 border border-red-500/20'
                            : 'bg-white/5 text-gray-400'
                        }`}>
                          {appt.status}
                        </span>
                        {appt.reminderSent && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/5 text-gray-300 border border-white/10">
                            Reminder sent
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-gray-400 mt-1.5">
                        <span className="font-medium text-white flex items-center gap-1">
                          <User size={13} className="text-[#45bfae]" />
                          <span>{appt.lead.name}</span>
                        </span>
                        <span>•</span>
                        <span className="font-mono">{appt.lead.email}</span>
                        {appt.lead.phone && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-gray-300">{appt.lead.phone}</span>
                          </>
                        )}
                        <span>•</span>
                        <span className="text-[#45bfae] font-medium flex items-center gap-1">
                          <UserCheck size={13} />
                          <span>Closer: {closerName}</span>
                        </span>
                      </div>

                      {appt.notes && (
                        <p className="text-[11px] text-gray-400 mt-2 italic bg-black/40 px-2.5 py-1 rounded-lg border border-white/5 inline-block">
                          Note: {appt.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-end md:self-center shrink-0">
                    {appt.meetingUrl && isActive && (
                      <a
                        href={appt.meetingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3.5 py-2 rounded-xl bg-[#248277] hover:bg-[#2e9c8f] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <Video size={14} />
                        <span>Join Video Call</span>
                        <ExternalLink size={12} />
                      </a>
                    )}

                    {isActive && (
                      <>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => openRescheduleModal(appt)}
                          className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white text-xs font-semibold transition-colors flex items-center gap-1 border border-white/5"
                        >
                          <CalendarClock size={14} className="text-[#45bfae]" />
                          <span>Reschedule</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleStatusChange(appt.id, 'COMPLETED')}
                          className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white text-xs font-semibold transition-colors flex items-center gap-1 border border-white/5"
                        >
                          <Check size={14} className="text-emerald-400" />
                          <span>Complete</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleCancel(appt)}
                          className="px-3 py-2 rounded-xl bg-white/5 hover:bg-red-500/10 text-gray-300 hover:text-red-300 text-xs font-semibold transition-colors flex items-center gap-1 border border-white/5"
                        >
                          <Ban size={14} />
                          <span>Cancel</span>
                        </button>
                      </>
                    )}

                    {appt.lead.phone && isActive && (
                      <a
                        href={formatWhatsAppUrl(
                          appt.lead.phone,
                          `Hi ${appt.lead.name}, looking forward to our appointment on ${whenLabel}.${appt.meetingUrl ? ` Meeting link: ${appt.meetingUrl}` : ''}`,
                        ) || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-xl bg-emerald-600/10 text-emerald-400 hover:bg-emerald-600/20 border border-emerald-500/20 transition-colors"
                        title="Send WhatsApp Reminder"
                      >
                        <MessageSquare size={16} />
                      </a>
                    )}

                    <select
                      value={appt.status}
                      onChange={(e) => handleStatusChange(appt.id, e.target.value as any)}
                      disabled={isPending}
                      aria-label="Appointment status"
                      className="h-8 px-2 bg-black/50 border border-white/10 text-gray-300 rounded-lg text-[11px] focus:outline-none focus:border-[#45bfae]"
                    >
                      <option value="SCHEDULED">Scheduled</option>
                      <option value="CONFIRMED">Confirmed</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="NO_SHOW">No-Show</option>
                      <option value="CANCELLED">Cancelled</option>
                    </select>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Weekly view: real local dates, real appointments */}
      {activeView === 'CALENDAR' && (
        <div className="p-6 rounded-2xl bg-[#0f1214] border border-white/5 shadow-md space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-white/5">
            <div>
              <h3 className="font-serif font-bold text-base text-white">This Week ({timezone})</h3>
              <p className="text-xs text-gray-400">Appointments by the day they actually fall on</p>
            </div>
            <span className="font-mono text-xs text-[#45bfae] font-bold">
              {upcomingCount} Upcoming Sessions
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {weekColumns.map((column) => (
              <div key={column.date} className="p-4 rounded-xl bg-[#0a0d12] border border-white/5 flex flex-col min-h-[160px]">
                <div className="flex items-center justify-between border-b border-white/5 pb-2 mb-2">
                  <span className="font-bold text-xs text-white">{column.dayName}</span>
                  <span className="text-[10px] text-gray-500 font-mono">{column.date.slice(5)}</span>
                </div>
                <div className="space-y-2 flex-1">
                  {column.items.map((a) => (
                    <div key={a.id} className="p-2.5 rounded-lg bg-[#121c1a] border border-[#248277]/30 text-[11px]">
                      <div className="font-bold text-white truncate">{a.lead.name}</div>
                      <div className="text-[10px] text-[#45bfae] font-mono">
                        {new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(a.scheduledAt))}
                        {' · '}{a.status}
                      </div>
                    </div>
                  ))}
                  {column.items.length === 0 && (
                    <div className="h-full flex items-center justify-center text-gray-600 text-[11px] italic">
                      No appointments
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Booking hours, reminders, honest sync state */}
      {activeView === 'SYNC' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-2xl bg-[#0f1214] border border-white/5 shadow-md space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#248277]/20 text-[#45bfae] flex items-center justify-center">
                <Clock size={20} />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-white">Booking Hours</h3>
                <span className="text-[10px] font-bold uppercase font-mono px-2 py-0.5 rounded bg-white/5 text-gray-400">
                  {settingsDraft.timezone}
                </span>
              </div>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed">
              Slots are offered inside these windows only, and a closer can never be double-booked.
              {!canEditBookingSettings && ' Only a workspace owner or admin can change them.'}
            </p>

            <div className="space-y-2">
              {DAY_NAMES.map((dayName, dayOfWeek) => (
                <div key={dayName} className="flex items-center gap-2 text-xs">
                  <label className="flex items-center gap-2 w-28 text-gray-300">
                    <input
                      type="checkbox"
                      checked={dayDraft[dayOfWeek].enabled}
                      disabled={!canEditBookingSettings}
                      onChange={(e) => setDayDraft((prev) => prev.map((d, i) => i === dayOfWeek ? { ...d, enabled: e.target.checked } : d))}
                      className="accent-[#45bfae]"
                    />
                    {dayName}
                  </label>
                  <input
                    type="time"
                    value={dayDraft[dayOfWeek].start}
                    disabled={!canEditBookingSettings || !dayDraft[dayOfWeek].enabled}
                    onChange={(e) => setDayDraft((prev) => prev.map((d, i) => i === dayOfWeek ? { ...d, start: e.target.value } : d))}
                    className="h-8 px-2 bg-[#161a1d] text-white rounded-lg border border-white/10 font-mono disabled:opacity-40"
                  />
                  <span className="text-gray-500">to</span>
                  <input
                    type="time"
                    value={dayDraft[dayOfWeek].end}
                    disabled={!canEditBookingSettings || !dayDraft[dayOfWeek].enabled}
                    onChange={(e) => setDayDraft((prev) => prev.map((d, i) => i === dayOfWeek ? { ...d, end: e.target.value } : d))}
                    className="h-8 px-2 bg-[#161a1d] text-white rounded-lg border border-white/10 font-mono disabled:opacity-40"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="text-gray-400">
                Timezone
                <select
                  value={settingsDraft.timezone}
                  disabled={!canEditBookingSettings}
                  onChange={(e) => setSettingsDraft((prev) => ({ ...prev, timezone: e.target.value }))}
                  className="mt-1 w-full h-8 px-2 bg-[#161a1d] text-white rounded-lg border border-white/10 disabled:opacity-40"
                >
                  {TIMEZONE_OPTIONS.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </select>
              </label>
              <label className="text-gray-400">
                Slot step (min)
                <input
                  type="number" min={5} max={240} step={5}
                  value={settingsDraft.slotMinutes}
                  disabled={!canEditBookingSettings}
                  onChange={(e) => setSettingsDraft((prev) => ({ ...prev, slotMinutes: Number(e.target.value) }))}
                  className="mt-1 w-full h-8 px-2 bg-[#161a1d] text-white rounded-lg border border-white/10 disabled:opacity-40"
                />
              </label>
              <label className="text-gray-400">
                Min notice (min)
                <input
                  type="number" min={0} max={10080} step={15}
                  value={settingsDraft.minNoticeMinutes}
                  disabled={!canEditBookingSettings}
                  onChange={(e) => setSettingsDraft((prev) => ({ ...prev, minNoticeMinutes: Number(e.target.value) }))}
                  className="mt-1 w-full h-8 px-2 bg-[#161a1d] text-white rounded-lg border border-white/10 disabled:opacity-40"
                />
              </label>
            </div>

            {canEditBookingSettings && (
              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={isPending}
                className="px-4 py-2 rounded-xl bg-[#45bfae] hover:bg-[#5cd4c3] text-[#0f1214] font-bold text-xs disabled:opacity-50"
              >
                {isPending ? 'Saving...' : 'Save Booking Hours'}
              </button>
            )}
          </div>

          <div className="space-y-6">
            <div className="p-6 rounded-2xl bg-[#121c1a] border border-[#248277]/30 shadow-md space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                  <Bell size={20} />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base text-white">Reminders</h3>
                  <span className="text-[10px] font-bold uppercase font-mono px-2 py-0.5 rounded bg-white/5 text-gray-400">
                    Queued automatically
                  </span>
                </div>
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">
                When you book, WhatsApp reminders are queued for {reminderOffsetsLabel} before the call
                and sent when due — if the lead has a phone number, has not opted out, and your
                workspace WhatsApp is connected. Rescheduling re-queues them; cancelling stops them.
                Marking a no-show queues at most two recovery messages, which stop if the lead rebooks.
                The WhatsApp button on each appointment still lets you send one yourself any time.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-[#0f1214] border border-white/5 shadow-md space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#248277]/20 text-[#45bfae] flex items-center justify-center">
                  <Calendar size={20} />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base text-white">Calendar Synchronization</h3>
                  <span className="text-[10px] font-bold uppercase font-mono px-2 py-0.5 rounded bg-white/5 text-gray-400">
                    Not available yet
                  </span>
                </div>
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">
                Google Calendar sync is not connected yet, so appointments are stored in CloseCraft only
                and are not added to Google Calendar. Add your own meeting link (Meet, Zoom or Teams)
                when you book, and it will show on the appointment for you and your prospect.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Schedule / Reschedule Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-[#0f1214] border border-white/10 rounded-2xl p-6 shadow-2xl animate-in zoom-in-95 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/5">
              <div>
                <h3 className="font-serif font-bold text-base text-white">
                  {editingAppointment ? 'Reschedule Appointment' : 'Schedule Sales Presentation'}
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  {editingAppointment
                    ? `Move the call with ${editingAppointment.lead.name} to an available slot (${timezone}).`
                    : `Pick an available slot in ${timezone}. Paste your own meeting link if you have one.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setShowScheduleModal(false); setEditingAppointment(null); }}
                className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-white/5"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  Select Prospect / Lead
                </label>
                <select
                  value={selectedLeadId}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  disabled={Boolean(editingAppointment)}
                  className="w-full h-10 px-3 bg-[#161a1d] text-white text-xs rounded-xl border border-white/10 focus:outline-none focus:border-[#45bfae] disabled:opacity-60"
                  required
                >
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  Assigned Closer / Setter
                </label>
                <select
                  value={selectedCloserId}
                  onChange={(e) => setSelectedCloserId(e.target.value)}
                  className="w-full h-10 px-3 bg-[#161a1d] text-white text-xs rounded-xl border border-white/10 focus:outline-none focus:border-[#45bfae]"
                >
                  {teamMembers.map((m) => (
                    <option key={m.user.id} value={m.user.id}>
                      {m.user.name || m.user.email} ({m.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  Meeting Title (Optional)
                </label>
                <input
                  type="text"
                  value={apptTitle}
                  onChange={(e) => setApptTitle(e.target.value)}
                  placeholder="e.g. Executive Revenue Demo"
                  className="w-full h-10 px-3 bg-[#161a1d] text-white text-xs rounded-xl border border-white/10 focus:outline-none focus:border-[#45bfae]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                    Date ({timezone})
                  </label>
                  <input
                    type="date"
                    value={bookingDate}
                    min={zonedDateString(new Date(), timezone)}
                    max={addDaysToDateString(zonedDateString(new Date(), timezone), bookingSettings.horizonDays)}
                    onChange={(e) => setBookingDate(e.target.value)}
                    disabled={outsideHours}
                    className="w-full h-10 px-3 bg-[#161a1d] text-white text-xs rounded-xl border border-white/10 focus:outline-none focus:border-[#45bfae] font-mono disabled:opacity-40"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                    Duration
                  </label>
                  <select
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-[#161a1d] text-white text-xs rounded-xl border border-white/10 focus:outline-none focus:border-[#45bfae]"
                  >
                    <option value={15}>15 Minutes</option>
                    <option value={30}>30 Minutes</option>
                    <option value={45}>45 Minutes</option>
                    <option value={60}>60 Minutes</option>
                  </select>
                </div>
              </div>

              {!outsideHours && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                    Available Slots
                  </label>
                  {slotsLoading ? (
                    <p className="text-xs text-gray-400">Loading available slots…</p>
                  ) : slotsError ? (
                    <p className="text-xs text-red-300">{slotsError}</p>
                  ) : slots.length === 0 ? (
                    <p className="text-xs text-gray-400">
                      No available slots that day (outside booking hours, fully booked, or inside the
                      {' '}{bookingSettings.minNoticeMinutes}-minute minimum notice). Try another date.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                      {slots.map((slot) => (
                        <button
                          key={slot.startIso}
                          type="button"
                          onClick={() => setSelectedSlotIso(slot.startIso)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold border transition-all ${
                            selectedSlotIso === slot.startIso
                              ? 'bg-[#45bfae] text-[#0f1214] border-[#45bfae]'
                              : 'bg-[#161a1d] text-gray-200 border-white/10 hover:border-[#45bfae]/60'
                          }`}
                        >
                          {slot.localTime}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-gray-300">
                <input
                  type="checkbox"
                  checked={outsideHours}
                  onChange={(e) => setOutsideHours(e.target.checked)}
                  className="accent-[#45bfae]"
                />
                Book outside booking hours (manual time — overlap still blocked)
              </label>

              {outsideHours && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                    Date & Time (your device timezone)
                  </label>
                  <input
                    type="datetime-local"
                    value={manualDateTime}
                    onChange={(e) => setManualDateTime(e.target.value)}
                    className="w-full h-10 px-3 bg-[#161a1d] text-white text-xs rounded-xl border border-white/10 focus:outline-none focus:border-[#45bfae] font-mono"
                    required={outsideHours}
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  Meeting Link (Optional — your own Meet/Zoom/Teams link)
                </label>
                <input
                  type="url"
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                  placeholder="https://meet.google.com/…"
                  className="w-full h-10 px-3 bg-[#161a1d] text-white text-xs rounded-xl border border-white/10 focus:outline-none focus:border-[#45bfae]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  Internal Briefing Notes
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Key objections to address or pricing tier to propose."
                  rows={2}
                  className="w-full p-3 bg-[#161a1d] text-white text-xs rounded-xl border border-white/10 focus:outline-none focus:border-[#45bfae]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => { setShowScheduleModal(false); setEditingAppointment(null); }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending || (!outsideHours && !selectedSlotIso)}
                  className="px-5 py-2 rounded-xl bg-[#45bfae] hover:bg-[#5cd4c3] text-[#0f1214] font-bold text-xs shadow-md transition-all disabled:opacity-50"
                >
                  {isPending ? 'Scheduling...' : editingAppointment ? 'Reschedule Appointment' : 'Schedule Appointment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
