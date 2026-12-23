/**
 * View model of the planning page: one row per person with the missions and absences on a timeline,
 * so a staffing manager sees who starts and who finishes. Contains no cost and no deal value.
 */
import { allocationOnDay } from '@/domain/capacity';
import { addDays, toDayNumber } from '@/domain/dates';
import type { Index } from '@/domain/index';
import { assignLanes, classifyMission, SOON_DAYS, type PlanStatus } from '@/domain/planning';
import { overlapHours, utcOffsetHours } from '@/domain/timezone';
import type { AbsenceType, DeliveryMode, Seniority } from '@/domain/types';

/** How far the timeline reaches before and after today. */
const DAYS_BEFORE = 60;
const DAYS_AFTER = 365;

export interface PlanItem {
  id: string;
  kind: 'mission' | 'absence';
  start: string;
  end: string;
  lane: number;
  /** The deal name (it already starts with the client name) for a mission, the absence type for an absence. */
  label: string;
  status: PlanStatus | 'absence';
  /** Missions only. */
  dealId?: string;
  clientId?: string;
  clientName?: string;
  clientCity?: string;
  clientZone?: string;
  mode?: DeliveryMode;
  allocationPct?: number;
  /** Hours per day both zones are inside 09:00-18:00; null for on-site missions. */
  overlapHours?: number | null;
  /** Days from today until the mission starts (when it starts later), or ends (when it is running). */
  startsInDays?: number;
  endsInDays?: number;
  absenceType?: AbsenceType;
}

export interface PlanRow {
  personId: string;
  name: string;
  fn: string;
  seniority: Seniority;
  locationId: string;
  locationName: string;
  zone: string;
  zoneOffset: number;
  laneCount: number;
  allocationToday: number;
  /** skillId -> level 1..5. */
  skills: Record<string, number>;
  /** The next start or end of a mission, used to sort the rows. */
  nextEvent: { kind: 'start' | 'end'; date: string; inDays: number } | null;
  items: PlanItem[];
}

export interface PlanZone {
  locationId: string;
  name: string;
  zone: string;
  offset: number;
  /** Hours ahead of (+) or behind (-) the reference location. */
  fromReference: number;
}

/** What is sent to the browser: deals and clients are listed once and referred to by id, to keep the page light. */
export interface PlanningData extends Omit<PlanningView, 'rows'> {
  rows: (Omit<PlanRow, 'items'> & { items: SlimItem[] })[];
  deals: Record<string, { name: string; mode: DeliveryMode }>;
  clientInfo: Record<string, { name: string; city: string; zone: string }>;
}

/** A mission or absence without the texts that can be looked up from the deal or the client. */
export type SlimItem = Omit<PlanItem, 'clientName' | 'clientCity' | 'clientZone' | 'mode' | 'label'> & { label?: string };

export interface PlanningView {
  today: string;
  rangeStart: string;
  rangeEnd: string;
  soonDays: number;
  locationId: string | 'all';
  rows: PlanRow[];
  zones: PlanZone[];
  clients: { id: string; name: string }[];
  skills: { id: string; name: string; domain: string }[];
  functions: string[];
  counts: { startingSoon: number; endingSoon: number; freeNow: number; people: number };
}

