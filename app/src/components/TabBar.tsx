'use client';

/** Phone only: bottom tab bar with the four main pages, and a sheet with the full menu. Hidden on wider screens. */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const TABS = [
  { href: '/home', label: 'Home', icon: 'M3 11 12 4l9 7M5.5 9.5V20h13V9.5' },
  { href: '/alerts', label: 'Alerts', icon: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4' },
  { href: '/deals', label: 'Deals', icon: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16' },
  { href: '/people', label: 'People', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.5' },
];

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export function TabBar({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  const on = (href: string) => !open && (path === href || path.startsWith(`${href}/`));

  return (
    <>
      {open && <div className="sheet-backdrop" onClick={() => setOpen(false)} />}
      {open && (
        <nav id="menu-sheet" className="nav sheet" aria-label="All pages" onClick={() => setOpen(false)}>{children}</nav>
      )}
      <nav className="tabbar" aria-label="Main pages">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className={on(t.href) ? 'active' : undefined} onClick={() => setOpen(false)}>
            <Icon d={t.icon} />{t.label}
          </Link>
        ))}
        <button type="button" className={open ? 'active' : undefined} aria-expanded={open} aria-controls="menu-sheet" onClick={() => setOpen(!open)}>
          <Icon d="M4 7h16M4 12h16M4 17h16" />Menu
        </button>
      </nav>
    </>
  );
}
