import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { extractCommitmentsFromText } from '@/lib/commitments/commitmentService';
import { rateLimit } from '@/lib/rateLimit';

export async function POST(req: Request) {
  try {
    const session = await auth();
    const organizationId = (session as any)?.organizationId;
    if (!session?.user?.id || !organizationId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const limiter = await rateLimit(`commitments-extract:${session.user.id}`, 20, 5 * 60 * 1000);
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Too many requests. Please wait a moment.' }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    if (!body || !body.text || typeof body.text !== 'string' || !body.text.trim()) {
      return NextResponse.json({ error: 'Conversation or note text is required' }, { status: 400 });
    }
    if (body.text.length > 8000) {
      return NextResponse.json({ error: 'Text is too long. Please shorten it to 8,000 characters or less.' }, { status: 400 });
    }

    const suggestions = await extractCommitmentsFromText(body.text);

    return NextResponse.json({ success: true, suggestions });
  } catch (err: any) {
    console.error('[API /commitments/extract Error]:', err);
    return NextResponse.json({ error: 'Failed to extract commitments' }, { status: 500 });
  }
}
