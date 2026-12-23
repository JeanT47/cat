'use client';

/**
 * The planning: one row per person with a bar per mission (timeline), or the list of coming starts and ends (agenda).
 * Zoom, filters (person, client, team, skill, availability), grouping and colour modes all run in the browser from the
 * view model, so every change is instant. The state is kept in the URL so a view can be shared and linked to.
 */
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { freeCapacity, freeFrom, isAvailable, type Booking, type FreeCapacity } from '@/domain/availability';
import { addDays, fromDayNumber, toDayNumber, weekStart } from '@/domain/dates';
import { SENIORITIES } from '@/domain/types';
import { expandPlanning, type PlanItem, type PlanningData, type PlanningView, type PlanRow } from '@/services/planning-view';

type GroupBy = 'team' | 'client' | 'seniority' | 'zone' | 'none';
type ColorBy = 'status' | 'client' | 'overlap' | 'mode';
type Focus = 'all' | 'soon' | 'starting' | 'ending' | 'free';
type Mode = 'timeline' | 'agenda';

/** Values read from the page address; anything unknown is ignored. */
export interface PlanningInitial {
  q?: string; client?: string; fn?: string; skill?: string; level?: string; focus?: string;
  group?: string; color?: string; from?: string; to?: string; free?: string; mode?: string;
}

