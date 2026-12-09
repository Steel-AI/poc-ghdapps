import { OneDriveforBusinessService } from '../generated/services/OneDriveforBusinessService';
import { Office365UsersService } from '../generated/services/Office365UsersService';

export interface DriveFile { itemId: string; name: string; path: string; modified?: string; isFolder: boolean; size?: number; by?: string; webUrl: string }

// Noise that isn't a "document" in any useful sense.
const NOISE = /(^|\/)(\.git|node_modules|\.vscode|__pycache__|\.venv|dist|bin|obj)(\/|$)|\/\.[^/]+$/i;

let mySite: Promise<string> | null = null;
function site(): Promise<string> {
  // OneDrive's web root comes from the user's profile, so links open in OneDrive without creating share links.
  mySite ??= Office365UsersService.MyProfile_V2('mySite')
    .then((r) => (r.data as { mySite?: string } | undefined)?.mySite ?? '')
    .catch(() => '');
  return mySite;
}
export function webUrlFor(root: string, path: string, isFolder = false) {
  if (!root) return '';
  const enc = path.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  return `${root.replace(/\/?$/, '/')}Documents/${enc}${isFolder ? '' : '?web=1'}`;
}

async function find(query: string, max: number): Promise<DriveFile[]> {
  const [r, root] = await Promise.all([OneDriveforBusinessService.FindFilesByPath(query, '/', 'OneDriveSearch', max), site()]);
  if (!r.success) throw r.error ?? new Error('OneDrive search failed');
  return (r.data ?? [])
    .filter((b) => b.Id && b.Path && !NOISE.test(b.Path))
    .map((b) => ({
      itemId: b.Id!, name: b.DisplayName || b.Name || '', path: b.Path!, modified: b.LastModified, isFolder: !!b.IsFolder,
      size: b.Size, by: b.LastModifiedBy, webUrl: webUrlFor(root, b.Path!, !!b.IsFolder),
    }));
}

const cache = new Map<string, Promise<DriveFile[]>>();
export function searchDrive(query: string, max = 25): Promise<DriveFile[]> {
  const k = `${query.toLowerCase()}|${max}`;
  if (!cache.has(k)) cache.set(k, find(query, max).catch((e) => { cache.delete(k); throw e; }));
  return cache.get(k)!;
}

/** Recently changed files, from one search call (the connector has no "recent" operation). */
export async function recentFiles(n = 12): Promise<DriveFile[]> {
  const all = await searchDrive('*', 50);
  return all.filter((f) => !f.isFolder).sort((a, b) => (b.modified ?? '').localeCompare(a.modified ?? '')).slice(0, n);
}
