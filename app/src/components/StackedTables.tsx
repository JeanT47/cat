'use client';

/** Copies each column title onto its cells, so that on a phone a table row can be shown as a card (see globals.css). */
import { useEffect } from 'react';

function label(root: ParentNode) {
  root.querySelectorAll('table').forEach((table) => {
    const head = table.querySelector('tr');
    if (!head?.querySelector('th')) return; // no column titles: keep it as a plain table
    const titles = Array.from(head.children, (th) => th.textContent?.trim() ?? '');
    table.classList.add('stack');
    head.classList.add('stack-head');
    table.querySelectorAll('tr').forEach((row) => {
      if (row === head) return;
      Array.from(row.children).forEach((cell, i) => cell.setAttribute('data-label', (cell as HTMLTableCellElement).colSpan > 1 ? '' : titles[i] ?? ''));
    });
  });
}

export function StackedTables() {
  useEffect(() => {
    label(document);
    const observer = new MutationObserver(() => label(document));
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return null;
}
