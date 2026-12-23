import Link from 'next/link';

export function LeadershipTabs({ active }: { active: 'staffing' | 'revenue' | 'forecast' }) {
  return (
    <div className="tabs">
      <Link href="/leadership/staffing" className={active === 'staffing' ? 'active' : ''}>Staffing</Link>
      <Link href="/leadership/revenue" className={active === 'revenue' ? 'active' : ''}>Revenue</Link>
      <Link href="/leadership/forecast" className={active === 'forecast' ? 'active' : ''}>Forecast</Link>
    </div>
  );
}
