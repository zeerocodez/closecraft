/**
 * Payment tagging (Emmanuel, 11 Dec 2026: "Create and tag every
 * payment"). Every payment CloseCraft initiates — DSS tuition or
 * CloseCraft SaaS — carries product / entity / purpose tags and a
 * product reference prefix (DSS-… / CC-…), so DSS money and SaaS
 * money are separable on paper even where they share a rail.
 * EduVistar is a separate platform (Morichcare) with its own EV-
 * tags; nothing here ever allocates EduVistar money.
 *
 * Legacy records are classified at read time ONLY where provable
 * (stored tags, invoice type, reference prefix, DSS order metadata).
 * Anything else is UNCLASSIFIED — never guessed, never allocated.
 */

export const PAYMENT_ENTITY = 'Zeerocodes Automation Limited';
export const UNCLASSIFIED_ENTITY = 'Unclassified';

export type PaymentProduct = 'DSS' | 'CLOSECRAFT_SAAS' | 'UNCLASSIFIED';

export interface PaymentTag {
  product: PaymentProduct;
  entity: string;
  purpose: string;
  /** How the product was established: stored tag vs provable legacy evidence. */
  classification: 'TAGGED' | 'LEGACY_PROVABLE' | 'UNCLASSIFIED';
}

export function paymentTagMetadata(
  product: Exclude<PaymentProduct, 'UNCLASSIFIED'>,
  purpose: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { product, entity: PAYMENT_ENTITY, purpose, ...extra };
}

/** Purpose label per Bachs invoice type (SaaS + DSS). */
const PURPOSE_BY_INVOICE_TYPE: Record<string, string> = {
  DSS_TUITION: 'DSS tuition',
  SOFTWARE_SUBSCRIPTION: 'CloseCraft SaaS subscription',
  WORKSPACE_INVOICE: 'CloseCraft SaaS workspace invoice',
  USAGE_CREDIT: 'CloseCraft usage credits',
  LEAD_RECOVERY: 'CloseCraft lead recovery service',
  PILOT_ENGAGEMENT: 'CloseCraft pilot engagement',
  PERFORMANCE_FEE: 'CloseCraft performance fee',
  GROWTH_SERVICE: 'CloseCraft growth service',
  SERVICE_PURCHASE: 'CloseCraft modular service',
  DFY_BUNDLE: 'CloseCraft done-for-you bundle',
  DIGITAL_PRODUCT: 'CloseCraft digital product',
};

export function purposeForInvoiceType(type: string | null | undefined): string | null {
  if (!type) return null;
  return PURPOSE_BY_INVOICE_TYPE[type] ?? null;
}

export function parseMetadata(raw: unknown): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? (raw as Record<string, any>) : {};
}

function productFromReference(reference: string | null | undefined): PaymentProduct | null {
  if (!reference) return null;
  if (/^DSS-/i.test(reference)) return 'DSS';
  if (/^CC-/i.test(reference)) return 'CLOSECRAFT_SAAS';
  return null;
}

function productFromMetadata(meta: Record<string, any>): PaymentProduct | null {
  if (meta.product === 'DSS') return 'DSS';
  if (meta.product === 'CLOSECRAFT_SAAS') return 'CLOSECRAFT_SAAS';
  return null;
}

/**
 * Classify a Bachs invoice. Stored tags win; otherwise the invoice
 * type is provable evidence (DSS_TUITION is only ever DSS tuition,
 * the SaaS types only ever CloseCraft), then the reference prefix.
 * Unknown type + unknown prefix + no tags = UNCLASSIFIED.
 */
export function classifyBachsInvoice(invoice: {
  type?: string | null;
  invoiceNumber?: string | null;
  metadata?: unknown;
}): PaymentTag {
  const meta = parseMetadata(invoice?.metadata);
  const tagged = productFromMetadata(meta);
  if (tagged) {
    return {
      product: tagged,
      entity: typeof meta.entity === 'string' && meta.entity ? meta.entity : PAYMENT_ENTITY,
      purpose: typeof meta.purpose === 'string' && meta.purpose
        ? meta.purpose
        : purposeForInvoiceType(invoice.type) || 'Payment',
      classification: 'TAGGED',
    };
  }
  const type = invoice?.type || (typeof meta.type === 'string' ? meta.type : null);
  const purpose = purposeForInvoiceType(type);
  if (type === 'DSS_TUITION') {
    return { product: 'DSS', entity: PAYMENT_ENTITY, purpose: purpose!, classification: 'LEGACY_PROVABLE' };
  }
  if (purpose) {
    return { product: 'CLOSECRAFT_SAAS', entity: PAYMENT_ENTITY, purpose, classification: 'LEGACY_PROVABLE' };
  }
  const byRef = productFromReference(invoice?.invoiceNumber);
  if (byRef) {
    return {
      product: byRef,
      entity: PAYMENT_ENTITY,
      purpose: byRef === 'DSS' ? 'DSS tuition' : 'CloseCraft payment',
      classification: 'LEGACY_PROVABLE',
    };
  }
  return { product: 'UNCLASSIFIED', entity: UNCLASSIFIED_ENTITY, purpose: 'Unclassified payment', classification: 'UNCLASSIFIED' };
}

