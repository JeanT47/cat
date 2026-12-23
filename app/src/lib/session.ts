/**
 * Demo sign-in: the current user is stored in a cookie and chosen with the persona switcher.
 * (In the real tool this is replaced by Clerk, as in em-AI; the rest of the code only uses `getViewer`.)
 */
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getIndex } from '@/db/repository';
import type { Viewer } from '@/domain/alerts/engine';
import type { AppUser, Role } from '@/domain/types';

/** Name of the cookie that holds the current user id. */
export const SESSION_COOKIE ='ce_user';
const DEFAULT_USER = 'lead1';

export interface CurrentUser extends Viewer {
  user: AppUser;
}

/** The signed-in user, read from the cookie; an unknown or missing user falls back to the default demo user. */
export async function getViewer(): Promise<CurrentUser> {
  const { users } = getIndex().snapshot;
  const id = (await cookies()).get(SESSION_COOKIE)?.value ?? DEFAULT_USER;
  const user = users.find((u) => u.id === id) ?? users.find((u) => u.id === DEFAULT_USER) ?? users[0];
  return { user, userId: user.id, role: user.role, locationId: user.locationId };
}

/** Landing page of every role: Cat's-Eye, the assistant. Dashboards are one click away in the menu. */
export const HOME: Record<Role, string> = {
  leadership: '/home',
  staffing_manager: '/home',
  account_lead: '/home',
};

/** Sends users who are not allowed on a page back to their own home. */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const viewer = await getViewer();
  if (!roles.includes(viewer.role)) redirect(HOME[viewer.role]);
  return viewer;
}

/** Display name of each role. */
export const ROLE_LABEL:Record<Role, string> = {
  leadership: 'Leadership',
  staffing_manager: 'Staffing manager',
  account_lead: 'Account lead',
};
