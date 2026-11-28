/**
 * Auto-creation of delivery tasks for package services (Phase W-1).
 *
 * Until now, buying a ServicePackage created a ClientService with a
 * JSON deliverables checklist, and an operator had to create the
 * matching ServiceDeliveryTasks by hand before any work could start.
 * This helper turns the checklist into real tasks the moment a
 * service becomes ACTIVE (Bachs payment webhook, or an admin
 * activating the service manually).
 *
 * Idempotent: if the service already has tasks, nothing is created —
 * safe to call from every activation path, including webhook retries.
 * Tasks are created unassigned (TODO); operators assign them from the
 * Operator Console workforce board, which is also what notifies the
 * assignee (see src/lib/notifications/jobEvents.ts).
 */
import { db } from '@/lib/db';
import { getWorkerRate } from '@/lib/services/workerPay';

const TASK_CATEGORIES = new Set([
  'LEAD_GENERATION',
  'LEAD_MANAGEMENT',
  'APPOINTMENT_SETTING',
  'SALES_CLOSING',
  'SALES_ENABLEMENT',
  'GENERAL',
]);

function parseChecklistTitles(raw: unknown): string[] {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw || '[]');
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  return value
    .map((item) =>
      typeof item === 'string'
        ? item
        : item && typeof item === 'object' && typeof (item as { title?: unknown }).title === 'string'
          ? (item as { title: string }).title
          : null
    )
    .filter((t): t is string => Boolean(t && t.trim()));
}

export async function ensureDeliveryTasksForClientService(
  clientServiceId: string
): Promise<{ created: number }> {
  const service = await db.clientService.findUnique({
    where: { id: clientServiceId },
  });
  if (!service) return { created: 0 };

  const existing = await db.serviceDeliveryTask.count({
    where: { clientServiceId },
  });
  if (existing > 0) return { created: 0 };

  let titles = parseChecklistTitles(service.deliverables);
  let slaDays: number | null = null;

  if (service.servicePackageId) {
    const pkg = await db.servicePackage.findUnique({
      where: { id: service.servicePackageId },
      select: { activitiesIncluded: true, slaDays: true },
    });
    if (pkg) {
      slaDays = pkg.slaDays;
      if (titles.length === 0) {
        titles = parseChecklistTitles(pkg.activitiesIncluded);
      }
    }
  }

  if (titles.length === 0) {
    titles = [`Set up and deliver: ${service.name}`];
  }

  const category = TASK_CATEGORIES.has(service.category) ? service.category : 'GENERAL';
  const dueDate = slaDays && slaDays > 0 ? new Date(Date.now() + slaDays * 24 * 60 * 60 * 1000) : null;

  // W-2: snapshot the worker rate from the rate card so the assignee's
  // pay is fixed at creation, whatever the card says later.
  const workerRate = await getWorkerRate('TASK_CATEGORY', category);

  await db.serviceDeliveryTask.createMany({
    data: titles.map((title) => ({
      organizationId: service.organizationId,
      clientServiceId,
      title,
      category,
      status: 'TODO',
      priority: 'MEDIUM',
      dueDate,
      workerRate,
    })) as any,
  });

  return { created: titles.length };
}