/**
 * Classify a Paystack charge/webhook record. DSS checkout metadata
 * (productSlug / orderReference) and DSS-/CC- references are provable;
 * a bare charge with none of those is UNCLASSIFIED — the old
 * subscription branch guessed an org by payer email, which is not
 * evidence of product.
 */
export function classifyPaystackRecord(record: {
  reference?: string | null;
  metadata?: unknown;
}): PaymentTag {
  const meta = parseMetadata(record?.metadata);
  const tagged = productFromMetadata(meta);
  if (tagged) {
    return {
      product: tagged,
      entity: typeof meta.entity === 'string' && meta.entity ? meta.entity : PAYMENT_ENTITY,
      purpose: typeof meta.purpose === 'string' && meta.purpose
        ? meta.purpose
        : tagged === 'DSS' ? 'DSS tuition' : 'CloseCraft SaaS payment',
      classification: 'TAGGED',
    };
  }
  if (meta.productSlug || meta.orderReference || meta.tuitionPlanId) {
    return { product: 'DSS', entity: PAYMENT_ENTITY, purpose: 'DSS tuition', classification: 'LEGACY_PROVABLE' };
  }
  const byRef = productFromReference(record?.reference) || productFromReference(meta.orderReference);
  if (byRef) {
    return {
      product: byRef,
      entity: PAYMENT_ENTITY,
      purpose: byRef === 'DSS' ? 'DSS tuition' : 'CloseCraft SaaS payment',
      classification: 'LEGACY_PROVABLE',
    };
  }
  return { product: 'UNCLASSIFIED', entity: UNCLASSIFIED_ENTITY, purpose: 'Unclassified payment', classification: 'UNCLASSIFIED' };
}

/* ------------------------------------------------------------------ */
/* Split summary + CSV (admin Money)                                   */
/* ------------------------------------------------------------------ */

export interface PaymentRow {
  reference: string;
  provider: 'BACHS' | 'PAYSTACK';
  product: PaymentProduct;
  entity: string;
  purpose: string;
  classification: PaymentTag['classification'];
  currency: string;
  amount: number;
  status: string;
  payerEmail: string | null;
  createdAt: string; // ISO
  paidAt: string | null;
}

const COLLECTED_STATUSES = new Set(['PAID', 'CONFIRMED', 'FUNDS_AVAILABLE', 'PAID_OUT', 'SUCCESS', 'SUCCEEDED']);
const OUTSTANDING_STATUSES = new Set(['ISSUED', 'APPROVED', 'PENDING', 'OPEN']);

export interface PaymentSplitBucket {
  product: PaymentProduct;
  entity: string;
  currency: string;
  count: number;
  collected: number;
  collectedCount: number;
  refunded: number;
  outstanding: number;
  outstandingCount: number;
  unclassifiedCount: number;
}

