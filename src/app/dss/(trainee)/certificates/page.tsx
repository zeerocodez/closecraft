import React from 'react';
import Link from 'next/link';
import { ArrowRight, Award, BadgeCheck } from 'lucide-react';
import { db } from '@/lib/db';
import { auth } from '@/lib/auth';
import { StudentPage, Card, btnPrimary, btnQuiet } from '../student-ui';
import { certificateLinkedInShareUrl } from '@/lib/dss/certificate';

export const metadata = {
  title: 'My certificate | Digital Sales School',
  description: 'Your DSS certificate and its public verification link.',
};

/** Real credentials only — no mock state (11 Dec 2026 rebuild). */
export default async function CertificatesPage() {
  const session = await auth();
  if (!session?.user?.id) {
    return (
      <StudentPage>
        <Card>
          <h1 className="text-2xl font-bold text-student-navy">Please sign in again</h1>
          <Link href="/login" className={`${btnPrimary} mt-5`}>Sign in</Link>
        </Card>
      </StudentPage>
    );
  }

  const credentials = await (db as any).verifiableCredential
    .findMany({
      where: { userId: session.user.id },
      orderBy: { issuedAt: 'desc' },
    })
    .catch(() => []);

  return (
    <StudentPage>
      <div className="space-y-5">
        <header>
          <h1 className="flex items-center gap-2 text-3xl font-bold text-student-navy">
            <Award size={30} className="text-student-blue" /> My certificate
          </h1>
          <p className="mt-2 max-w-2xl text-student-body">
            Pass the final exam at 12 of 16 and your certificate is issued automatically —
            it appears here with a public link anyone can use to check it is real, employers
            included.
          </p>
        </header>

        {credentials.length === 0 ? (
          <Card>
            <h2 className="text-xl font-bold text-student-navy">No certificate yet</h2>
            <p className="mt-2 text-student-body">
              That is normal — it comes at the end. Your path: finish the lessons, guided
              practice, scored practice chats, then pass the final exam (12 of 16).
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/dss/dashboard" className={btnPrimary}>
                See my next step <ArrowRight size={18} />
              </Link>
              <Link href="/dss/examinations" className={btnQuiet}>How the final exam works</Link>
            </div>
          </Card>
        ) : (
          credentials.map((cred: any) => (
            <Card key={cred.id} className="border-student-success/50">
              <p className="inline-flex items-center gap-2 rounded-full bg-student-success-soft px-3 py-1.5 font-bold text-student-success">
                <BadgeCheck size={18} />
                {cred.status === 'ACTIVE' ? 'Verified certificate' : 'Certificate revoked'}
              </p>
              <h2 className="mt-3 text-2xl font-bold text-student-navy">{cred.trackTitle}</h2>
              <p className="mt-1 text-student-body">
                Exam score: {cred.verifiedScore} of 16 · Issued{' '}
                {new Date(cred.issuedAt).toLocaleDateString('en-GB', {
                  day: 'numeric', month: 'long', year: 'numeric',
                })}
              </p>
              {cred.status === 'ACTIVE' && (
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link href={`/dss/verify/${cred.uniqueCode}/certificate`} target="_blank" className={btnPrimary}>
                    View / print certificate
                  </Link>
                  <a href={`/api/dss/certificate/${cred.uniqueCode}?format=pdf`} className={btnQuiet}>
                    Download PDF (with QR)
                  </a>
                  <a href={`/api/dss/certificate/${cred.uniqueCode}?format=svg`} className={btnQuiet}>
                    Download image
                  </a>
                  <Link href={`/dss/verify/${cred.uniqueCode}`} target="_blank" className={btnQuiet}>
                    Employer verification page
                  </Link>
                  <a
                    href={certificateLinkedInShareUrl('https://www.closecrafthq.com', cred.uniqueCode, cred.trackTitle)}
                    target="_blank"
                    rel="noreferrer"
                    className={btnQuiet}
                  >
                    Share on LinkedIn
                  </a>
                </div>
              )}
              <p className="mt-3 font-mono text-sm text-student-body">Certificate ID: {cred.uniqueCode}</p>
              {cred.status !== 'ACTIVE' && cred.revocationReason && (
                <p className="mt-2 text-student-body">Reason: {cred.revocationReason}</p>
              )}
            </Card>
          ))
        )}
      </div>
    </StudentPage>
  );
}
