import { NextResponse } from 'next/server';
import { getIndex } from '@/db/repository';
import { HOME, SESSION_COOKIE } from '@/lib/session';

/** Demo sign-in: remember who is using the tool. */
export async function POST(req: Request) {
  const { userId } = (await req.json()) as { userId: string };
  const user = getIndex().snapshot.users.find((u) => u.id === userId);
  if (!user) return NextResponse.json({ error: 'Unknown user' }, { status: 400 });
  const res = NextResponse.json({ home: HOME[user.role] });
  res.cookies.set(SESSION_COOKIE, user.id, { path: '/', httpOnly: true, sameSite: 'lax' });
  return res;
}
