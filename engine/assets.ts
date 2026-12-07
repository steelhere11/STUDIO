/**
 * Where the studio's own files are served from. The dev server serves the repo
 * at `/`; the hosted studio (a static build published as a claude.ai page) is
 * served from wherever its page lives, so every file is asked for relative to
 * the page (`./projects/...`). Node tools never call this.
 */
const base: string = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') || '/';

/** The URL of a repo file (`projects/...`, `out/...`) for this page. */
export function assetUrl(path: string): string {
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  const p = path.replace(/^\/+/, '');
  return base.endsWith('/') ? `${base}${p}` : `${base}/${p}`;
}

/** True in the hosted build (`vite build --mode hosted`): no dev server behind the page. */
export const HOSTED: boolean = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE === 'hosted';
