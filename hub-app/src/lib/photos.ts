import { Office365UsersService } from '../generated/services/Office365UsersService';
import type { DirectoryUser } from './hub';

// Photos are cached for the browser session: in memory for this page, and in sessionStorage across reloads.
const mem = new Map<string, Promise<string | null>>();
const KEY = 'hub-photo:';

function toDataUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  if (raw.startsWith('data:')) return raw;
  return `data:image/jpeg;base64,${raw}`;
}

export function getPhoto(entraId: string): Promise<string | null> {
  const hit = mem.get(entraId);
  if (hit) return hit;
  let stored: string | null | undefined;
  try { stored = sessionStorage.getItem(KEY + entraId) as string | null; } catch { stored = undefined; }
  const p = stored !== null && stored !== undefined
    ? Promise.resolve(stored === 'none' ? null : stored)
    : Office365UsersService.UserPhoto_V2(entraId)
      .then((r) => (r.success ? toDataUrl(r.data) : null))
      .catch(() => null)
      .then((url) => {
        try { sessionStorage.setItem(KEY + entraId, url ?? 'none'); } catch { /* storage full */ }
        return url;
      });
  mem.set(entraId, p);
  return p;
}

export function peekPhoto(entraId?: string): string | null | undefined {
  if (!entraId) return null;
  try {
    const s = sessionStorage.getItem(KEY + entraId);
    if (s !== null) return s === 'none' ? null : s;
  } catch { /* ignore */ }
  return undefined;
}

export async function searchDirectory(term: string): Promise<DirectoryUser[]> {
  const r = await Office365UsersService.SearchUserV2(term, 12, true);
  if (!r.success) throw r.error ?? new Error('Directory search failed');
  return (r.data?.value ?? []).filter((u) => u.AccountEnabled !== false).map((u) => ({
    id: u.Id, name: u.DisplayName ?? '', mail: u.Mail ?? '', upn: u.UserPrincipalName ?? '',
    title: u.JobTitle ?? '', department: u.Department ?? '', company: u.CompanyName ?? '',
  }));
}
