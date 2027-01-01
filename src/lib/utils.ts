import { clsx, type ClassValue } from 'clsx';
import { format } from 'date-fns';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Sheets hands back date cells as UTC ISO timestamps (2026-12-31T18:30:00.000Z
// for a 1 Jan leave entered in IST), so slicing the raw string puts the item on
// the previous day. Normalise to a local yyyy-MM-dd first; a plain yyyy-MM-dd
// passes through untouched.
export function localDay(v: unknown): string {
  const s = String(v ?? '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  return isNaN(d.getTime()) ? s.slice(0, 10) : format(d, 'yyyy-MM-dd');
}
