import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { db } from '@/lib/db';
import { Programme, defaultProgramme, validCode } from './rules';
import { resolveDssOrganizationId } from './home-org';

export type AffiliateRecord = {
  userId: string;
  code: string;
  name: string;
  email: string;
  channel: string;
  status: 'pending' | 'approved' | 'rejected';
  created: number;
};

export type ClickRecord = {
  id: string;
  affiliate: string;
  visitor: string;
  created: number;
};

export type SaleRecord = {
  id: string;
  affiliate: string;
  reference: string;
  platform: 'Selar' | 'Nestuge' | 'Paystack' | 'Direct Transfer';
  amount: number; // in kobo
  commission: number; // in kobo
  status: 'pending' | 'paid' | 'reversed';
  eligible: number; // timestamp
  created: number;
};

export type PayoutRecord = {
  id: string;
  affiliate: string;
  amount: number; // in kobo
  reference: string;
  created: number;
};

export type EnquiryRecord = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  goal: string;
  route?: string;
  referral?: string;
  created: number;
};

export type AffiliateData = {
  profile: AffiliateRecord | null;
  clicks: number;
  enquiries: number;
  sales: SaleRecord[];
  payouts: PayoutRecord[];
};

interface StoreData {
  programme: Programme;
  affiliates: AffiliateRecord[];
  clicks: ClickRecord[];
  sales: SaleRecord[];
  payouts: PayoutRecord[];
  enquiries: EnquiryRecord[];
}

const DATA_FILE = path.join(process.cwd(), 'data', 'dss-affiliates.json');

function ensureDataDir() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function getInitialStore(): StoreData {
  // A fresh store starts EMPTY (audit Finding 2, 2026-12-06): the old
  // seed fabricated a demo partner with invented clicks, sales,
  // payouts and enquiries, which the partner dashboard then presented
  // as real. Demo data is never seeded into the live store again.
  return {
    programme: defaultProgramme,
    affiliates: [],
    clicks: [],
    sales: [],
    payouts: [],
    enquiries: [],
  };
}

