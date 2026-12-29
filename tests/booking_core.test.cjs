const { describe, it: test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let booking;
before(async () => {
  // Pure module, no imports: Node's type stripping loads it directly.
  booking = await import(pathToFileURL(path.join(ROOT, 'src/lib/booking/availability.ts')).href);
});

// 2026-12-29 is a Tuesday. "Now" pinned to Monday 2026-12-28 08:00 Lagos.
const NOW = new Date('2026-12-28T07:00:00.000Z');

describe('Native booking core: availability & slots', () => {
  test('defaults are Africa/Lagos, Mon-Fri 09:00-17:00, 24h+1h reminders', () => {
    const s = booking.parseBookingSettings(null);
    assert.equal(s.timezone, 'Africa/Lagos');
    assert.deepEqual(s.windows.map((w) => w.dayOfWeek), [1, 2, 3, 4, 5]);
    assert.ok(s.windows.every((w) => w.start === '09:00' && w.end === '17:00'));
    assert.deepEqual(s.reminderOffsetsMinutes, [1440, 60]);
  });

  test('malformed stored settings fall back instead of opening the calendar', () => {
    const s = booking.parseBookingSettings({
      booking: { timezone: 'Not/AZone', windows: [{ dayOfWeek: 9, start: 'x', end: 'y' }] },
    });
    assert.equal(s.timezone, 'Africa/Lagos');
    assert.equal(s.windows.length, 5);
  });

  test('Lagos wall time converts to UTC+1', () => {
    assert.equal(
      booking.zonedTimeToUtc('2026-12-29', '09:00', 'Africa/Lagos').toISOString(),
      '2026-12-29T08:00:00.000Z',
    );
    assert.equal(booking.zonedDateString(new Date('2026-12-29T23:30:00.000Z'), 'Africa/Lagos'), '2026-12-30');
  });

  test('slot generation respects windows, duration fit and busy overlap', () => {
    const settings = booking.parseBookingSettings(null);
    const busy = [{
      start: booking.zonedTimeToUtc('2026-12-29', '10:00', 'Africa/Lagos'),
      end: booking.zonedTimeToUtc('2026-12-29', '10:30', 'Africa/Lagos'),
    }];
    const slots = booking.generateSlots({
      date: '2026-12-29', settings, durationMinutes: 30, busy, now: NOW,
    });
    const times = slots.map((s) => s.localTime);
    assert.equal(times[0], '09:00');
    assert.equal(times[times.length - 1], '16:30'); // must end by 17:00
    assert.ok(!times.includes('10:00'), 'busy slot excluded');
    assert.ok(times.includes('09:30') && times.includes('10:30'), 'adjacent slots kept');
    // Saturday has no window.
    assert.equal(booking.generateSlots({
      date: '2027-01-02', settings, durationMinutes: 30, busy: [], now: NOW,
    }).length, 0);
  });

  test('minimum notice and horizon are enforced', () => {
    const settings = booking.parseBookingSettings(null);
    const sameDay = booking.generateSlots({
      date: '2026-12-28', settings, durationMinutes: 30, busy: [],
      now: new Date('2026-12-28T08:30:00.000Z'), // 09:30 Lagos, 60m notice
    });
    assert.ok(sameDay.every((s) => s.localTime >= '10:30'));
    assert.equal(booking.generateSlots({
      date: '2027-03-01', settings, durationMinutes: 30, busy: [], now: NOW,
    }).length, 0, 'beyond 30-day horizon');
  });

  test('checkWithinAvailability rejects outside-hours and past starts', () => {
    const settings = booking.parseBookingSettings(null);
    const inside = booking.checkWithinAvailability({
      start: booking.zonedTimeToUtc('2026-12-29', '09:00', 'Africa/Lagos'),
      durationMinutes: 30, settings, now: NOW,
    });
    assert.equal(inside.ok, true);
    const evening = booking.checkWithinAvailability({
      start: booking.zonedTimeToUtc('2026-12-29', '18:00', 'Africa/Lagos'),
      durationMinutes: 30, settings, now: NOW,
    });
    assert.equal(evening.ok, false);
    const spanningClose = booking.checkWithinAvailability({
      start: booking.zonedTimeToUtc('2026-12-29', '16:45', 'Africa/Lagos'),
      durationMinutes: 30, settings, now: NOW,
    });
    assert.equal(spanningClose.ok, false);
  });

  test('overlapping same-day windows are rejected as settings', () => {
    const settings = booking.parseBookingSettings({
      windows: [
        { dayOfWeek: 1, start: '09:00', end: '12:00' },
        { dayOfWeek: 1, start: '11:00', end: '17:00' },
      ],
    });
    assert.match(booking.validateBookingSettings(settings), /overlap/);
  });
});

describe('Native booking core: service guarantees', () => {
  const service = () => read('src/lib/booking/service.ts');

  test('double-booking is prevented under a per-closer advisory lock in a transaction', () => {
    const src = service();
    assert.match(src, /pg_advisory_xact_lock/);
    assert.match(src, /booking:\$\{organizationId\}:\$\{closerId\}/);
    assert.match(src, /db\.\$transaction/);
    assert.match(src, /assertNoOverlap/);
    assert.match(src, /status: \{ in: \[\.\.\.ACTIVE_APPOINTMENT_STATUSES\] \}/);
  });

  test('every write re-checks tenant: lead, closer membership, appointment org', () => {
    const src = service();
    assert.match(src, /lead\.findFirst\(\{\s*where: \{ id: input\.leadId, organizationId: input\.organizationId \}/);
    assert.match(src, /organizationMember\.findFirst/);
    assert.match(src, /appointment\.findFirst\(\{\s*where: \{ id: input\.appointmentId, organizationId: input\.organizationId \}/);
    assert.match(src, /where: \{ id: params\.appointmentId, organizationId: params\.organizationId \}/);
  });

  test('reminders are durable tasks written with the booking; cancel/reschedule stop old ones', () => {
    const src = service();
    assert.match(src, /APPOINTMENT_REMINDER/);
    assert.match(src, /scheduleReminderTasks/);
    assert.match(src, /cancelPendingBookingTasks/);
    assert.match(src, /googleEventId: null/);
    assert.doesNotMatch(src, /meet\.google\.com\/[a-z]/, 'no fabricated Meet link');
  });

  test('no-show recovery is bounded at two touches and opt-out aware', () => {
    const src = service();
    assert.match(src, /MAX_NO_SHOW_RECOVERY_TOUCHES = 2/);
    assert.match(src, /optedOutOfMarketing/);
    assert.match(src, /countRecoveryTasks/);
  });

  test('settings live in aiSettings.booking and sibling keys are preserved both ways', () => {
    assert.match(service(), /\{ \.\.\.existing, booking: clean \}/);
    assert.match(read('src/lib/ai/settings.ts'), /\{ \.\.\.existing, \.\.\.merged \}/);
  });
});

describe('Native booking core: dispatch', () => {
  test('dispatcher claims atomically and re-validates before sending', () => {
    const src = read('src/lib/booking/reminders.ts');
    assert.match(src, /status: 'PENDING' \},\s*data: \{ status: 'PROCESSING' \}/);
    assert.match(src, /optedOutOfMarketing/);
    assert.match(src, /scheduledAtIso/, 'stale-task guard');
    assert.match(src, /rebooked/, 'recovery stops after rebooking');
    assert.match(src, /sendWhatsAppMessage/);
  });

  test('Inngest sweep is registered; daily cron is backstop and excludes booking tasks', () => {
    assert.match(read('src/lib/inngest/booking.ts'), /appointment-reminder-sweep/);
    assert.match(read('src/app/api/inngest/route.ts'), /appointmentReminderSweep/);
    const cron = read('src/app/api/cron/follow-ups/route.ts');
    assert.match(cron, /processDueBookingTasks/);
    assert.match(cron, /notIn: \['AGENT_TOUCH', 'APPOINTMENT_REMINDER', 'APPOINTMENT_NO_SHOW_RECOVERY'\]/);
  });
});

describe('Native booking core: actions & UI honesty', () => {
  test('every action requires membership; booking-hours edit is owner/admin only', () => {
    const src = read('src/app/(saas)/actions/appointmentActions.ts');
    assert.match(src, /requireMember/);
    assert.match(src, /member\.role !== 'OWNER' && member\.role !== 'ADMIN'/);
    assert.match(src, /googleCalendarConnected: false/);
    assert.doesNotMatch(src, /googleCalendarConnected: true/);
  });

  test('UI offers real slots, reschedule/cancel, and never claims Google sync', () => {
    const src = read('src/app/(saas)/appointments/AppointmentsClient.tsx');
    assert.match(src, /getAvailableSlots/);
    assert.match(src, /Available Slots/);
    assert.match(src, /Reschedule/);
    assert.match(src, /cancelAppointmentAction/);
    assert.match(src, /Booking Hours/);
    assert.match(src, /Google Calendar sync is not connected yet/);
    assert.doesNotMatch(src, /Google Calendar Synced|Connected & Active|synced with Google Calendar/);
  });

  test('broken DAL fields are gone', () => {
    const src = read('src/lib/dal/appointment.ts');
    assert.doesNotMatch(src, /^\/\/ @ts-nocheck/m);
    assert.doesNotMatch(src, /organizer:/);
    assert.match(src, /bookAppointment/);
  });
});
