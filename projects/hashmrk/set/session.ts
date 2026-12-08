import type { Page } from 'playwright';

import { DEMO } from './fixtures.ts';

/**
 * The fake Supabase session the app boots with. supabase-js reads it from the
 * app's session store (web: localStorage, prefix `flagmanager-session:`) under
 * `sb-<project ref>-auth-token`; the export was built against
 * https://filmset.supabase.co, so the ref is `filmset`. The JWT is unsigned
 * (nothing verifies it: every Supabase request is answered by fixtures.ts) and
 * expires in 2033, so auth-js never tries to refresh it.
 *
 * Built lazily (functions, not constants): fixtures.ts answers /auth/v1/* with
 * these and this file reads the coach from fixtures.ts, so neither may read the
 * other while the modules load.
 */

export const SESSION_STORAGE_KEY = 'flagmanager-session:sb-filmset-auth-token';
/** The app's own day/night pin (lib/appearance.ts, `storage` prefix `flagmanager:`). */
export const APPEARANCE_STORAGE_KEY = 'flagmanager:app-appearance';

const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const EXP = 1_999_999_999;
const iat = () => Math.floor(Date.parse(DEMO.now) / 1000);

/**
 * Who the session signs in: the coach (the default: every coach film) or the family's parent (DEMO.parent, the
 * family films; family.ts answers her requests). `since`: the account's creation, `sessionId` the JWT's session.
 */
export type SetUser = { userId: string; email: string; name: string; since: string; sessionId: string };

export function coachUser(): SetUser {
  return { userId: DEMO.coach.userId, email: DEMO.coach.email, name: DEMO.coach.name, since: '2025-08-01T15:00:00Z', sessionId: '5e550000-0000-4000-8000-000000000001' };
}

export function parentUser(): SetUser {
  return { userId: DEMO.parent.userId, email: DEMO.parent.email, name: DEMO.parent.name, since: DEMO.parent.since, sessionId: '5e550000-0000-4000-8000-000000000002' };
}

export function accessToken(user: SetUser = coachUser()): string {
  return `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({
    sub: user.userId,
    role: 'authenticated',
    aud: 'authenticated',
    email: user.email,
    exp: EXP,
    iat: iat(),
    session_id: user.sessionId,
  })}.ZmlsbXNldA`;
}

export function authUser(user: SetUser = coachUser()) {
  return {
    id: user.userId,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: user.since,
    phone: '',
    confirmed_at: user.since,
    last_sign_in_at: '2026-10-14T23:00:00Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { full_name: user.name },
    identities: [],
    created_at: user.since,
    updated_at: '2026-10-14T23:00:00Z',
    is_anonymous: false,
  };
}

export function session(user: SetUser = coachUser()) {
  return {
    access_token: accessToken(user),
    token_type: 'bearer',
    expires_in: EXP - iat(),
    expires_at: EXP,
    refresh_token: 'filmset-refresh-token',
    user: authUser(user),
  };
}

/**
 * Seeds the session and the day/night pin before any app script runs, on
 * every document the page loads. `appearance`: 'night' (default) pins the
 * night look whatever the browser says; 'auto' leaves it to colorScheme.
 * `user`: who is signed in (default the coach; `parentUser()` for the family set).
 */
export async function installSession(page: Page, opts: { appearance?: 'night' | 'day' | 'auto'; user?: SetUser } = {}): Promise<void> {
  const appearance = opts.appearance ?? 'night';
  const user = opts.user ?? coachUser();
  await page.addInitScript(
    ([key, value, appKey, app]) => {
      localStorage.setItem(key, value);
      if (app === 'auto') localStorage.removeItem(appKey);
      else localStorage.setItem(appKey, app);
    },
    [SESSION_STORAGE_KEY, JSON.stringify(session(user)), APPEARANCE_STORAGE_KEY, appearance] as const,
  );
}
