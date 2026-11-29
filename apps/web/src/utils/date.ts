import { SHARED_CONTENT } from '@/constants/content';

const content = SHARED_CONTENT.date;

const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

const DAY_MS = 86_400_000;

/** "2026-10-09T19-13-34" (timestamp of an eval run, as in its folder name) → readable date. */
export function runDate(stamp: string): string {
  const iso = stamp.replace(/T(\d{2})-(\d{2})-(\d{2})$/, 'T$1:$2:$3');
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? stamp : dateFormat.format(date);
}

/** "Aujourd'hui", "Hier", otherwise the date. */
export function relativeDay(iso: string | undefined): string {
  if (!iso) return '';
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(new Date(iso))) / DAY_MS);
  if (diff === 0) return content.today;
  if (diff === 1) return content.yesterday;
  return dateFormat.format(new Date(iso));
}
