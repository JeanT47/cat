'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Sidebar link that highlights itself on its own page. */
export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = path === href || (href !== '/' && path.startsWith(`${href}/`));
  return <Link href={href} className={active ? 'active' : undefined}>{children}</Link>;
}
