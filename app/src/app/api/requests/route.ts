/** Creates a staffing request: "I need somebody from your location", optionally a named person, or a replacement for someone on the deal. */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getIndex } from '@/db/repository';
import { createRequest } from '@/db/store';
import { getViewer } from '@/lib/session';
import { canSeePerson, visibleDeals } from '@/services/rights';

const Input = z.object({
  dealId: z.string().optional(),
  locationId: z.string().optional(),
  description: z.string().optional(),
  skillId: z.string().optional(),
  seniority: z.string().optional(),
  personId: z.string().optional(),
  replacesPersonId: z.string().optional(),
  allocationPct: z.number().min(5).max(100),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/**
 * Any signed-in user. Body: `{ dealId?, locationId?, description?, skillId?, seniority?, personId?, replacesPersonId?, allocationPct (5-100), start, end }`
 * with dates as YYYY-MM-DD. With `personId` the location asked is that person's own location; with `replacesPersonId` (somebody assigned to the deal)
 * the description is filled in when empty. Returns the created request (status "open"); 400 for invalid input, an end before the start, or an unknown deal, person or location.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  const parsed = Input.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Please fill in the dates and the allocation.' }, { status: 400 });
  const input = parsed.data;
  const ix = getIndex();
  if (input.end < input.start) return NextResponse.json({ error: 'The end date is before the start date.' }, { status: 400 });
  if (input.dealId && !visibleDeals(ix, viewer).some((d) => d.id === input.dealId)) return NextResponse.json({ error: 'Unknown deal' }, { status: 400 });

  const asked = input.personId ? ix.person.get(input.personId) : undefined;
  if (input.personId && (!asked || !canSeePerson(ix, viewer, input.personId))) return NextResponse.json({ error: 'Unknown person' }, { status: 400 });

  const replaced = input.replacesPersonId ? ix.person.get(input.replacesPersonId) : undefined;
  if (input.replacesPersonId) {
    const onDeal = input.dealId && (ix.rolesByDeal.get(input.dealId) ?? []).some((r) => (ix.assignmentsByRole.get(r.id) ?? []).some((a) => a.personId === input.replacesPersonId));
    if (!replaced || !onDeal) return NextResponse.json({ error: 'The person to replace is not on this deal.' }, { status: 400 });
  }

  const locationId = asked?.locationId ?? input.locationId;
  if (!locationId || !ix.location.has(locationId)) return NextResponse.json({ error: 'Choose a location.' }, { status: 400 });

  const description = input.description?.trim()
    || [asked && `Ask for ${asked.name}`, replaced && `Replace ${replaced.name}`].filter(Boolean).join(', ');
  if (description.length < 3) return NextResponse.json({ error: 'Say what you need.' }, { status: 400 });

  return NextResponse.json(createRequest(viewer.userId, { ...input, locationId, description }));
}
