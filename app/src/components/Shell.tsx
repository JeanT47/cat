/** Page frame: sidebar menu of the current role (bottom tab bar on phones), top bar with persona switcher and alert bell. */
import Link from 'next/link';
import { PersonaSwitcher } from './PersonaSwitcher';
import { getIndex } from '@/db/repository';
import { alertsFor, countByLevel } from '@/services/alerts';
import { HOME, ROLE_LABEL, type CurrentUser } from '@/lib/session';
import type { Role } from '@/domain/types';
import { NavLink } from './NavLink';
import { TabBar } from './TabBar';
import { StackedTables } from './StackedTables';
import { waitingForCount } from '@/services/proposals';

interface NavItem {
  href: string;
  label: string;
  section?: string;
}

const HOME_ITEM: NavItem = { href: '/home', label: "Cat's-Eye (home)", section: 'Home' };
const WORK: NavItem[] = [
  { href: '/alerts', label: 'Alerts', section: 'Work' },
  { href: '/deals', label: 'Deals & pipeline' },
  { href: '/people', label: 'People' },
  { href: '/requests', label: 'Staffing requests' },
  { href: '/matching', label: 'Matching' },
  { href: '/validations', label: 'Validations' },
  { href: '/ingest', label: 'Inbox (emails, meetings)' },
  { href: '/outbox', label: 'Outbox' },
  { href: '/slack', label: 'Slack' },
  { href: '/skills', label: 'Assistant skills' },
];

const MENU: Record<Role, NavItem[]> = {
  leadership: [
    HOME_ITEM,
    { href: '/leadership/staffing', label: 'Staffing', section: 'Dashboards' },
    { href: '/leadership/revenue', label: 'Revenue' },
    { href: '/leadership/forecast', label: 'Forecast (12 months)' },
    { href: '/leadership/clients', label: 'Clients' },
    { href: '/planning', label: 'Planning' },
    ...WORK,
    { href: '/connectors', label: 'Connectors' },
    { href: '/leadership/costs', label: 'Run cost' },
  ],
  staffing_manager: [HOME_ITEM, { href: '/manager', label: 'Opportunities & forecast', section: 'Dashboards' }, { href: '/planning', label: 'Planning' }, ...WORK],
  account_lead: [
    HOME_ITEM,
    { href: '/clients', label: 'My clients', section: 'Dashboards' },
    ...WORK.filter((item) => item.href !== '/matching').map((item) => (item.href === '/deals' ? { ...item, label: 'My deals' } : item)),
  ],
};

export function Shell({ viewer, children }: { viewer: CurrentUser; children: React.ReactNode }) {
  const ix = getIndex();
  const counts = countByLevel(alertsFor(viewer));
  const options = ix.snapshot.users.map((u) => ({
    id: u.id,
    label: `${u.name}, ${ROLE_LABEL[u.role]}${u.locationId ? ` (${ix.location.get(u.locationId)?.name})` : ''}`,
  }));
  const waiting = waitingForCount(viewer);
  const menu = MENU[viewer.role].map((item) => (item.href === '/validations' && waiting > 0 ? { ...item, label: `Validations (${waiting})` } : item));
  const links = menu.map((item) => (
    <div key={item.href}>
      {item.section && <div className="section">{item.section}</div>}
      <NavLink href={item.href}>{item.label}</NavLink>
    </div>
  ));

  return (
    <div className="shell">
      <StackedTables />
      <aside className="sidebar">
        <Link href={HOME[viewer.role]} className="logo"><img src="/logo.svg" alt="" className="logo-eye" width={32} height={32} /> <span className="logo-text">Cat&apos;s-Eye</span></Link>
        <nav className="nav">{links}</nav>
        <div className="sidebar-foot">Demo data only. Today is {ix.snapshot.today}.</div>
      </aside>
      <TabBar>{links}</TabBar>
      <div className="main">
        <div className="topbar">
          <span className="demo-banner">Synthetic demo data</span>
          <div className="spacer" />
          <Link href="/alerts" className="bell" title="Alerts that still need an action: new, answered, or not answered in time">
            Alerts
            {counts.critical + counts.warning + counts.info === 0 && <span className="muted"> none to handle</span>}
            {counts.critical > 0 && <span className="bell-count critical"> {counts.critical} critical</span>}
            {counts.warning > 0 && <span className="bell-count warning"> {counts.warning} warning</span>}
            {counts.info > 0 && <span className="bell-count muted"> {counts.info} info</span>}
          </Link>
          <PersonaSwitcher current={viewer.userId} options={options} />
        </div>
        {children}
      </div>
    </div>
  );
}
