import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { startSharedSession } from '../../../../../backend/auth';
import { getStore } from '../../../../../backend/lib/store';

/** The shared site password → the shared front-desk session (owner role). */
export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const store = getStore();
  const minute = Math.floor(Date.now() / 60_000);
  // Per IP, plus a global ceiling so guessing from many IPs stays slow too.
  if (
    (await store.incr(`site-password:${ip}:${minute}`, 90)) > 10 ||
    (await store.incr(`site-password:all:${Math.floor(minute / 60)}`, 3700)) > 100
  ) {
    return NextResponse.json({ error: 'too many attempts' }, { status: 429 });
  }
  const { password } = (await req.json().catch(() => ({}))) as { password?: unknown };
  const expected = process.env.SITE_PASSWORD;
  const digest = (s: string) => createHash('sha256').update(s).digest();
  if (!expected || typeof password !== 'string' || !timingSafeEqual(digest(password), digest(expected))) {
    return NextResponse.json({ error: 'wrong password' }, { status: 401 });
  }
  if (!(await startSharedSession())) return NextResponse.json({ error: 'could not start session' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
