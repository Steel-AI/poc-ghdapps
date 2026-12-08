import { useEffect, useState } from 'react';
import { getPhoto, peekPhoto } from './photos';

export const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join('');

export function usePhoto(entraId?: string) {
  const [url, setUrl] = useState<{ id?: string; v: string | null | undefined }>(() => ({ id: entraId, v: peekPhoto(entraId) }));
  const current = url.id === entraId ? url.v : peekPhoto(entraId);
  useEffect(() => {
    if (!entraId || current !== undefined) return;
    let live = true;
    getPhoto(entraId).then((v) => { if (live) setUrl({ id: entraId, v }); });
    return () => { live = false; };
  }, [entraId, current]);
  return current ?? null;
}


