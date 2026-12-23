import { redirect } from 'next/navigation';
import { getViewer, HOME } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const viewer = await getViewer();
  redirect(HOME[viewer.role]);
}
