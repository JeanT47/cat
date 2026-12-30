'use client';

/** Phone only: folds a block of filters behind one button. On wider screens the filters are always shown. */
import { useState } from 'react';

export function Collapse({ active = 0, children }: { active?: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn collapse-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        Filters{active > 0 ? ` (${active})` : ''} {open ? '▴' : '▾'}
      </button>
      <div className={open ? 'collapse open' : 'collapse'}>{children}</div>
    </>
  );
}
