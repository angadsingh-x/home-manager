import { format } from 'date-fns';
import type { MileageRow } from '@/types';

/** Rows imported or added without a vehicle name belong to the bike. */
export const DEFAULT_VEHICLE = 'Bike';

/**
 * Sheets hands numbers back as numbers, but imported/pasted cells can arrive as
 * text ("18,052" or " 4.60 "). Parse both, and treat anything unparseable as
 * missing rather than letting NaN poison the kmpl maths.
 */
export function toNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).replace(/,/g, '').trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * Normalise a date cell to a local yyyy-mm-dd. Sheets hands date cells back as
 * UTC ISO timestamps, so slicing the raw string can land on the previous day; a
 * plain yyyy-mm-dd passes through untouched. Same rule as lib/utils.localDay,
 * kept here so the Mileage tab carries its own date handling.
 */
export function dayOf(v: unknown): string {
  const s = String(v ?? '');
  if (s === '') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  return isNaN(d.getTime()) ? s.slice(0, 10) : format(d, 'yyyy-MM-dd');
}

export function vehicleOf(r: MileageRow): string {
  const v = String(r.vehicle ?? '').trim();
  return v === '' ? DEFAULT_VEHICLE : v;
}

export interface Fill {
  row: MileageRow;
  /** Odometer when reserve was hit. */
  reserve: number | null;
  litres: number | null;
  /** Odometer at the pump, when he logged it. */
  fillOdo: number | null;
  /** Distance covered by this fill's litres: the gap to the next reserve. */
  distance: number | null;
  /** null while this is the newest fill — it has no next reserve yet. */
  kmpl: number | null;
}

/**
 * kmpl for a fill = (next reserve odometer − this reserve odometer) ÷ litres
 * filled at this fill. So the newest fill stays "running" until he next hits
 * reserve, and a fill's number only ever depends on its own litres and the
 * next reading. Nothing is stored, so imported rows compute exactly like new ones.
 */
export function fillsFor(rows: MileageRow[], vehicle: string): Fill[] {
  const parsed: Array<Omit<Fill, 'distance' | 'kmpl'>> = rows
    .filter((r) => vehicleOf(r) === vehicle)
    .map((r) => ({
      row: r,
      reserve: toNum(r.reserve_odo),
      litres: toNum(r.litres),
      fillOdo: toNum(r.fill_odo),
    }));

  // Order by odometer, not by when the row was added: that is what makes the
  // "next reserve" pairing right for pasted history. Rows with no usable
  // odometer sort to the end and can't take part in the maths.
  const sorted = [...parsed].sort((a, b) => {
    if (a.reserve === null && b.reserve === null) return 0;
    if (a.reserve === null) return 1;
    if (b.reserve === null) return -1;
    return a.reserve - b.reserve;
  });

  const out: Fill[] = sorted.map((f, i) => {
    const next = sorted[i + 1];
    const distance =
      f.reserve !== null && next && next.reserve !== null && next.reserve > f.reserve
        ? next.reserve - f.reserve
        : null;
    const kmpl = distance !== null && f.litres !== null && f.litres > 0 ? distance / f.litres : null;
    return { ...f, distance, kmpl };
  });

  return out.reverse(); // newest first for display
}

export interface MileageSummary {
  fills: number;
  /** Fills that have a next reserve, i.e. rows with a kmpl. */
  completed: number;
  distance: number;
  litres: number;
  /** Total distance ÷ total litres. Honest average; not the mean of per-fill kmpls. */
  avg: number | null;
  best: number | null;
}

export function summarise(fills: Fill[]): MileageSummary {
  let distance = 0;
  let litres = 0;
  let completed = 0;
  let best: number | null = null;
  for (const f of fills) {
    if (f.kmpl === null || f.distance === null || f.litres === null) continue;
    distance += f.distance;
    litres += f.litres;
    completed += 1;
    if (best === null || f.kmpl > best) best = f.kmpl;
  }
  return {
    fills: fills.length,
    completed,
    distance,
    litres,
    avg: litres > 0 ? distance / litres : null,
    best,
  };
}

/** Highest reserve odometer recorded for a vehicle, for the "lower than last" hint. */
export function highestReserve(fills: Fill[]): number | null {
  let max: number | null = null;
  for (const f of fills) {
    if (f.reserve === null) continue;
    if (max === null || f.reserve > max) max = f.reserve;
  }
  return max;
}