/** "UTC+1", "UTC-5", "UTC+5:30". */
function zoneLabel(offset: number): string {
  const sign = offset < 0 ? '-' : '+';
  const abs = Math.abs(offset);
  const hours = Math.floor(abs);
  const minutes = Math.round((abs - hours) * 60);
  return `UTC${sign}${hours}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

/**
 * Builds the planning for one location, or for all locations (`locationId = 'all'`).
 * `referenceLocationId` is the location the time-zone differences are measured from.
 */
export function buildPlanning(ix: Index, locationId: string | 'all', referenceLocationId: string): PlanningView {
  const today = ix.snapshot.today;
  const rangeStart = addDays(today, -DAYS_BEFORE);
  const rangeEnd = addDays(today, DAYS_AFTER);
  const inRange = (start: string, end: string) => end >= rangeStart && start <= rangeEnd;
  const daysFromToday = (date: string) => toDayNumber(date) - toDayNumber(today);

  const referenceOffset = utcOffsetHours(ix.location.get(referenceLocationId)?.tz ?? 'UTC', today);
  const zones: PlanZone[] = ix.snapshot.locations
    .map((l) => {
      const offset = utcOffsetHours(l.tz, today);
      return { locationId: l.id, name: l.name, zone: zoneLabel(offset), offset, fromReference: offset - referenceOffset };
    })
    .sort((a, b) => a.offset - b.offset);

  const people = ix.snapshot.people.filter((p) => locationId === 'all' || p.locationId === locationId);
  const clientsSeen = new Map<string, string>();
  const counts = { startingSoon: 0, endingSoon: 0, freeNow: 0, people: people.length };

  const rows: PlanRow[] = people.map((person) => {
    const location = ix.location.get(person.locationId);
    const personTz = location?.tz ?? 'UTC';
    const offset = utcOffsetHours(personTz, today);

    const missions = (ix.assignmentsByPerson.get(person.id) ?? []).filter((a) => inRange(a.start, a.end));
    const absences = (ix.absencesByPerson.get(person.id) ?? []).filter((a) => inRange(a.start, a.end));
    const periods = [...missions, ...absences];
    const { lanes, laneCount } = assignLanes(periods);

    const items: PlanItem[] = [];
    missions.forEach((a, i) => {
      const role = ix.role.get(a.dealRoleId);
      const deal = role ? ix.deal.get(role.dealId) : undefined;
      const client = deal ? ix.client.get(deal.clientId) : undefined;
      if (client) clientsSeen.set(client.id, client.name);
      const status = classifyMission(today, a.start, a.end);
      items.push({
        id: a.id,
        kind: 'mission',
        start: a.start,
        end: a.end,
        lane: lanes[i],
        label: deal?.name ?? 'Mission',
        status,
        dealId: deal?.id,
        clientId: client?.id,
        clientName: client?.name,
        clientCity: client?.siteCity,
        clientZone: client ? zoneLabel(utcOffsetHours(client.siteTz, today)) : undefined,
        mode: deal?.mode,
        allocationPct: a.allocationPct,
        overlapHours: client && deal?.mode !== 'on-site' ? overlapHours(personTz, client.siteTz, today) : null,
        startsInDays: a.start > today ? daysFromToday(a.start) : undefined,
        endsInDays: a.start <= today && a.end >= today ? daysFromToday(a.end) : undefined,
      });
    });
    absences.forEach((a, i) => {
      items.push({ id: a.id, kind: 'absence', start: a.start, end: a.end, lane: lanes[missions.length + i], label: a.type, status: 'absence', absenceType: a.type });
    });

    // The next start or end decides the order of the rows: the soonest event comes first.
    let nextEvent: PlanRow['nextEvent'] = null;
    for (const item of items) {
      if (item.kind !== 'mission') continue;
      const candidates = [
        item.start > today ? { kind: 'start' as const, date: item.start } : null,
        item.end >= today ? { kind: 'end' as const, date: item.end } : null,
      ];
      for (const c of candidates) {
        if (c && (!nextEvent || c.date < nextEvent.date)) nextEvent = { ...c, inDays: daysFromToday(c.date) };
      }
    }

    const allocationToday = allocationOnDay(ix, person.id, today);
    if (allocationToday === 0) counts.freeNow++;
    if (items.some((i) => i.status === 'starting-soon')) counts.startingSoon++;
    if (items.some((i) => i.status === 'ending-soon')) counts.endingSoon++;

    return {
      personId: person.id,
      name: person.name,
      fn: person.fn,
      seniority: person.seniority,
      locationId: person.locationId,
      locationName: location?.name ?? '',
      zone: zoneLabel(offset),
      zoneOffset: offset,
      laneCount,
      allocationToday,
      skills: person.skills,
      nextEvent,
      items,
    };
  });

  rows.sort((a, b) => {
    const da = a.nextEvent?.inDays ?? Infinity;
    const db = b.nextEvent?.inDays ?? Infinity;
    return da - db || a.name.localeCompare(b.name);
  });

  return {
    today,
    rangeStart,
    rangeEnd,
    soonDays: SOON_DAYS,
    locationId,
    rows,
    zones,
    skills: ix.snapshot.skills.map((s) => ({ id: s.id, name: s.name, domain: s.domain })).sort((a, b) => a.domain.localeCompare(b.domain) || a.name.localeCompare(b.name)),
    clients: [...clientsSeen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
    functions: [...new Set(people.map((p) => p.fn))].sort(),
    counts,
  };
}

/** Turns the light data sent to the browser back into full rows (labels, client names, modes filled in). */
export function expandPlanning(data: PlanningData): PlanningView {
  return {
    ...data,
    rows: data.rows.map((row) => ({
      ...row,
      items: row.items.map((item): PlanItem => {
        const deal = item.dealId ? data.deals[item.dealId] : undefined;
        const client = item.clientId ? data.clientInfo[item.clientId] : undefined;
        return {
          ...item,
          label: item.label ?? deal?.name ?? 'Mission',
          mode: deal?.mode,
          clientName: client?.name,
          clientCity: client?.city,
          clientZone: client?.zone,
        };
      }),
    })),
  };
}

/** Light version of a planning for the browser: see `PlanningData`. */
export function slimPlanning(view: PlanningView): PlanningData {
  const deals: PlanningData['deals'] = {};
  const clientInfo: PlanningData['clientInfo'] = {};
  const rows = view.rows.map((row) => ({
    ...row,
    items: row.items.map((item): SlimItem => {
      if (item.dealId && item.mode) deals[item.dealId] = { name: item.label, mode: item.mode };
      if (item.clientId && item.clientName) clientInfo[item.clientId] = { name: item.clientName, city: item.clientCity ?? '', zone: item.clientZone ?? '' };
      const { clientName, clientCity, clientZone, mode, label, ...rest } = item;
      void clientName; void clientCity; void clientZone; void mode;
      return item.kind === 'absence' ? { ...rest, label } : rest;
    }),
  }));
  return { ...view, rows, deals, clientInfo };
}