/** Totals split by product + entity + currency. Amounts never mix currencies. */
export function summarizePaymentSplit(rows: PaymentRow[]): PaymentSplitBucket[] {
  const buckets = new Map<string, PaymentSplitBucket>();
  for (const row of rows) {
    const key = `${row.product}|${row.entity}|${row.currency}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        product: row.product, entity: row.entity, currency: row.currency,
        count: 0, collected: 0, collectedCount: 0, refunded: 0,
        outstanding: 0, outstandingCount: 0, unclassifiedCount: 0,
      };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    if (row.product === 'UNCLASSIFIED') bucket.unclassifiedCount += 1;
    const status = String(row.status || '').toUpperCase();
    if (COLLECTED_STATUSES.has(status)) {
      bucket.collected += row.amount;
      bucket.collectedCount += 1;
    } else if (status === 'REFUNDED') {
      bucket.refunded += row.amount;
    } else if (OUTSTANDING_STATUSES.has(status)) {
      bucket.outstanding += row.amount;
      bucket.outstandingCount += 1;
    }
  }
  const order: Record<PaymentProduct, number> = { DSS: 0, CLOSECRAFT_SAAS: 1, UNCLASSIFIED: 2 };
  return [...buckets.values()].sort(
    (a, b) => order[a.product] - order[b.product] || a.currency.localeCompare(b.currency),
  );
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function paymentRowsToCsv(rows: PaymentRow[]): string {
  const header = [
    'reference', 'provider', 'product', 'entity', 'purpose', 'classification',
    'currency', 'amount', 'status', 'payer_email', 'created_at', 'paid_at',
  ];
  const lines = rows.map((r) => [
    r.reference, r.provider, r.product, r.entity, r.purpose, r.classification,
    r.currency, r.amount.toFixed(2), r.status, r.payerEmail || '', r.createdAt, r.paidAt || '',
  ].map(csvCell).join(','));
  return [header.join(','), ...lines].join('\n') + '\n';
}

/** Bachs invoice → split row (classification applied). */
export function bachsInvoiceToRow(invoice: any): PaymentRow {
  const tag = classifyBachsInvoice(invoice);
  return {
    reference: invoice.invoiceNumber || invoice.id,
    provider: 'BACHS',
    product: tag.product,
    entity: tag.entity,
    purpose: tag.purpose,
    classification: tag.classification,
    currency: String(invoice.currency || 'NGN').toUpperCase(),
    amount: Number(invoice.amount) || 0,
    status: String(invoice.status || ''),
    payerEmail: invoice.customerEmail || null,
    createdAt: invoice.createdAt ? new Date(invoice.createdAt).toISOString() : '',
    paidAt: invoice.paidAt ? new Date(invoice.paidAt).toISOString() : null,
  };
}

/**
 * Persisted Paystack webhook record → split row. Records are stored
 * as WebhookEvent payloads by the Paystack webhook (tagged at write
 * time); legacy payloads without tags classify by provable evidence.
 */
export function paystackEventToRow(eventRow: any): PaymentRow | null {
  let payload: any = {};
  try {
    payload = typeof eventRow?.payload === 'string' ? JSON.parse(eventRow.payload) : eventRow?.payload || {};
  } catch {
    return null;
  }
  const data = payload.data || payload;
  const reference = data.reference || payload.reference;
  if (!reference) return null;
  const tag = payload.paymentTag && payload.paymentTag.product
    ? {
        product: payload.paymentTag.product as PaymentProduct,
        entity: payload.paymentTag.entity || PAYMENT_ENTITY,
        purpose: payload.paymentTag.purpose || 'Payment',
        classification: (payload.paymentTag.classification || 'TAGGED') as PaymentTag['classification'],
      }
    : classifyPaystackRecord({ reference, metadata: data.metadata });
  const eventType = String(eventRow.eventType || payload.event || '');
  const status = eventType === 'charge.success'
    ? 'PAID'
    : eventType === 'refund.processed'
      ? 'REFUNDED'
      : eventType === 'charge.failed'
        ? 'FAILED'
        : eventType.toUpperCase();
  return {
    reference,
    provider: 'PAYSTACK',
    product: tag.product,
    entity: tag.entity,
    purpose: tag.purpose,
    classification: tag.classification,
    currency: String(data.currency || 'NGN').toUpperCase(),
    amount: (Number(data.amount) || 0) / 100,
    status,
    payerEmail: data.customer?.email || data.email || null,
    createdAt: eventRow.processedAt ? new Date(eventRow.processedAt).toISOString() : '',
    paidAt: status === 'PAID' && eventRow.processedAt ? new Date(eventRow.processedAt).toISOString() : null,
  };
}

/**
 * Load tagged payment rows from both rails: Bachs invoices (DSS +
 * SaaS) and persisted Paystack webhook records. Throws if a source
 * is unreadable — admin Money must never show a partial split as
 * complete, and CSV export refuses partial data.
 */
export async function loadPaymentRows(db: any, take = 1000): Promise<PaymentRow[]> {
  const [invoices, paystackEvents] = await Promise.all([
    db.bachsInvoice.findMany({ orderBy: { createdAt: 'desc' }, take }),
    db.webhookEvent.findMany({
      where: { provider: 'PAYSTACK' },
      orderBy: { processedAt: 'desc' },
      take,
    }),
  ]);
  const rows = [
    ...(invoices as any[]).map(bachsInvoiceToRow),
    ...(paystackEvents as any[])
      .map(paystackEventToRow)
      .filter((r): r is PaymentRow => r !== null),
  ];
  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export interface PaymentFilters {
  product?: string | null;
  entity?: string | null;
  currency?: string | null;
  provider?: string | null;
}

export function filterPaymentRows(rows: PaymentRow[], filters: PaymentFilters): PaymentRow[] {
  return rows.filter((r) =>
    (!filters.product || r.product === filters.product) &&
    (!filters.entity || r.entity === filters.entity) &&
    (!filters.currency || r.currency === filters.currency.toUpperCase()) &&
    (!filters.provider || r.provider === filters.provider.toUpperCase()),
  );
}
