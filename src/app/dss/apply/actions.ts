"use server";

import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { assessReadiness } from "@/lib/dss/cohort-system";
import { recordFunnelEvent } from "@/lib/dss/cohort-service";
import { resolveDssOrganizationId } from "@/lib/dss/home-org";
import { processApplicant } from "@/lib/dss/auto-admissions";
import { programmeForApplicant } from "@/lib/dss/admin-accept-shared";
import { serverActionRateLimit } from "@/lib/rateLimit";

export async function submitDSSApplication(formData: FormData) {
  // Public form: cap submissions per IP (spam / admissions flooding).
  if (!(await serverActionRateLimit("dss-apply-action", 10, 10 * 60 * 1000))) {
    return { success: false, error: "Too many applications from this connection. Please wait a few minutes and try again." };
  }
  const name = formData.get("name") as string;
  const email = formData.get("email") as string;
  const phone = formData.get("phone") as string;
  const contactRoute = formData.get("contactRoute") as string;
  const preferredRoute = (formData.get("preferredRoute") as string) || "Not Specified";
  const role = formData.get("role") as string;
  const offer = formData.get("offer") as string;
  const difficultConv = formData.get("difficultConv") as string;
  const handleBetter = formData.get("handleBetter") as string;
  const schedule = formData.get("schedule") as string;
  const access = formData.get("access") as string;
  const approver = formData.get("approver") as string;
  const payment = formData.get("payment") as string;
  const fitCall = formData.get("fitCall") as string;
  const wantReminders = formData.get("wantReminders") === "on";
  const readinessAnswers = {
    comprehension: (formData.get("readinessComprehension") as string) || "",
    device: (formData.get("readinessDevice") as string) || "",
    internet: (formData.get("readinessInternet") as string) || "",
    powerPlan: (formData.get("readinessPower") as string) || "",
    weeklyHours: Number(formData.get("readinessHours") || 0),
    goal: handleBetter || "",
    sponsoredInterest: formData.get("sponsoredInterest") === "on",
  };
  const readiness = assessReadiness(readinessAnswers);

  try {
    const homeOrgId = await resolveDssOrganizationId(db as any, null);
    if (!homeOrgId) throw new Error("No organization found");
    const org = { id: homeOrgId };

    // Create the Lead in the Revenue Engine
    const lead = await db.lead.create({
      data: {
        name,
        email,
        phone,
        type: "MARKETING_LEAD",
        status: "NEW",
        source: "DSS Application Form",
        organizationId: org.id,
        message: `New DSS Application. Route: ${preferredRoute}, Role: ${role}, Offer: ${offer}, Payment: ${payment}`,
        qualificationData: {
          create: {
            authority: approver,
            budget: payment,
            timeline: schedule,
            need: handleBetter,
            customData: JSON.stringify({
              preferredRoute,
              contactRoute,
              difficultConv,
              access,
              fitCall,
              wantReminders
            })
          }
        }
      }
    });

    // Fire initial Revenue Action (Review Fit)
    await db.revenueAction.create({
      data: {
        type: "REVIEW_DSS_APPLICATION",
        reason: "New application needs fit review before invoice",
        priority: 80,
        recommendedActor: "HUMAN",
        status: "PENDING",
        organizationId: org.id,
        leadId: lead.id,
      }
    });

    try {
      await (db as any).dssReadinessCheck.create({
        data: {
          organizationId: org.id, leadId: lead.id, email, name,
          result: readiness.result,
          supportFlags: JSON.stringify(readiness.supportFlags),
          answers: JSON.stringify(readinessAnswers),
          sponsoredInterest: readinessAnswers.sponsoredInterest,
        },
      });
    } catch (err) { console.warn("[DSS readiness] deferred (migration?)", err); }

    await recordFunnelEvent(db as any, { organizationId: org.id, event: "DSS_FUNNEL_APPLY", resourceId: lead.id, metadata: { readiness: readiness.result, sponsoredInterest: readinessAnswers.sponsoredInterest } });

    // Automatic admissions: readiness decides, system accepts,
    // Emmanuel handles exceptions only (11 Dec 2026).
    let admissionOutcome = "";
    try {
      const admission = await processApplicant(db as any, {
        lead: { id: lead.id, name, email: String(email || "").trim().toLowerCase() },
        organizationId: org.id,
        programme: programmeForApplicant(preferredRoute, preferredRoute),
        readinessResult: readiness.result,
        sponsoredInterest: readinessAnswers.sponsoredInterest,
      });
      admissionOutcome = admission.outcome;
    } catch (err) { console.warn("[DSS auto-admissions]", err); }

    // Applicant confirmation + team alert (non-blocking, logged on failure).
    // Auto-accepted / not-yet applicants already got their specific
    // email from the pipeline — no duplicate generic confirmation.
    // This path previously sent neither, so applications could sit unseen.
    try {
      if (!["ACCEPTED_SCHOLARSHIP", "ACCEPTED_STANDARD", "ALREADY_ACCEPTED", "NOT_YET_SUPPORT"].includes(admissionOutcome)) {
      const { sendTransactionalEmailEvent } = await import("@/lib/email/service");
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://www.closecrafthq.com";
      await sendTransactionalEmailEvent({
        templateId: "DSS-01",
        recipientEmail: String(email || "").trim().toLowerCase(),
        recipientName: name,
        data: {
          first_name: String(name || "there").split(" ")[0],
          programme_name: "Digital Sales School",
          cohort_name: "January 2027 cohort",
          review_required: true,
          application_url: `${baseUrl}/dss/apply`,
          application_reference: `DSS-APP-${lead.id.substring(0, 8).toUpperCase()}`,
        },
        deduplicationKey: `dss-app-${lead.id}`,
        sourceEvent: "DSS_APPLICATION_SUBMITTED",
        organizationId: org.id,
      });
      }
    } catch (err) { console.warn("[DSS-01 confirmation]", err); }
    try {
      const { dispatchNotificationAlert } = await import("@/lib/notifications/router");
      const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      await dispatchNotificationAlert({
        category: "DSS",
        subject: `New DSS application: ${name} (${preferredRoute}) — ${admissionOutcome || 'manual review'}`,
        text: `New Digital Sales School application received.\n\nApplicant: ${name} (${email})\nPhone: ${phone}\nRoute: ${preferredRoute}\nReadiness: ${readiness.result}\nGoal: ${handleBetter}\n\nReview in DSS Admin: https://www.closecrafthq.com/dss/admin/applications`,
        html: `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;"><h2 style="color: #0A2E6E;">New DSS application</h2><p><strong>${esc(name)}</strong> (${esc(email)})</p><p>Phone: ${esc(phone)}<br>Route: ${esc(preferredRoute)}<br>Readiness: ${esc(readiness.result)}</p><p>Goal: <em>${esc(handleBetter)}</em></p><p><a href="https://www.closecrafthq.com/dss/admin/applications">Open Admissions Queue</a> — the application is waiting for review.</p></div>`,
      });
    } catch (err) { console.warn("[DSS application alert]", err); }
    revalidatePath("/(saas)/leads");
    return { success: true, readiness: { result: readiness.result, headline: readiness.headline, nextSteps: readiness.nextSteps } };
  } catch (error) {
    console.error("Failed to submit DSS application:", error);
    return { success: false, error: "Failed to submit application" };
  }
}