const GROUPS: GroupBy[] = ['team', 'client', 'seniority', 'zone', 'none'];
const COLORS: ColorBy[] = ['status', 'client', 'overlap', 'mode'];
const FOCUSES: Focus[] = ['all', 'soon', 'starting', 'ending', 'free'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const pick = <T extends string>(value: string | undefined, allowed: T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);

const LANE_HEIGHT = 26;
/** Heights used to place rows without measuring them. */
const GROUP_HEIGHT = 30;
const HEAD_HEIGHT = 52;
/** Rows drawn above and below the visible area, in pixels. */
const OVERSCAN = 400;
/** A row is never shorter than this, so the name and its second line fit. */
const MIN_ROW_HEIGHT = 44;
/** Zoom presets, in pixels per day. */
const ZOOMS = [
  { label: 'Days', ppd: 36 },
  { label: 'Weeks', ppd: 14 },
  { label: 'Months', ppd: 5 },
  { label: 'Quarters', ppd: 2 },
];
const MIN_PPD = 1.5;
const MAX_PPD = 60;
/** Days before today shown at the left edge when the page opens. */
const LEAD_DAYS = 14;
/** The agenda lists starts and ends in this many days from today. */
const AGENDA_DAYS = 60;
const PHONE_WIDTH = 860;

interface Paint { background: string; color: string }

const STATUS_PAINT: Record<PlanItem['status'], Paint> = {
  'starting-soon': { background: '#3f6fb5', color: '#fff' },
  'ending-soon': { background: '#e3a21a', color: '#1d1612' },
  running: { background: '#8cc4a6', color: '#1d1612' },
  later: { background: '#c3d1ea', color: '#1d1612' },
  past: { background: '#ddd7cf', color: '#5b5148' },
  absence: { background: 'repeating-linear-gradient(135deg, #cfc7bd 0 4px, #e8e2da 4px 8px)', color: '#4a4036' },
};
const STATUS_LABEL: Record<PlanItem['status'], string> = {
  'starting-soon': 'Starts within 30 days',
  'ending-soon': 'Ends within 30 days',
  running: 'Running',
  later: 'Starts later',
  past: 'Finished',
  absence: 'Absence',
};
const MODE_PAINT: Record<string, Paint> = {
  remote: { background: '#3f6fb5', color: '#fff' },
  'on-site': { background: '#b94d04', color: '#fff' },
  hybrid: { background: '#7a6e63', color: '#fff' },
};
const CLIENT_COLOURS = ['#f2b880', '#9fc5e8', '#a9d9b5', '#e6b8d4', '#f0d77a', '#b9b4e6', '#8fd3d0', '#e8a39b', '#c9d98a', '#d1b79b', '#a3b8d9', '#e0c3e8'];

function clientPaint(clientId: string | undefined): Paint {
  let hash = 0;
  for (const ch of clientId ?? '') hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return { background: CLIENT_COLOURS[hash % CLIENT_COLOURS.length], color: '#1d1612' };
}

function overlapPaint(hours: number | null | undefined): Paint {
  if (hours == null) return { background: '#b9c3d4', color: '#1d1612' };
  if (hours >= 6) return { background: '#4ea878', color: '#fff' };
  if (hours >= 3) return { background: '#e3a21a', color: '#1d1612' };
  return { background: '#c2352b', color: '#fff' };
}

function paintFor(item: PlanItem, colorBy: ColorBy): Paint {
  if (item.kind === 'absence') return STATUS_PAINT.absence;
  if (colorBy === 'client') return clientPaint(item.clientId);
  if (colorBy === 'mode') return MODE_PAINT[item.mode ?? 'remote'];
  if (colorBy === 'overlap') return overlapPaint(item.overlapHours);
  return STATUS_PAINT[item.status];
}

function legendFor(colorBy: ColorBy): { label: string; paint: Paint }[] {
  if (colorBy === 'status') return (Object.keys(STATUS_PAINT) as PlanItem['status'][]).map((s) => ({ label: STATUS_LABEL[s], paint: STATUS_PAINT[s] }));
  if (colorBy === 'mode') return Object.entries(MODE_PAINT).map(([label, paint]) => ({ label, paint }));
  if (colorBy === 'overlap') {
    return [
      { label: '6 h or more shared with the client', paint: overlapPaint(6) },
      { label: '3 to 6 h', paint: overlapPaint(3) },
      { label: 'under 3 h', paint: overlapPaint(0) },
      { label: 'on-site', paint: overlapPaint(null) },
    ];
  }
  return [];
}

/** One-line description of a bar, for the tooltip. */
function describe(item: PlanItem): string {
  if (item.kind === 'absence') return `${item.label}: ${item.start} to ${item.end}`;
  const parts = [item.label, `${item.start} to ${item.end}`];
  if (item.allocationPct) parts.push(`${item.allocationPct}%`);
  if (item.mode) parts.push(item.mode);
  if (item.clientCity) parts.push(`client in ${item.clientCity} (${item.clientZone})`);
  if (item.overlapHours != null) parts.push(`${item.overlapHours} h/day shared with the client`);
  if (item.startsInDays !== undefined) parts.push(`starts in ${item.startsInDays} days`);
  if (item.endsInDays !== undefined) parts.push(`ends in ${item.endsInDays} days`);
  return parts.join(' · ');
}

/** Short badge shown on a bar that starts or ends soon. */
function badge(item: PlanItem): string {
  if (item.status === 'starting-soon' && item.startsInDays !== undefined) return `▶ ${item.startsInDays}d `;
  if (item.status === 'ending-soon' && item.endsInDays !== undefined) return `■ ${item.endsInDays}d `;
  return '';
}

/** The client a person is mainly with: the running mission, else the next one, else the last one. */
function mainClient(row: PlanRow, today: string): string {
  const missions = row.items.filter((i) => i.kind === 'mission' && i.clientName);
  const running = missions.filter((i) => i.start <= today && i.end >= today).sort((a, b) => (b.allocationPct ?? 0) - (a.allocationPct ?? 0))[0];
  const next = missions.filter((i) => i.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
  const last = [...missions].sort((a, b) => b.end.localeCompare(a.end))[0];
  return (running ?? next ?? last)?.clientName ?? 'No mission';
}

const bookingsOf = (row: PlanRow): Booking[] =>
  row.items.map((i) => ({ start: i.start, end: i.end, allocationPct: i.allocationPct ?? 100, kind: i.kind }));

/** A row with what depends on the current skill and availability filters. */
interface Candidate {
  row: PlanRow;
  level: number | null;
  capacity: FreeCapacity | null;
  freeFrom: string;
}

interface Group { key: string; title: string; note?: string; order: number; rows: Candidate[] }

function groupRows(candidates: Candidate[], by: GroupBy, view: PlanningView): Group[] {
  if (by === 'none') return [{ key: 'all', title: `${candidates.length} people`, order: 0, rows: candidates }];
  const groups = new Map<string, Group>();
  for (const c of candidates) {
    const row = c.row;
    let key: string, title: string, note: string | undefined, order = 0;
    if (by === 'team') { key = title = row.fn; }
    else if (by === 'seniority') { key = title = row.seniority; order = SENIORITIES.indexOf(row.seniority); }
    else if (by === 'client') { key = title = mainClient(row, view.today); order = key === 'No mission' ? 1 : 0; }
    else {
      key = row.locationId;
      title = `${row.locationName} · ${row.zone}`;
      const zone = view.zones.find((z) => z.locationId === row.locationId);
      const reference = view.zones.find((z) => z.fromReference === 0);
      if (zone && zone.fromReference !== 0) note = `${zone.fromReference > 0 ? '+' : ''}${zone.fromReference} h vs ${reference?.name ?? 'your location'}`;
      order = row.zoneOffset;
    }
    const group = groups.get(key) ?? { key, title, note, order, rows: [] };
    group.rows.push(c);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
}

/** Month cells of the header, with their first day (as a day index from the range start) and length. */
function monthCells(rangeStart: string, rangeEnd: string): { label: string; from: number; days: number }[] {
  const cells: { label: string; from: number; days: number }[] = [];
  const startNumber = toDayNumber(rangeStart);
  const endNumber = toDayNumber(rangeEnd);
  let n = startNumber;
  while (n <= endNumber) {
    const date = new Date(fromDayNumber(n) + 'T00:00:00Z');
    const next = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / 86_400_000;
    const last = Math.min(next, endNumber + 1);
    cells.push({ label: date.toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }), from: n - startNumber, days: last - n });
    n = last;
  }
  return cells;
}

const shortDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** A start or an end of a mission, for the agenda. */
interface AgendaEvent { date: string; kind: 'start' | 'end'; row: PlanRow; item: PlanItem; next?: string }

export function PlanningTimeline({ data, initial }: { data: PlanningData; initial: PlanningInitial }) {
  const view = useMemo(() => expandPlanning(data), [data]);
  const [query, setQuery] = useState(initial.q ?? '');
  const [clientId, setClientId] = useState(view.clients.some((c) => c.id === initial.client) ? (initial.client as string) : '');
  const [fn, setFn] = useState(view.functions.includes(initial.fn ?? '') ? (initial.fn as string) : '');
  const [skillId, setSkillId] = useState(view.skills.some((s) => s.id === initial.skill) ? (initial.skill as string) : '');
  const [minLevel, setMinLevel] = useState(Math.min(5, Math.max(1, Number(initial.level) || 3)));
  const [focus, setFocus] = useState<Focus>(pick(initial.focus, FOCUSES, 'all'));
  const [groupBy, setGroupBy] = useState<GroupBy>(pick(initial.group, GROUPS, 'team'));
  const [colorBy, setColorBy] = useState<ColorBy>(pick(initial.color, COLORS, 'status'));
  const [availFrom, setAvailFrom] = useState(ISO.test(initial.from ?? '') ? (initial.from as string) : '');
  const [availTo, setAvailTo] = useState(ISO.test(initial.to ?? '') ? (initial.to as string) : '');
  const [minFree, setMinFree] = useState([25, 50, 75, 100].includes(Number(initial.free)) ? Number(initial.free) : 50);
  const [mode, setMode] = useState<Mode>(pick<Mode>(initial.mode, ['timeline', 'agenda'], 'timeline'));
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [ppd, setPpd] = useState(5);
  const scroller = useRef<HTMLDivElement>(null);
  const previousPpd = useRef(5);

  const totalDays = toDayNumber(view.rangeEnd) - toDayNumber(view.rangeStart) + 1;
  const todayIndex = toDayNumber(view.today) - toDayNumber(view.rangeStart);
  const dayIndex = (date: string) => toDayNumber(date) - toDayNumber(view.rangeStart);
  const availPeriod = useMemo(() => (availFrom && availTo && availFrom <= availTo ? { start: availFrom, end: availTo } : null), [availFrom, availTo]);
  const hasFilters = Boolean(query || clientId || fn || skillId || availPeriod || focus !== 'all');

  // Keep the same day at the left edge when the zoom changes.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && previousPpd.current !== ppd) {
      el.scrollLeft = (el.scrollLeft / previousPpd.current) * ppd;
      previousPpd.current = ppd;
    }
  }, [ppd]);

  /** Zoom so that about three months fill the visible width. */
  const fit = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const nameWidth = window.innerWidth < PHONE_WIDTH ? 120 : 220;
    const next = Math.max(MIN_PPD, Math.min(MAX_PPD, (el.clientWidth - nameWidth) / 90));
    previousPpd.current = next;
    setPpd(next);
    requestAnimationFrame(() => { if (scroller.current) scroller.current.scrollLeft = (todayIndex - LEAD_DAYS) * next; });
  }, [todayIndex]);

  // On opening: phones start with the agenda and collapsed filters; the timeline starts slightly before today
  // (or at the availability period when one is asked for).
  useEffect(() => {
    const phone = window.innerWidth < PHONE_WIDTH;
    if (phone && !initial.mode) setMode('agenda');
    if (phone && !hasFilters) setFiltersOpen(false);
    if (!phone && scroller.current) {
      const startDay = availPeriod ? dayIndex(availPeriod.start) - LEAD_DAYS : todayIndex - LEAD_DAYS;
      scroller.current.scrollLeft = Math.max(0, startDay) * previousPpd.current;
    }
    // Only on the first display.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When the timeline appears on a phone, fit about three months to the screen.
  useEffect(() => {
    if (mode === 'timeline' && window.innerWidth < PHONE_WIDTH) fit();
  }, [mode, fit]);

  // Ctrl / Cmd + wheel zooms the timeline.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setPpd((p) => Math.max(MIN_PPD, Math.min(MAX_PPD, p * (e.deltaY < 0 ? 1.15 : 1 / 1.15))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [mode]);

  // Keep the page address in step with the filters (without adding history entries), so a view can be shared.
  useEffect(() => {
    const url = new URL(window.location.href);
    const set = (key: string, value: string | undefined) => (value ? url.searchParams.set(key, value) : url.searchParams.delete(key));
    set('q', query.trim() || undefined);
    set('client', clientId || undefined);
    set('fn', fn || undefined);
    set('skill', skillId || undefined);
    set('level', skillId ? String(minLevel) : undefined);
    set('focus', focus === 'all' ? undefined : focus);
    set('group', groupBy === 'team' ? undefined : groupBy);
    set('color', colorBy === 'status' ? undefined : colorBy);
    set('from', availPeriod?.start);
    set('to', availPeriod?.end);
    set('free', availPeriod ? String(minFree) : undefined);
    set('mode', mode === 'timeline' ? undefined : mode);
    window.history.replaceState(null, '', url);
  }, [query, clientId, fn, skillId, minLevel, focus, groupBy, colorBy, availPeriod, minFree, mode]);

  /** People that pass every filter, with the numbers that depend on the skill and availability asked for. */
  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: Candidate[] = [];
    for (const row of view.rows) {
      if (q && !row.name.toLowerCase().includes(q)) continue;
      if (fn && row.fn !== fn) continue;
      if (clientId && !row.items.some((i) => i.clientId === clientId)) continue;
      if (focus === 'starting' && !row.items.some((i) => i.status === 'starting-soon')) continue;
      if (focus === 'ending' && !row.items.some((i) => i.status === 'ending-soon')) continue;
      if (focus === 'soon' && !row.items.some((i) => i.status === 'starting-soon' || i.status === 'ending-soon')) continue;
      if (focus === 'free' && row.allocationToday !== 0) continue;
      const level = skillId ? (row.skills[skillId] ?? 0) : null;
      if (level !== null && level < minLevel) continue;
      const bookings = bookingsOf(row);
      const capacity = availPeriod ? freeCapacity(bookings, availPeriod) : null;
      if (capacity && !isAvailable(capacity, minFree)) continue;
      list.push({ row, level, capacity, freeFrom: freeFrom(bookings, view.today) });
    }
    // With a skill or a period asked for, the best fit comes first: most free time, then highest level.
    if (skillId || availPeriod) {
      list.sort((a, b) => (b.capacity?.freePct ?? 0) - (a.capacity?.freePct ?? 0) || (b.level ?? 0) - (a.level ?? 0) || a.freeFrom.localeCompare(b.freeFrom));
    }
    return list;
  }, [view, query, fn, clientId, focus, skillId, minLevel, availPeriod, minFree]);

  const groups = useMemo(() => groupRows(candidates, groupBy, view), [candidates, groupBy, view]);
  const months = useMemo(() => monthCells(view.rangeStart, view.rangeEnd), [view.rangeStart, view.rangeEnd]);

  /** Starts and ends in the coming weeks, with what the person does next after an end. */
  const agenda = useMemo(() => {
    const limit = addDays(view.today, AGENDA_DAYS);
    const events: AgendaEvent[] = [];
    for (const { row } of candidates) {
      const missions = row.items.filter((i) => i.kind === 'mission');
      for (const item of missions) {
        if (item.start > view.today && item.start <= limit) events.push({ date: item.start, kind: 'start', row, item });
        if (item.end >= view.today && item.end <= limit) {
          const next = missions.filter((m) => m.start > item.end).map((m) => m.start).sort()[0];
          events.push({ date: item.end, kind: 'end', row, item, next });
        }
      }
    }
    events.sort((a, b) => a.date.localeCompare(b.date) || a.row.name.localeCompare(b.row.name));
    const weeks = new Map<string, AgendaEvent[]>();
    for (const e of events) weeks.set(weekStart(e.date), [...(weeks.get(weekStart(e.date)) ?? []), e]);
    return { weeks: [...weeks], total: events.length };
  }, [candidates, view.today]);

  const trackWidth = totalDays * ppd;

  // Only the rows near the visible area are drawn, so 400 people stay light.
  const [window_, setWindow] = useState({ top: 0, height: 800 });
  const layout = useMemo(() => {
    type Entry = { top: number; height: number } & ({ kind: 'group'; group: Group } | { kind: 'row'; candidate: Candidate });
    const entries: Entry[] = [];
    let top = 0;
    for (const group of groups) {
      if (groupBy !== 'none') {
        entries.push({ kind: 'group', group, top, height: GROUP_HEIGHT });
        top += GROUP_HEIGHT;
      }
      for (const candidate of group.rows) {
        const height = Math.max(MIN_ROW_HEIGHT, candidate.row.laneCount * LANE_HEIGHT + 6);
        entries.push({ kind: 'row', candidate, top, height });
        top += height;
      }
    }
    return { entries, total: top };
  }, [groups, groupBy]);
  let first = layout.entries.findIndex((e) => e.top + e.height >= window_.top - OVERSCAN);
  if (first < 0) first = 0;
  let last = first;
  while (last + 1 < layout.entries.length && layout.entries[last + 1].top <= window_.top + window_.height + OVERSCAN) last++;

  const updateWindow = useCallback(() => {
    const el = scroller.current;
    if (el) setWindow({ top: Math.max(0, el.scrollTop - HEAD_HEIGHT), height: el.clientHeight });
  }, []);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(updateWindow); };
    updateWindow();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { el.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(frame); };
  }, [mode, updateWindow]);
  const legend = legendFor(colorBy);
  const skillName = view.skills.find((s) => s.id === skillId)?.name;

  // Vertical week lines, starting on the first Monday of the range.
  const firstMonday = (8 - new Date(view.rangeStart + 'T00:00:00Z').getUTCDay()) % 7;
  const gridStyle = ppd >= 4
    ? { backgroundImage: 'linear-gradient(to right, #ece5dc 1px, transparent 1px)', backgroundSize: `${7 * ppd}px 100%`, backgroundPosition: `${firstMonday * ppd}px 0` }
    : undefined;

  function zoomBy(factor: number) {
    setPpd((p) => Math.max(MIN_PPD, Math.min(MAX_PPD, p * factor)));
  }

  /** Sets the availability period to a number of days from today. */
  function availNext(days: number) {
    setAvailFrom(view.today);
    setAvailTo(addDays(view.today, days));
  }

  function clearFilters() {
    setQuery(''); setClientId(''); setFn(''); setSkillId(''); setFocus('all'); setAvailFrom(''); setAvailTo('');
  }

  function renderBar(item: PlanItem, topOffset: number) {
    const from = Math.max(0, dayIndex(item.start));
    const to = Math.min(totalDays, dayIndex(item.end) + 1);
    const width = Math.max(2, (to - from) * ppd - 2);
    const paint = paintFor(item, colorBy);
    const style = { left: from * ppd, width, top: topOffset + item.lane * LANE_HEIGHT + 3, height: LANE_HEIGHT - 6, background: paint.background, color: paint.color };
    const text = width > 60 ? `${badge(item)}${item.label}${item.allocationPct && item.allocationPct < 100 ? ` · ${item.allocationPct}%` : ''}` : '';
    // The text sticks to the left edge of the visible area, so a bar that started long ago stays readable.
    const label = <span className="plan-bar-text">{text}</span>;
    if (item.dealId) return <Link key={item.id} href={`/deals/${item.dealId}`} className="plan-bar" style={style} title={describe(item)}>{label}</Link>;
    return <div key={item.id} className="plan-bar plan-absence" style={style} title={describe(item)}>{label}</div>;
  }

  /** Second line under a name: function, level of the skill asked for, time zone, and availability when asked for. */
  function subLine(c: Candidate) {
    return (
      <div className="small muted plan-sub">
        {c.level !== null && <b className="plan-level">{skillName?.split(' ')[0]} L{c.level} · </b>}
        {c.capacity && <span className={`plan-free ${c.capacity.freePct < 100 ? 'part' : ''}`}>{c.capacity.freePct}% free · </span>}
        {!c.capacity && c.row.allocationToday === 0 && <span className="plan-free">Free · </span>}
        {c.row.fn.replace('FDE - ', '')} · {c.row.seniority} · {c.row.zone}
      </div>
    );
  }

  return (
    <div className="plan">
      <div className="plan-stats">
        <button type="button" className={`plan-stat ${focus === 'all' ? 'on' : ''}`} onClick={() => setFocus('all')}><b>{view.counts.people}</b> people</button>
        <button type="button" className={`plan-stat ${focus === 'starting' ? 'on' : ''}`} onClick={() => setFocus('starting')}><b>{view.counts.startingSoon}</b> starting soon</button>
        <button type="button" className={`plan-stat ${focus === 'ending' ? 'on' : ''}`} onClick={() => setFocus('ending')}><b>{view.counts.endingSoon}</b> ending soon</button>
        <button type="button" className={`plan-stat ${focus === 'free' ? 'on' : ''}`} onClick={() => setFocus('free')}><b>{view.counts.freeNow}</b> free today</button>
      </div>
      <div className="chips plan-viewbar">
        <button type="button" className={`chip ${mode === 'timeline' ? 'on' : ''}`} onClick={() => setMode('timeline')}>Timeline</button>
        <button type="button" className={`chip ${mode === 'agenda' ? 'on' : ''}`} onClick={() => setMode('agenda')}>Agenda: starts and ends</button>
        <button type="button" className="btn small plan-filters-toggle" onClick={() => setFiltersOpen(!filtersOpen)} aria-expanded={filtersOpen}>
          {filtersOpen ? 'Hide filters' : `Filters${hasFilters ? ' (on)' : ''}`}
        </button>
        {hasFilters && <button type="button" className="btn small" onClick={clearFilters}>Clear filters</button>}
      </div>

      <div className={`plan-filters ${filtersOpen ? 'open' : ''}`}>
        <div className="plan-toolbar">
          <input type="search" placeholder="Find a person" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find a person" />
          <select value={clientId} onChange={(e) => setClientId(e.target.value)} aria-label="Client">
            <option value="">All clients</option>
            {view.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={fn} onChange={(e) => setFn(e.target.value)} aria-label="Team">
            <option value="">All teams</option>
            {view.functions.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <select value={skillId} onChange={(e) => setSkillId(e.target.value)} aria-label="Skill">
            <option value="">Any skill</option>
            {[...new Set(view.skills.map((s) => s.domain))].map((domain) => (
              <optgroup key={domain} label={domain}>
                {view.skills.filter((s) => s.domain === domain).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
            ))}
          </select>
          {skillId && (
            <select value={minLevel} onChange={(e) => setMinLevel(Number(e.target.value))} aria-label="Minimum level">
              {[1, 2, 3, 4, 5].map((l) => <option key={l} value={l}>Level {l}+</option>)}
            </select>
          )}
        </div>

        <div className="plan-avail">
          <b className="small">Who is available?</b>
          <label className="plan-field">From <input type="date" value={availFrom} onChange={(e) => setAvailFrom(e.target.value)} /></label>
          <label className="plan-field">to <input type="date" value={availTo} onChange={(e) => setAvailTo(e.target.value)} /></label>
          <label className="plan-field">at least
            <select value={minFree} onChange={(e) => setMinFree(Number(e.target.value))} aria-label="Minimum free time">
              {[25, 50, 75, 100].map((p) => <option key={p} value={p}>{p}% free</option>)}
            </select>
          </label>
          <span className="plan-quick">
            <button type="button" className="chip" onClick={() => availNext(14)}>2 weeks</button>
            <button type="button" className="chip" onClick={() => availNext(30)}>1 month</button>
            <button type="button" className="chip" onClick={() => availNext(90)}>1 quarter</button>
          </span>
        </div>

        <div className="chips">
          <span className="small muted">Show</span>
          {([['all', 'Everyone'], ['soon', 'Start or end soon'], ['starting', 'Starting soon'], ['ending', 'Ending soon'], ['free', 'Free today']] as const).map(([key, label]) => (
            <button key={key} type="button" className={`chip ${focus === key ? 'on' : ''}`} onClick={() => setFocus(key)}>{label}</button>
          ))}
          {mode === 'timeline' && (
            <>
            <label className="plan-field">Group by
              <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)}>
                <option value="team">Team</option>
                <option value="client">Client</option>
                <option value="seniority">Seniority</option>
                <option value="zone">Time zone</option>
                <option value="none">Nothing</option>
              </select>
            </label>
            <label className="plan-field">Colours
              <select value={colorBy} onChange={(e) => setColorBy(e.target.value as ColorBy)}>
                <option value="status">Starting / ending</option>
                <option value="client">Client</option>
                <option value="overlap">Time-zone overlap</option>
                <option value="mode">Remote / on-site</option>
              </select>
            </label>
            </>
          )}
        </div>

      </div>

      {mode === 'timeline' && (
        <>
          <div className="chips plan-zoom">
            <span className="small muted">Zoom</span>
            {ZOOMS.map((z) => <button key={z.label} type="button" className={`chip ${Math.abs(ppd - z.ppd) < 0.5 ? 'on' : ''}`} onClick={() => setPpd(z.ppd)}>{z.label}</button>)}
            <button type="button" className="btn small" onClick={() => zoomBy(1 / 1.4)} aria-label="Zoom out">−</button>
            <button type="button" className="btn small" onClick={() => zoomBy(1.4)} aria-label="Zoom in">+</button>
            <button type="button" className="btn small" onClick={fit}>Fit 3 months</button>
            <button type="button" className="btn small" onClick={() => { if (scroller.current) scroller.current.scrollLeft = (todayIndex - LEAD_DAYS) * ppd; }}>Today</button>
          </div>
          <div className="plan-legend small">
            {legend.map((l) => <span key={l.label} className="plan-key"><i style={{ background: l.paint.background }} />{l.label}</span>)}
            {colorBy === 'client' && <span className="muted">One colour per client; the client name is on the bar.</span>}
            {availPeriod && <span className="plan-key"><i className="plan-key-avail" />Period asked for</span>}
            <span className="muted">{candidates.length} of {view.rows.length} people · Ctrl or Cmd + scroll to zoom</span>
          </div>

          <div className="plan-scroll" ref={scroller}>
            <div className="plan-grid" style={{ width: `calc(var(--plan-namew) + ${trackWidth}px)` }}>
              {availPeriod && (
                <div className="plan-band" style={{ left: `calc(var(--plan-namew) + ${dayIndex(availPeriod.start) * ppd}px)`, width: (dayIndex(availPeriod.end) - dayIndex(availPeriod.start) + 1) * ppd }} />
              )}
              <div className="plan-head">
                <div className="plan-name plan-corner">Person</div>
                <div className="plan-track plan-headtrack" style={{ width: trackWidth }}>
                  <div className="plan-months">
                    {months.map((m) => <div key={m.from} className="plan-month" style={{ left: m.from * ppd, width: m.days * ppd }}>{m.days * ppd > 34 ? m.label : ''}</div>)}
                  </div>
                  <div className="plan-days">
                    {ppd >= 20 && Array.from({ length: totalDays }, (_, i) => {
                      const d = new Date(fromDayNumber(toDayNumber(view.rangeStart) + i) + 'T00:00:00Z');
                      const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
                      return <span key={i} className={weekend ? 'weekend' : ''} style={{ left: i * ppd, width: ppd }}>{d.getUTCDate()}</span>;
                    })}
                    {ppd >= 4 && ppd < 20 && Array.from({ length: Math.ceil((totalDays - firstMonday) / 7) }, (_, w) => {
                      const i = firstMonday + w * 7;
                      const d = new Date(fromDayNumber(toDayNumber(view.rangeStart) + i) + 'T00:00:00Z');
                      return <span key={w} style={{ left: i * ppd, width: 7 * ppd }}>{d.getUTCDate()}</span>;
                    })}
                  </div>
                  <div className="plan-today" style={{ left: todayIndex * ppd }} />
                </div>
              </div>

              <div className="plan-body" style={{ height: layout.total }}>
                {layout.entries.slice(first, last + 1).map((entry) => {
                  if (entry.kind === 'group') {
                    return (
                      <div key={`g-${entry.group.key}`} className="plan-group" style={{ top: entry.top, height: entry.height }}>
                        <div className="plan-group-label"><b>{entry.group.title}</b> <span className="muted">· {entry.group.rows.length}{entry.group.note ? ` · ${entry.group.note}` : ''}</span></div>
                      </div>
                    );
                  }
                  const c = entry.candidate;
                  const row = c.row;
                  const topOffset = (entry.height - (row.laneCount * LANE_HEIGHT + 6)) / 2;
                  return (
                    <div key={row.personId} className="plan-row" style={{ top: entry.top, height: entry.height }}>
                      <div className="plan-name" title={`${row.name}: free from ${c.freeFrom}`}>
                        <Link href={`/people/${row.personId}`}><b>{row.name}</b></Link>
                        {subLine(c)}
                      </div>
                      <div className="plan-track" style={{ width: trackWidth, ...gridStyle }}>
                        <div className="plan-today" style={{ left: todayIndex * ppd }} />
                        {row.items.map((item) => renderBar(item, topOffset))}
                      </div>
                    </div>
                  );
                })}
              </div>
              {candidates.length === 0 && <p className="muted" style={{ padding: 16 }}>Nobody matches these filters.</p>}
            </div>
          </div>
        </>
      )}

      {mode === 'agenda' && (
        <div className="plan-agenda">
          <p className="small muted">{agenda.total} starts and ends in the next {AGENDA_DAYS} days · {candidates.length} of {view.rows.length} people</p>
          {agenda.weeks.length === 0 && <p className="muted">Nothing starts or ends for these filters.</p>}
          {agenda.weeks.map(([week, events]) => (
            <section key={week} className="card plan-week">
              <h3>Week of {shortDate(week)}</h3>
              <div className="list">
                {events.map((e) => (
                  <div key={`${e.item.id}-${e.kind}`} className={`plan-event ${e.kind}`}>
                    <span className="plan-event-date">{shortDate(e.date)}</span>
                    <span className="plan-event-kind">{e.kind === 'start' ? '▶ starts' : '■ ends'}</span>
                    <span className="plan-event-body">
                      <Link href={`/people/${e.row.personId}`}><b>{e.row.name}</b></Link>
                      <span className="muted"> · {e.row.fn.replace('FDE - ', '')} · {e.row.zone}</span><br />
                      {e.item.dealId ? <Link href={`/deals/${e.item.dealId}`} style={{ textDecoration: 'underline' }}>{e.item.label}</Link> : e.item.label}
                      {e.item.allocationPct && e.item.allocationPct < 100 ? ` · ${e.item.allocationPct}%` : ''}
                      {e.kind === 'end' && <span className="muted"> · {e.next ? `next mission starts ${shortDate(e.next)}` : 'nothing planned after'}</span>}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
