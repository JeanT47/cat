import { Shell } from '@/components/Shell';
import { getViewer } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  return <Shell viewer={viewer}>{children}</Shell>;
}
