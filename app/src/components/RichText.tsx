/**
 * Shows an assistant answer: plain text with `[label](/page)` links turned into real links and **bold** kept.
 * Only links inside the app (starting with a single "/") are made clickable, so an answer can never send you elsewhere.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

const TOKEN = /\[([^\]]+)\]\((\/[^)\s]*)\)|\*\*([^*]+)\*\*/g;

export function RichText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const at = match.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    if (match[2] !== undefined && !match[2].startsWith('//')) {
      parts.push(<Link key={at} href={match[2]} className="chat-link">{match[1]}</Link>);
    } else if (match[3] !== undefined) {
      parts.push(<b key={at}>{match[3]}</b>);
    } else {
      parts.push(match[0]);
    }
    last = at + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