function readStore(): StoreData {
  try {
    ensureDataDir();
    if (!fs.existsSync(DATA_FILE)) {
      const initial = getInitialStore();
      fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error reading DSS affiliate store:', err);
    return getInitialStore();
  }
}

function writeStore(data: StoreData) {
  try {
    ensureDataDir();
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing DSS affiliate store:', err);
  }
}

export function generateAffiliateCode(): string {
  // Format: DSS-[A-F0-9]{12}
  const hex = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `DSS-${hex}`;
}

export async function getProgrammeSettings(): Promise<Programme> {
  const store = readStore();
  return store.programme || defaultProgramme;
}

export async function findAffiliateByCode(code: string): Promise<AffiliateRecord | null> {
  const store = readStore();
  return store.affiliates.find((a) => a.code.toUpperCase() === code.toUpperCase()) || null;
}

export async function findAffiliateByEmail(email: string): Promise<AffiliateRecord | null> {
  const store = readStore();
  return store.affiliates.find((a) => a.email.toLowerCase() === email.toLowerCase()) || null;
}

export async function registerAffiliate(params: {
  name: string;
  email: string;
  channel: string;
  userId?: string;
}): Promise<AffiliateRecord> {
  const store = readStore();
  const existing = store.affiliates.find((a) => a.email.toLowerCase() === params.email.toLowerCase());
  if (existing) {
    return existing;
  }

  const code = generateAffiliateCode();
  const newAffiliate: AffiliateRecord = {
    userId: params.userId || `aff-${crypto.randomUUID()}`,
    code,
    name: params.name.trim(),
    email: params.email.toLowerCase().trim(),
    channel: params.channel.trim(),
    status: 'approved', // Auto-approve to empower immediate participation
    created: Date.now(),
  };

  store.affiliates.push(newAffiliate);
  writeStore(store);

  // Sync with Closecraft CRM Leads so partner is recorded
  try {
    const homeOrgId = await resolveDssOrganizationId(db as any, null);
    const org = homeOrgId ? { id: homeOrgId } : null;
    await db.lead.create({
      data: {
        name: params.name,
        email: params.email,
        type: 'MARKETING_LEAD',
        source: `DSS Affiliate Partner Application (${code})`,
        message: `Affiliate Channel: ${params.channel}`,
        status: 'QUALIFIED',
        buyingIntent: 90,
        organizationId: org?.id,
      },
    });
  } catch (e) {
    console.warn('CRM sync for affiliate lead notice:', e);
  }

  return newAffiliate;
}

export async function recordAffiliateClick(code: string, visitorId: string): Promise<boolean> {
  if (!validCode(code)) return false;
  const store = readStore();
  const aff = store.affiliates.find((a) => a.code.toUpperCase() === code.toUpperCase());
  if (!aff) return false;

  const now = Date.now();
  // Deduplicate visits from same visitor in past 24 hours
  const recent = store.clicks.find(
    (c) => c.affiliate.toUpperCase() === code.toUpperCase() && c.visitor === visitorId && now - c.created < 86400000
  );

  if (!recent) {
    store.clicks.push({
      id: crypto.randomUUID(),
      affiliate: aff.code,
      visitor: visitorId,
      created: now,
    });
    writeStore(store);
    return true;
  }
  return false;
}

export async function recordEnquiry(params: {
  name: string;
  email: string;
  phone?: string;
  goal: string;
  route?: string;
  referral?: string;
}): Promise<EnquiryRecord> {
  const store = readStore();
  const newEnquiry: EnquiryRecord = {
    id: crypto.randomUUID(),
    name: params.name.trim(),
    email: params.email.toLowerCase().trim(),
    phone: params.phone?.trim(),
    goal: params.goal,
    route: params.route,
    referral: params.referral,
    created: Date.now(),
  };

  store.enquiries.push(newEnquiry);
  writeStore(store);

  // Direct Revenue Engine Integration: Lead captured immediately enters Closecraft
  let leadId: string | undefined;
  try {
    const homeOrgId = await resolveDssOrganizationId(db as any, null);
    const org = homeOrgId ? { id: homeOrgId } : null;
    const lead = await db.lead.create({
      data: {
        name: params.name,
        email: params.email,
        phone: params.phone,
        type: 'SALES_LEAD',
        source: params.referral ? `DSS Referral (${params.referral})` : 'DSS Direct Website',
        message: `DSS Enrollment Goal: ${params.goal} | Route: ${params.route || 'General'}`,
        status: 'NEW',
        buyingIntent: 85,
        organizationId: org?.id,
      },
    });
  } catch (e) {
    console.warn('Closecraft CRM lead creation for DSS enquiry:', e);
  }

  return { ...newEnquiry, leadId } as EnquiryRecord & { leadId?: string };
}

export async function getAffiliateDashboardData(codeOrEmail?: string): Promise<AffiliateData> {
  const store = readStore();
  let affiliate: AffiliateRecord | null = null;

  if (codeOrEmail) {
    affiliate =
      store.affiliates.find(
        (a) =>
          a.code.toUpperCase() === codeOrEmail.toUpperCase() ||
          a.email.toLowerCase() === codeOrEmail.toLowerCase()
      ) || null;
  }

  if (!affiliate) {
    // Return first partner or demo partner
    affiliate = store.affiliates[0] || null;
  }

  if (!affiliate) {
    return {
      profile: null,
      clicks: 0,
      enquiries: 0,
      sales: [],
      payouts: [],
    };
  }

  const code = affiliate.code;
  const clicks = store.clicks.filter((c) => c.affiliate.toUpperCase() === code.toUpperCase()).length;
  const enquiries = store.enquiries.filter((e) => e.referral?.toUpperCase() === code.toUpperCase()).length;
  const sales = store.sales.filter((s) => s.affiliate.toUpperCase() === code.toUpperCase());
  const payouts = store.payouts.filter((p) => p.affiliate.toUpperCase() === code.toUpperCase());

  return {
    profile: affiliate,
    clicks,
    enquiries,
    sales,
    payouts,
  };
}

export async function getAllAffiliateStoreData(): Promise<StoreData> {
  return readStore();
}

export async function processAffiliateSalePayout(saleId: string, referencePrefix: string = 'TRANSFER-AUTO'): Promise<boolean> {
  const store = readStore();
  const sale = store.sales.find((s) => s.id === saleId);
  if (!sale || sale.status === 'paid') return false;

  sale.status = 'paid';
  const payoutRef = `${referencePrefix}-${Date.now().toString(36).toUpperCase()}`;

  store.payouts.push({
    id: `payout-${Date.now()}`,
    affiliate: sale.affiliate,
    amount: sale.commission,
    reference: payoutRef,
    created: Date.now(),
  });

  writeStore(store);
  return true;
}

