"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { submitDSSApplication } from './actions';
import DSSPublicHeader from '@/components/dss/DSSPublicHeader';
import DSSPublicFooter from '@/components/dss/DSSPublicFooter';

export default function DSSApplyPage() {
  const [submitted, setSubmitted] = useState(false);
  const [readiness, setReadiness] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (submitted) {
    return (
      <div className="dss-public flex min-h-screen flex-col bg-canvas font-sans text-gray-300">
        <DSSPublicHeader />
        <main className="flex flex-1 flex-col items-center justify-center p-6">
          <div className="max-w-lg rounded-2xl border border-white/5 bg-dss-field p-12 text-center">
            <ShieldCheck className="mx-auto mb-6 h-16 w-16 text-dss-green" />
            <h2 className="mb-4 text-2xl font-bold text-white">Application Received</h2>
            <p className="mb-4 leading-relaxed text-gray-300">
              Your application has been received. We will contact you using the details provided with programme information and the next step.
            </p>
            {readiness && (
              <div className="mb-8 rounded-xl bg-white/5 p-4 text-left">
                <p className="font-bold text-white">Your readiness check: {readiness.headline}</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-300">
                  {(readiness.nextSteps || []).map((step: string) => <li key={step}>{step}</li>)}
                </ul>
                <p className="mt-2 text-xs text-gray-400">This check never rejects you by itself — it tells us how to support you. Admissions confirms your seat, pod and coach.</p>
              </div>
            )}
            <Link href="/dss" className="font-bold text-dss-sky hover:underline">
              Return to Digital Sales School
            </Link>
          </div>
        </main>
        <DSSPublicFooter />
      </div>
    );
  }

  return (
    <div className="dss-public flex min-h-screen flex-col bg-canvas font-sans text-gray-300">
      <DSSPublicHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-6 pb-24 pt-12">
          <div className="text-center mb-12">
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-white mb-6">
            Digital Sales School Cohort Application
          </h1>
          <p className="text-lg text-gray-400">
            Tell us what you want to improve, your schedule availability, and select your preferred route (Setters Route: ₦150,000 / $150 • Closers Route: ₦150,000 / $150 • Live Role Plays/Internship: ₦150,000 / $150 • Both Routes: ₦250,000 / $250 (founding cohort ₦225,000)). This form requests a fit review; it does not reserve a paid place. Read the full program breakdown at <Link href="/dss" className="text-dss-green hover:underline">the landing page</Link> before submitting.
          </p>
        </div>

        <div className="bg-dss-field p-6 sm:p-8 rounded-2xl border border-white/5 w-full">
          {errorMessage && (
            <div className="mb-6 p-4 rounded-lg bg-red-900/40 border border-red-500/50 text-red-200 text-sm">
              {errorMessage}
            </div>
          )}
          <form className="space-y-8" action={async (formData) => {
            setSubmitting(true);
            setErrorMessage(null);
            try {
              const res = await submitDSSApplication(formData);
              if (res.success) {
                setReadiness((res as any).readiness || null);
                setSubmitted(true);
              } else {
                setErrorMessage(res.error || "Failed to submit application. Please try again.");
              }
            } catch {
              setErrorMessage("An unexpected error occurred. Please try again.");
            } finally {
              setSubmitting(false);
            }
          }}>
            
            {/* 1 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">1. Full Name <span className="text-red-500">*</span></label>
              <input type="text" name="name" required className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none" />
            </div>

            {/* 2 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">2. Email Address <span className="text-red-500">*</span></label>
              <p className="text-xs text-gray-500 mb-2">Use this for admission messages.</p>
              <input type="email" name="email" required className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none" />
            </div>

            {/* 3 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">3. Phone number and preferred contact route <span className="text-red-500">*</span></label>
              <p className="text-xs text-gray-500 mb-2">Choosing a route does not authorize unrelated marketing.</p>
              <div className="flex gap-4 mb-3">
                <input type="tel" name="phone" required placeholder="Phone number" className="flex-1 h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none" />
                <select name="contactRoute" required className="h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none">
                  <option value="">Contact via...</option>
                  <option value="email">Email</option>
                  <option value="phone">Phone Call</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </div>
            </div>

            {/* Preferred Route */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">4. Which DSS Route are you applying for? <span className="text-red-500">*</span></label>
              <p className="text-xs text-gray-500 mb-2">Select the track that matches your immediate revenue goal.</p>
              <select name="preferredRoute" required className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-sky focus:outline-none">
                <option value="">Select your preferred route...</option>
                <option value="DSS Four-Week Remote Sales Sprint (Remote Sales Starter)">
                  DSS Four-Week Remote Sales Sprint — Remote Sales Starter
                </option>
                <option value="DSS Four-Week Remote Sales Sprint (Business Builder)">
                  DSS Four-Week Remote Sales Sprint — Business Builder
                </option>
                <option value="Setters Route (₦150,000 / $150)">Setters Route (₦150,000 / $150) — Outbound Prospecting & Appointment Setting</option>
                <option value="Closers Route (₦150,000 / $150)">Closers Route (₦150,000 / $150) — High-Ticket Discovery & Deal Closing</option>
                <option value="Live Role Plays / Internship Track (₦150,000 / $150)">Live Role Plays / Internship Track (₦150,000 / $150) — Live Role-Play Practice Sessions</option>
                <option value="Both Routes Bundle (₦150,000 / $150)">Both Routes Bundle (₦150,000 / $150) — Complete Sales Mastery</option>
              </select>
            </div>

            {/* 5 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">5. Which best describes your current work? <span className="text-red-500">*</span></label>
              <select name="role" required className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none">
                <option value="">Select role...</option>
                <option>Business Owner</option>
                <option>Tech Founder</option>
                <option>Founder building with AI tools</option>
                <option>Service Provider</option>
                <option>Salesperson</option>
                <option>Aspiring Sales Professional</option>
                <option>Other</option>
              </select>
            </div>

            {/* 6 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">6. What offer do you sell, or what sales role are you preparing for? <span className="text-red-500">*</span></label>
              <textarea name="offer" required rows={3} className="w-full p-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none" placeholder="A business link is optional."></textarea>
            </div>

            {/* 7 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">7. Describe one recent sales conversation you found difficult. <span className="text-red-500">*</span></label>
              <p className="text-xs text-gray-500 mb-2">Please remove customer names and private details.</p>
              <textarea name="difficultConv" required rows={3} className="w-full p-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none"></textarea>
            </div>

            {/* 8 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">8. What would you like to handle better after the programme? <span className="text-red-500">*</span></label>
              <p className="text-xs text-gray-500 mb-2">Ask for a skill or behaviour, rather than an earnings target alone.</p>
              <textarea name="handleBetter" required rows={3} className="w-full p-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none"></textarea>
            </div>

            {/* 9 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">9. Can you attend Monday and Wednesday classes from 7 pm to 8.30 pm WAT, from 9 November to 30 December? <span className="text-red-500">*</span></label>
              <select name="schedule" required className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none">
                <option value="">Select answer...</option>
                <option>Yes</option>
                <option>I need to discuss a conflict</option>
                <option>No</option>
              </select>
            </div>

            {/* 10 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">10. Can you allow about two additional hours weekly for exercises, with adequate data and laptop access? <span className="text-red-500">*</span></label>
              <select name="access" required className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none">
                <option value="">Select answer...</option>
                <option>Yes</option>
                <option>I need to discuss access or time</option>
              </select>
            </div>

            {/* 11 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">11. Who will approve and pay for your place? <span className="text-red-500">*</span></label>
              <select name="approver" required className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none">
                <option value="">Select answer...</option>
                <option>I will</option>
                <option>My business will</option>
                <option>An employer or another sponsor will</option>
                <option>Approval is still undecided</option>
              </select>
            </div>

            {/* 12 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">12. Which payment arrangement would you like us to review? <span className="text-red-500">*</span></label>
              <p className="text-xs text-gray-500 mb-2">This is not a credit application or an immediate commitment to pay.</p>
              <select name="payment" required className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none">
                <option value="">Select answer...</option>
                <option>Setters Route (₦150,000 / $150 Full Payment)</option>
                <option>Closers Route (₦150,000 / $150 Full Payment)</option>
                <option>Live Role Plays / Internship Track (₦150,000 / $150 Full Payment)</option>
                <option>Both Routes Bundle (₦150,000 / $150 Full Payment - Save ₦50k/$50)</option>
                <option>Two-Part Installment Arrangement</option>
                <option>Corporate / Employer Direct Invoice</option>
                <option>I need to discuss whether another arrangement is workable</option>
              </select>
            </div>

            {/* 12 */}
            <div>
              <label className="block text-sm font-bold text-white mb-2">12. Would you like a short fit call? <span className="text-red-500">*</span></label>
              <select name="fitCall" required className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none">
                <option value="">Select answer...</option>
                <option>Yes, through booking link</option>
                <option>Please review by my selected contact route first</option>
              </select>
            </div>

            {/* Readiness check — not pedigree (Jan cohort plan) */}
            <div className="space-y-5 rounded-xl border border-white/10 p-4">
              <p className="text-base font-bold text-white">Readiness check — 2 minutes, no wrong background</p>
              <p className="text-xs text-gray-400">We do not ask for certificates or pedigree. This tells us how to support you so you finish. January cohort: 45 seats maximum, pods of 10–15, a named coach, feedback within 24 hours.</p>
              <div>
                <label className="block text-sm font-bold text-white mb-2">In your own words: what does a sales setter do? (2–3 short sentences)</label>
                <textarea name="readinessComprehension" rows={3} className="w-full p-3 rounded-lg bg-canvas text-white border border-white/10 focus:border-dss-green focus:outline-none" placeholder="Example: A setter starts conversations with people who showed interest, asks short questions, and books a call with the closer." />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className="block text-sm font-bold text-white mb-2">Device you will study on</label>
                  <select name="readinessDevice" className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10">
                    <option value="">Select…</option><option value="smartphone">My smartphone</option><option value="laptop">My laptop</option>
                    <option value="shared">Shared device</option><option value="none">No regular device yet</option></select></div>
                <div><label className="block text-sm font-bold text-white mb-2">Internet / data</label>
                  <select name="readinessInternet" className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10">
                    <option value="">Select…</option><option value="reliable">Reliable most days</option>
                    <option value="sometimes">Sometimes — data runs out</option><option value="rarely">Rarely</option></select></div>
                <div><label className="block text-sm font-bold text-white mb-2">Power plan for study days</label>
                  <select name="readinessPower" className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10">
                    <option value="">Select…</option><option value="yes">Yes — charging/backup sorted</option>
                    <option value="partial">Partial</option><option value="no">Not yet</option></select></div>
                <div><label className="block text-sm font-bold text-white mb-2">Focused hours you can protect weekly</label>
                  <input type="number" name="readinessHours" min={0} max={40} placeholder="e.g. 7" className="w-full h-12 px-3 rounded-lg bg-canvas text-white border border-white/10" /></div>
              </div>
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" name="sponsoredInterest" className="mt-1 w-4 h-4" />
                <span className="text-sm text-gray-300">I would like to be considered for a sponsored seat if one is open.
                  <span className="block text-xs text-gray-500 mt-1">Sponsored seats are limited and allocated by admissions. Asking is private and does not hurt your application. If none are open, you join the waitlist.</span></span>
              </label>
            </div>

            {/* 13 & 14 */}
            <div className="space-y-4 pt-4 border-t border-white/10">
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" name="readSchedule" required className="mt-1 w-4 h-4 text-dss-green bg-canvas border-white/20 rounded focus:ring-dss-green" />
                <span className="text-sm text-gray-300">I have read the programme schedule and understand that employment and internship selection are separate from tuition. <span className="text-red-500">*</span></span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" name="wantReminders" className="mt-1 w-4 h-4 text-dss-green bg-canvas border-white/20 rounded focus:ring-dss-green" />
                <span className="text-sm text-gray-300">
                  I would like WhatsApp programme reminders and future DSS updates. 
                  <span className="block text-xs text-gray-500 mt-1">You can stop these updates by replying STOP. Your choice does not affect your application.</span>
                </span>
              </label>
            </div>

            <button 
              type="submit" 
              disabled={submitting} aria-busy={submitting || undefined}
              className={`w-full h-14 ${submitting ? 'bg-gray-600 opacity-70 cursor-not-allowed' : 'bg-dss-green hover:bg-dss-green-hover'} text-white font-bold rounded-lg mt-8 flex items-center justify-center gap-2 transition-colors shadow-lg shadow-dss-green/20`}
            >
              {submitting ? "Submitting Application..." : "Submit Request for Fit Review"} <ArrowRight size={18} />
            </button>
          </form>
        </div>

      </main>
      <DSSPublicFooter />
    </div>
  );
}
