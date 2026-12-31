import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import { rateLimit, clientIp } from "@/lib/rateLimit";
import { secureOtp, hashOtp, logApiError } from '@/lib/apiGuard';
import { normalizeWhatsAppNumber } from "@/lib/whatsapp";
import { sendTransactionalEmailEvent } from "@/lib/email/service";
import {
  DSS_STUDENT_ACCOUNT_TYPE,
  dssTrackForProductSlug,
  provisionStudentProfile,
} from "@/lib/dss/student-account";
import { resolveDssOrganizationId } from "@/lib/dss/home-org";
import { parseSelectedPlanIntent } from "@/lib/billing/trialRetention";
import { DEFAULT_SUBSCRIPTION_PLANS } from "@/lib/billing/catalog";

export async function POST(req: Request) {
  // Rate limit registration attempts: max 10 attempts per 15 minutes per IP
  const ip = clientIp(req);
  const limiter = await rateLimit(`auth-register:${ip}`, 10, 15 * 60 * 1000);
  if (!limiter.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    // Honeypot spam check
    if (body.website || body.hpField || body.company_fax) {
      return NextResponse.json(
        { success: true, message: "Workspace created successfully. Verification required." },
        { status: 201 }
      );
    }

    const { name, email, password, companyName, whatsappNumber, ref: bodyRef, accountType, track } = body;
    // Explicit registration context: ONLY the DSS register flow sends
    // accountType=DSS_STUDENT. Every other caller (the SaaS signup above
    // all) takes the default workspace path below, unchanged.
    const isDssStudent = accountType === DSS_STUDENT_ACCOUNT_TYPE;
    const cookieHeader = req.headers.get("cookie") || "";
    const refMatch = cookieHeader.match(/(?:^|;\s*)(?:closecraft_ref|ref)=([A-Za-z0-9_-]{3,50})(?:;|$)/);
    const activeRefCode = bodyRef || (refMatch ? refMatch[1] : null)
      ? String(bodyRef || (refMatch ? refMatch[1] : '')).trim().toUpperCase()
      : null;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || typeof email !== "string" || !emailRegex.test(email.trim())) {
      return NextResponse.json(
        { error: "A valid email address is required." },
        { status: 400 }
      );
    }

    if (!password || typeof password !== "string" || password.length < 8 || password.length > 100) {
      return NextResponse.json(
        { error: "Password must be between 8 and 100 characters long." },
        { status: 400 }
      );
    }

    const rawWhatsApp = typeof whatsappNumber === "string" ? whatsappNumber.trim() : "";
    const cleanWhatsApp = normalizeWhatsAppNumber(rawWhatsApp);
    if (!cleanWhatsApp) {
      return NextResponse.json(
        { error: "A valid organization WhatsApp phone number is required (e.g., 0810 326 2248 or +234...)." },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = typeof name === "string" && name.trim().length > 0 
      ? name.trim() 
      : cleanEmail.split("@")[0];
    const cleanCompanyName = typeof companyName === "string" && companyName.trim().length > 0 
      ? companyName.trim() 
      : `${cleanName}'s Workspace`;

    // Check if user already exists
    const existingUser = await db.user.findUnique({
      where: { email: cleanEmail },
      include: { memberships: true }
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in instead." },
        { status: 409 }
      );
    }

    // Hash the password securely
    const passwordHash = await bcrypt.hash(password, 10);

    // ------------------------------------------------------------------
    // Student-only DSS accounts (Emmanuel's decision, 4 Dec 2026: "Use a
    // student only account"). A DSS registration creates a student
    // account and NO personal CloseCraft workspace: no Organization, no
    // membership, no trial WorkspaceSubscription. The student is anchored
    // to the DSS home organisation through their StudentProfile instead.
    // Notes on deliberate omissions in this branch:
    // - No affiliate ReferralAttribution: that record requires an
    //   organizationId (FK), so it cannot exist for an org-less account;
    //   DSS affiliate tracking lives in the DSS affiliate store.
    // - No SOFTWARE_ACTIVATION conversion: a student did not activate
    //   the SaaS, and recording one would fabricate a software metric.
    // - The WhatsApp number is validated (the DSS form collects it for
    //   admissions contact) but not persisted: its only store was the
    //   organisation's WhatsApp field, and this branch creates none.
    // ------------------------------------------------------------------
    if (isDssStudent) {
      const verificationCode = secureOtp();
      const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const user = await db.user.create({
        data: {
          email: cleanEmail,
          name: cleanName,
          passwordHash,
          emailVerified: null, // Required email verification
          emailVerificationCode: hashOtp(verificationCode, cleanEmail), // hash at rest (phase 2); plaintext only in the email
          emailVerificationExpiresAt: verificationExpiresAt,
        }
      });

      // Best-effort: anchor the StudentProfile to the DSS home
      // organisation so the trainee area resolves for an account with
      // no membership. If this cannot complete, the trainee dashboard
      // auto-provisions the same profile on first visit — a failure
      // here must never fail the registration itself.
      try {
        const homeOrgId = await resolveDssOrganizationId(db as any, null);
        if (homeOrgId) {
          await provisionStudentProfile(db as any, {
            userId: user.id,
            organizationId: homeOrgId,
            track: dssTrackForProductSlug(typeof track === 'string' ? track : null),
          });
        }
      } catch (profileErr) {
        console.error('[Register] Student profile provisioning failed (non-blocking):', profileErr);
      }

      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://www.closecrafthq.com';
      const verificationUrl = `${baseUrl}/verify-email?code=${verificationCode}&email=${encodeURIComponent(cleanEmail)}`;

      // Dispatch transactional email (CC-01) with the 6-digit OTP.
      // No organizationId: a student-only account has no organisation.
      try {
        await sendTransactionalEmailEvent({
          templateId: 'CC-01',
          recipientEmail: cleanEmail,
          recipientName: cleanName,
          sourceEvent: 'user.registered',
          data: {
            first_name: cleanName.split(' ')[0],
            verification_code: verificationCode,
            verification_url: verificationUrl,
            verification_expiry_description: 'in 24 hours',
          },
        });
      } catch (emailErr) {
        logApiError('[Register] Failed to dispatch CC-01 verification email:', emailErr);
      }

      return NextResponse.json(
        {
          success: true,
          message: "Account created successfully. Verification required.",
          userId: user.id,
          organizationId: null,
          accountType: DSS_STUDENT_ACCOUNT_TYPE,
          verificationRequired: true,
        },
        { status: 201 }
      );
    }

    // Selected plan/market/interval from pricing (both doors). The
    // trial provisions the plan the buyer chose — before this, every
    // trial silently became Nigeria Starter. Enterprise trials run on
    // Starter while sales prepares the custom quote.
    const selected = parseSelectedPlanIntent({
      intent: body.intent,
      plan: body.plan,
      market: body.market,
      interval: body.interval,
    });
    const trialPlan = selected?.plan || 'STARTER';
    const trialMarket = selected?.market || 'NG';
    const trialInterval = selected?.interval || 'MONTHLY';
    const planDef = DEFAULT_SUBSCRIPTION_PLANS.find((d) => d.code === trialPlan)!;
    const regional =
      planDef.regionalPrices.find((r) => r.marketRegion === trialMarket) ||
      planDef.regionalPrices[0];
    const attribution =
      body.attribution && typeof body.attribution === 'object' ? body.attribution : null;

    // Generate a unique URL slug for the organization
    const baseSlug = cleanCompanyName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 30) || "workspace";

    let slug = baseSlug;
    const existingOrg = await db.organization.findUnique({
      where: { slug }
    });
    if (existingOrg) {
      slug = `${baseSlug}-${Math.random().toString(36).substring(2, 7)}`;
    }

    // Atomic transaction: create Organization, User, OrganizationMember, and 7-Day Starter WorkspaceSubscription
    const { user, org, verificationCode } = await db.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: cleanCompanyName,
          slug,
          whatsappNumber: cleanWhatsApp,
          plan: trialPlan,
          status: "APPROVED",
        }
      });

      const { TRIAL_DURATION_MS } = await import('@/lib/payments/subscription');
      const now = new Date();
      const trialEndsAt = new Date(now.getTime() + TRIAL_DURATION_MS);

      await tx.workspaceSubscription.create({
        data: {
          organizationId: org.id,
          status: "TRIALING",
          plan: trialPlan,
          pricePerMonth: regional.monthlyPrice,
          currency: regional.currency,
          billingMode: trialInterval === 'ANNUAL' ? "MANUAL_ANNUAL" : "MANUAL_MONTHLY",
          billingInterval: trialInterval,
          marketRegion: trialMarket,
          gracePeriodDays: 5,
          // Provisional clock: reset at email verification so the
          // 7 days run from workspace-ready, not from form submit.
          trialStartedAt: now,
          trialEndsAt,
          maxInternalSeats: planDef.entitlements.maxTeamMembers,
        }
      });

      // Generate 6-digit email verification code (expires in 24 hours)
      const verificationCode = secureOtp();
      const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      const user = await tx.user.create({
        data: {
          email: cleanEmail,
          name: cleanName,
          passwordHash,
          emailVerified: null, // Required email verification
          emailVerificationCode: hashOtp(verificationCode, cleanEmail), // hash at rest (phase 2); plaintext only in the email
          emailVerificationExpiresAt: verificationExpiresAt,
          memberships: {
            create: {
              role: "ADMIN",
              organizationId: org.id
            }
          }
        }
      });

      // Link affiliate referral attribution if referral code is present
      if (activeRefCode) {
        try {
          const affiliate = await tx.affiliateProfile.findUnique({
            where: { referralCode: activeRefCode },
          });

          if (affiliate && affiliate.status !== 'SUSPENDED') {
            await tx.referralAttribution.create({
              data: {
                affiliateId: affiliate.id,
                referredUserId: user.id,
                organizationId: org.id,
              },
            });
          }
        } catch (affErr) {
          console.warn('[Registration Affiliate Attribution Error]', affErr);
        }
      }

      // Funnel attribution: preserve source through signup so
      // teardown -> signup -> checkout -> paid can be measured.
      const attributionFields = attribution
        ? Object.fromEntries(
            ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']
              .filter((k) => typeof attribution[k] === 'string' && attribution[k])
              .map((k) => [k, String(attribution[k]).slice(0, 200)]),
          )
        : {};
      if (Object.keys(attributionFields).length > 0 || selected) {
        await tx.auditLog.create({
          data: {
            organizationId: org.id,
            actorId: user.id,
            actorType: 'USER',
            action: 'SIGNUP_ATTRIBUTION',
            resourceType: 'ORGANIZATION',
            resourceId: org.id,
            newState: JSON.stringify({
              ...attributionFields,
              ref: activeRefCode || undefined,
              selectedPlan: selected?.enterpriseQuote ? 'ENTERPRISE' : trialPlan,
              market: trialMarket,
              interval: trialInterval,
              mode: selected?.mode || 'trial',
            }),
          },
        }).catch(() => {});
      }

      return { user, org, verificationCode };
    });

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'https://www.closecrafthq.com';
    const verificationUrl = `${baseUrl}/verify-email?code=${verificationCode}&email=${encodeURIComponent(cleanEmail)}`;

    // Dispatch transactional email (CC-01) with the 6-digit OTP
    try {
      await sendTransactionalEmailEvent({
        templateId: 'CC-01',
        recipientEmail: cleanEmail,
        recipientName: cleanName,
        organizationId: org.id,
        sourceEvent: 'user.registered',
        data: {
          first_name: cleanName.split(' ')[0],
          verification_code: verificationCode,
          verification_url: verificationUrl,
          verification_expiry_description: 'in 24 hours',
        },
      });
    } catch (emailErr) {
      logApiError('[Register] Failed to dispatch CC-01 verification email:', emailErr);
    }

    // Record software conversion to exit generic marketing welcome sequences
    try {
      const { recordConversion } = await import('@/lib/marketing/welcomeSequence');
      await recordConversion(cleanEmail, 'SOFTWARE_ACTIVATION');
    } catch {
      // Non-blocking
    }

    return NextResponse.json(
      {
        success: true,
        message: "Workspace created successfully. Verification required.",
        userId: user.id,
        organizationId: org.id,
        verificationRequired: true,
      },
      { status: 201 }
    );
  } catch (error: any) {
    logApiError("[Register Error]:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred while creating your workspace. Please try again." },
      { status: 500 }
    );
  }
}
