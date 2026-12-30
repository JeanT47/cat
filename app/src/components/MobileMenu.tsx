'use client';

/** Phone only: a "Menu" button that opens the navigation. On wider screens the navigation is always shown. */
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export function MobileMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (
    <>
      <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="main-nav" onClick={() => setOpen(!open)}>
        {open ? '✕ Close' : '☰ Menu'}
      </button>
      <nav id="main-nav" className={open ? 'nav open' : 'nav'}>{children}</nav>
    </>
  );
}
