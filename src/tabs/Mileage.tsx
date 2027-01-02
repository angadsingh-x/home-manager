import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { useAddRow, useDeleteRow, useRows, useUpdateRow } from '@/api/hooks';
import { ApiError } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/PageHeader';
import { cn } from '@/lib/utils';
import {
  DEFAULT_VEHICLE,
  dayOf,
  fillsFor,
  highestReserve,
  summarise,
  toNum,
  vehicleMethods,
  vehicleOf,
  type Fill,
  type Method,
} from '@/lib/mileage';
import type { MileageRow } from '@/types';

const NEW_VEHICLE = '__new__';
const EXPECTED_HEADERS =
  'reserve_odo, litres, fill_odo, comment, filled_on, vehicle, id, created_by, created_at';

/** Setup states the tab can explain instead of showing an empty log. */
function setupState(e: unknown): 'backend' | 'sheet' | null {
  if (e instanceof ApiError) {
    if (e.code === 'bad_tab') return 'backend';
    if (e.code === 'tab_missing' || /tab_missing/.test(e.message)) return 'sheet';
  }
  return null;
}

export function MileageTab() {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const { data, isLoading, error, refetch } = useRows('mileage');
  const vehiclesQ = useRows('vehicles');
  const add = useAddRow('mileage');
  const del = useDeleteRow('mileage');
  const addVehicle = useAddRow('vehicles');
  const updateVehicle = useUpdateRow('vehicles');

  const setup = setupState(error);

  const vehicles = useMemo(() => {
    const seen = new Set<string>();
    for (const r of data ?? []) seen.add(vehicleOf(r));
    if (seen.size === 0) seen.add(DEFAULT_VEHICLE);
    return [...seen].sort((a, b) => a.localeCompare(b));
  }, [data]);

  const vehicle = picked && vehicles.includes(picked) ? picked : vehicles[0];

  // The method is stored per vehicle in the vehicles sheet. If that sheet isn't
  // readable yet (not created, or the script not redeployed) everything stays on
  // reserve, which is what every row did before this setting existed.
  const methods = useMemo(() => vehicleMethods(vehiclesQ.data ?? []), [vehiclesQ.data]);
  const method: Method = methods.get(vehicle) ?? 'reserve';
  const canSetMethod = !vehiclesQ.error;

  // One setter for both places that change it: the control on the list and the
  // one in the add form. Both write the vehicle's row in the vehicles sheet, so
  // there is a single source of truth.
  const setMethod = (forVehicle: string, m: Method) => {
    const existing = (vehiclesQ.data ?? []).find((r) => String(r.vehicle ?? '').trim() === forVehicle);
    if (existing && existing.id) updateVehicle.mutate({ id: existing.id, data: { method: m } });
    else addVehicle.mutate({ vehicle: forVehicle, method: m });
  };

  const fills = useMemo(() => fillsFor(data ?? [], vehicle, method), [data, vehicle, method]);
  const stats = useMemo(() => summarise(fills), [fills]);
  const maxReserve = useMemo(() => highestReserve(fills), [fills]);
  const lastFill = fills.find((f) => f.kmpl !== null) ?? null;
  // Rows that came back but none of which carry an odometer means the header row
  // doesn't match what the tab reads. Say so rather than showing a list of blanks.
  const headersWrong = fills.length > 0 && fills.every((f) => f.reserve === null);

  return (
    <div>
      <PageHeader
        title="Mileage"
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" disabled={!!setup || headersWrong}>
                <Plus className="size-4" /> Add
              </Button>
            </DialogTrigger>
            <DialogContent title="Log a fill">
              <FillForm
                vehicles={vehicles}
                defaultVehicle={vehicle}
                maxReserve={maxReserve}
                methods={methods}
                canSetMethod={canSetMethod}
                onSetMethod={setMethod}
                onSubmit={async (v) => {
                  await add.mutateAsync(v);
                  if (typeof v.vehicle === 'string') setPicked(v.vehicle);
                  setOpen(false);
                }}
              />
            </DialogContent>
          </Dialog>
        }
      />

      <div className="space-y-3 p-4">
        {setup && <SetupCard kind={setup} onRetry={() => refetch()} />}

        {headersWrong && (
          <Card>
            <CardContent className="space-y-2 pt-4 text-sm">
              <p className="font-medium">The mileage sheet's header row doesn't match.</p>
              <p className="text-muted-foreground">
                Expected, in this order: <span className="break-all font-mono text-xs">{EXPECTED_HEADERS}</span>
              </p>
              <p className="text-muted-foreground">
                Fix row 1 of the sheet, then reload. Nothing has been written to it.
              </p>
            </CardContent>
          </Card>
        )}

        {!setup && (
          <>
            <div className="flex flex-wrap gap-2 px-1">
              {vehicles.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setPicked(v)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-sm transition-colors',
                    vehicle === v
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-muted-foreground hover:bg-accent',
                  )}
                >
                  {v}
                </button>
              ))}
            </div>

            {canSetMethod && (
              <div className="flex items-center justify-between gap-2 px-1">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Method</p>
                <div className="flex overflow-hidden rounded-full border border-border text-xs">
                  {(['reserve', 'tankful'] as Method[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(vehicle, m)}
                      className={cn(
                        'px-3 py-1 capitalize transition-colors',
                        method === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent',
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isLoading ? (
              <>
                <Card>
                  <CardContent className="space-y-2 pt-4">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-7 w-28" />
                    <Skeleton className="h-3 w-40" />
                  </CardContent>
                </Card>
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3">
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-20" />
                      <Skeleton className="h-3 w-32" />
                    </div>
                    <Skeleton className="h-6 w-14" />
                  </div>
                ))}
              </>
            ) : (
              <>
                <SummaryCard stats={stats} lastKmpl={lastFill?.kmpl ?? null} method={method} />

                {fills.length === 0 && !error && (
                  <p className="text-sm text-muted-foreground">
                    No fills yet. Add one next time you fill up — kmpl works itself out from the fill after it.
                  </p>
                )}

                <div className="space-y-2">
                  {fills.map((f) => (
                    <div
                      key={f.row.id || `${f.row.reserve_odo}-${f.row.litres}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3"
                    >
                      <div className="min-w-0 flex-1 text-sm">
                        <div className="font-medium tabular-nums">
                          {f.reserve === null ? (
                            <span className="text-muted-foreground">No odometer</span>
                          ) : (
                            <>{fmtOdo(f.reserve)} km</>
                          )}
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            {f.litres === null ? 'litres missing' : `${f.litres.toFixed(2)} L`}
                            {f.distance !== null ? ` · ${fmtOdo(f.distance)} km` : ''}
                          </span>
                        </div>
                        {subLine(f) && <div className="text-xs text-muted-foreground">{subLine(f)}</div>}
                      </div>
                      <div className="shrink-0 text-right">
                        {f.kmpl === null ? (
                          <span className="text-xs text-muted-foreground">{method === 'tankful' ? 'Start' : 'Running'}</span>
                        ) : (
                          <>
                            <span className="text-base font-semibold tabular-nums">{f.kmpl.toFixed(2)}</span>
                            <span className="text-xs text-muted-foreground"> kmpl</span>
                          </>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Delete"
                        disabled={!f.row.id}
                        onClick={() => del.mutate(f.row.id)}
                      >
                        <Trash2 className="size-4 text-muted-foreground" />
                      </Button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function SetupCard({ kind, onRetry }: { kind: 'backend' | 'sheet'; onRetry: () => void }) {
  return (
    <Card className="border-destructive/40">
      <CardContent className="space-y-2 pt-4 text-sm">
        <p className="font-medium">
          {kind === 'backend' ? 'The dashboard needs its backend updated first.' : 'The spreadsheet has no mileage sheet yet.'}
        </p>
        <p className="text-muted-foreground">
          {kind === 'backend' ? (
            <>
              Open script.google.com, open your home-manager project, replace all of the code with the updated version
              from this repo, then publish it again: Deploy, Manage deployments, new version. The steps are written out
              in apps-script/README.md. Until then this tab can't read or write the sheet, so nothing is lost.
            </>
          ) : (
            <>
              Add a sheet to your dashboard spreadsheet, name it mileage, and put the header row from
              apps-script/README.md in row 1. Paste your fills under it, then reload. Nothing has been written yet.
            </>
          )}
        </p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </CardContent>
    </Card>
  );
}

function SummaryCard({
  stats,
  lastKmpl,
  method,
}: {
  stats: ReturnType<typeof summarise>;
  lastKmpl: number | null;
  method: Method;
}) {
  return (
    <Card>
      <CardContent className="pt-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Average</p>
            <p className="text-2xl font-semibold tabular-nums">
              {stats.avg === null ? '—' : stats.avg.toFixed(2)}
              <span className="ml-1 text-sm font-normal text-muted-foreground">kmpl</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {stats.completed} of {stats.fills} fills measured · {fmtOdo(stats.distance)} km ·{' '}
              {stats.litres.toFixed(2)} L
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Last fill</p>
            <p className="text-lg font-semibold tabular-nums">
              {lastKmpl === null ? '—' : lastKmpl.toFixed(2)}
              <span className="ml-1 text-xs font-normal text-muted-foreground">kmpl</span>
            </p>
          </div>
        </div>
        <p className="mt-3 border-t border-border pt-2 text-xs text-muted-foreground">
          {method === 'tankful'
            ? 'kmpl = distance since your last fill ÷ litres filled at this fill.'
            : 'kmpl = distance to your next reserve ÷ litres filled at this fill.'}
        </p>
      </CardContent>
    </Card>
  );
}

interface FormValues {
  vehicle: string;
  newVehicle: string;
  reserve_odo: string;
  litres: string;
  fill_odo: string;
  filled_on: string;
  comment: string;
}

function FillForm({
  vehicles,
  defaultVehicle,
  maxReserve,
  methods,
  canSetMethod,
  onSetMethod,
  onSubmit,
}: {
  vehicles: string[];
  defaultVehicle: string;
  maxReserve: number | null;
  methods: Map<string, Method>;
  canSetMethod: boolean;
  onSetMethod: (vehicle: string, m: Method) => void;
  onSubmit: (v: Partial<MileageRow>) => Promise<void>;
}) {
  const { register, handleSubmit, watch, formState } = useForm<FormValues>({
    defaultValues: {
      vehicle: defaultVehicle,
      newVehicle: '',
      reserve_odo: '',
      litres: '',
      fill_odo: '',
      filled_on: format(new Date(), 'yyyy-MM-dd'),
      comment: '',
    },
  });
  const choice = watch('vehicle');
  const typedReserve = toNum(watch('reserve_odo'));
  const looksLow = typedReserve !== null && maxReserve !== null && typedReserve <= maxReserve;

  return (
    <form
      className="space-y-3"
      onSubmit={handleSubmit(async (v) => {
        const name = v.vehicle === NEW_VEHICLE ? v.newVehicle.trim() : v.vehicle;
        const reserve = toNum(v.reserve_odo);
        const litres = toNum(v.litres);
        if (!name || reserve === null || litres === null) return;
        await onSubmit({
          vehicle: name,
          reserve_odo: reserve,
          litres,
          fill_odo: toNum(v.fill_odo) ?? '',
          filled_on: v.filled_on,
          comment: v.comment.trim(),
        });
      })}
    >
      <div>
        <Label>Vehicle</Label>
        <NativeSelect {...register('vehicle')}>
          {vehicles.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
          <option value={NEW_VEHICLE}>+ New vehicle</option>
        </NativeSelect>
      </div>

      {choice === NEW_VEHICLE && (
        <div>
          <Label>New vehicle name</Label>
          <Input placeholder="e.g. Car" {...register('newVehicle', { required: true })} autoFocus />
        </div>
      )}

      {canSetMethod && choice !== NEW_VEHICLE && (
        <div className="flex items-center justify-between gap-2">
          <Label>How kmpl is measured</Label>
          <div className="flex overflow-hidden rounded-full border border-border text-xs">
            {(['reserve', 'tankful'] as Method[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSetMethod(choice, m)}
                className={cn(
                  'px-3 py-1 capitalize transition-colors',
                  (methods.get(choice) ?? 'reserve') === m
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent',
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <Label>Odometer when you hit reserve</Label>
        <Input
          inputMode="numeric"
          placeholder="19067"
          {...register('reserve_odo', { required: true, validate: (v) => (toNum(v) ?? 0) > 0 })}
        />
        {formState.errors.reserve_odo && (
          <p className="mt-1 text-xs text-destructive">Enter the odometer reading as a number.</p>
        )}
        {looksLow && !formState.errors.reserve_odo && (
          <p className="mt-1 text-xs text-destructive">
            Lower than your latest fill ({fmtOdo(maxReserve!)} km). Check the reading.
          </p>
        )}
      </div>

      <div>
        <Label>Litres filled</Label>
        <Input
          inputMode="decimal"
          placeholder="4.60"
          {...register('litres', { required: true, validate: (v) => (toNum(v) ?? 0) > 0 })}
        />
        {formState.errors.litres && (
          <p className="mt-1 text-xs text-destructive">Enter the litres as a number.</p>
        )}
      </div>

      <div>
        <Label>Odometer at the pump (optional)</Label>
        <Input inputMode="numeric" placeholder="Optional" {...register('fill_odo')} />
      </div>

      <div>
        <Label>Date</Label>
        <Input type="date" {...register('filled_on')} />
      </div>

      <div>
        <Label>Comment (optional)</Label>
        <Input placeholder="HP POWER 95" {...register('comment')} />
      </div>

      <Button type="submit" className="w-full" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? 'Saving…' : 'Save'}
      </Button>
    </form>
  );
}

function subLine(f: Fill): string {
  return [fmtDay(f.row.filled_on), f.fillOdo !== null ? `Filled at ${fmtOdo(f.fillOdo)} km` : '', f.row.comment ?? '']
    .filter((p) => p !== '')
    .join(' · ');
}

function fmtDay(v: unknown): string {
  const s = dayOf(v);
  if (!s) return '';
  try {
    const d = parseISO(s);
    return isNaN(d.getTime()) ? '' : format(d, 'd MMM yyyy');
  } catch {
    return '';
  }
}

function fmtOdo(n: number | null): string {
  if (n === null) return '—';
  return n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}
