"use server";

import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { assessReadiness } from "@/lib/dss/cohort-system";
import { recordFunnelEvent } from "@/lib/dss/cohort-service";

export async function submitDSSApplication(formData: FormData) {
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
    const org = await db.organization.findFirst(); // Using first org for now
    if (!org) throw new Error("No organization found");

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
    revalidatePath("/(saas)/leads");
    return { success: true, readiness: { result: readiness.result, headline: readiness.headline, nextSteps: readiness.nextSteps } };
  } catch (error) {
    console.error("Failed to submit DSS application:", error);
    return { success: false, error: "Failed to submit application" };
  }
}
