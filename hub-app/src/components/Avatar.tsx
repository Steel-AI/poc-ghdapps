import { initials, usePhoto } from '../lib/usePhoto';

export function Avatar({ name, entraId, size = 'md' }: { name: string; entraId?: string; size?: 'xs' | 'sm' | 'md' | 'lg' }) {
  const url = usePhoto(entraId);
  return (
    <span className={`avatar ${size}`} aria-hidden="true">
      {url ? <img src={url} alt="" /> : initials(name)}
    </span>
  );
}

