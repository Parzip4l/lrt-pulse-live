import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { STATIONS_ORDER_DOWN, getTrainProgress } from '@/lib/trainTrack';
import { fmtNumber } from '@/lib/format';
import type { ActiveTrain, ConnectionStatus } from '@/hooks/useTrainPositions';
import { Card, CardHeader, Pill } from './primitives';

// Posisi horizontal (%) di area track; sisakan tepi agar label & callout tidak terpotong.
const EDGE = 4;
const toX = (progress: number) => EDGE + (progress / 100) * (100 - EDGE * 2);
const STATION_X = STATIONS_ORDER_DOWN.map((_, i) => toX((i / (STATIONS_ORDER_DOWN.length - 1)) * 100));

const nearestStation = (lat: number) =>
    STATIONS_ORDER_DOWN.reduce((best, s) => (Math.abs(s.lat - lat) < Math.abs(best.lat - lat) ? s : best));

// Lebar callout ≈ 15% area track; callout yang berdekatan digeser agar tidak bertumpuk.
const CALLOUT_W = 15;
const layoutCallouts = (xs: number[]): number[] => {
    const order = xs.map((x, i) => ({ x, i })).sort((a, b) => a.x - b.x);
    const placed = order.map(o => Math.min(Math.max(o.x, CALLOUT_W / 2), 100 - CALLOUT_W / 2));
    for (let k = 1; k < placed.length; k++) placed[k] = Math.max(placed[k], placed[k - 1] + CALLOUT_W + 0.5);
    const overflow = placed.length ? placed[placed.length - 1] - (100 - CALLOUT_W / 2) : 0;
    if (overflow > 0) {
        placed[placed.length - 1] -= overflow;
        for (let k = placed.length - 2; k >= 0; k--) placed[k] = Math.min(placed[k], placed[k + 1] - CALLOUT_W - 0.5);
    }
    const result: number[] = [];
    order.forEach((o, k) => { result[o.i] = placed[k]; });
    return result;
};

function CalloutRow({ trains, placement }: { trains: ActiveTrain[]; placement: 'above' | 'below' }) {
    const xs = trains.map(t => toX(getTrainProgress(t.lat, STATIONS_ORDER_DOWN)));
    const boxes = layoutCallouts(xs);
    return (
        <div className="relative h-[72px]">
            {trains.map((train, i) => {
                const moving = train.speed > 0;
                return (
                    <div key={train.id}>
                        {/* Garis penghubung tetap di posisi kereta sebenarnya */}
                        <div className={cn('absolute h-3 border-l border-dashed border-d-faint', placement === 'above' ? 'bottom-0' : 'top-0')} style={{ left: `${xs[i]}%` }} />
                        <div
                            className={cn('absolute -translate-x-1/2 rounded-lg px-3 py-1.5 animate-fade-in', placement === 'above' ? 'bottom-3' : 'top-3', moving ? 'bg-d-green-soft' : 'bg-d-track')}
                            style={{ left: `${boxes[i]}%`, width: `${CALLOUT_W}%`, minWidth: 140 }}
                        >
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-sm font-bold text-d-text truncate">KA {train.noKa || '—'}</span>
                                <span className={cn('text-[11px] font-semibold whitespace-nowrap', moving ? 'text-d-green' : 'text-d-muted')}>
                                    {moving ? `${fmtNumber(train.speed)} km/j` : 'Berhenti'}
                                </span>
                            </div>
                            <div className="text-[11px] text-d-muted truncate">dekat {nearestStation(train.lat).name}</div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

function Track({ trains, tone, direction }: { trains: ActiveTrain[]; tone: 'red' | 'gold'; direction: 'right' | 'left' }) {
    const line = tone === 'red' ? 'bg-d-red' : 'bg-d-gold';
    const soft = tone === 'red' ? 'bg-d-red-soft' : 'bg-d-gold-soft';
    const Arrow = direction === 'right' ? ChevronRight : ChevronLeft;
    return (
        <div className="relative h-7">
            <div className={cn('absolute inset-x-0 top-1/2 -translate-y-1/2 h-2.5 rounded-full', soft)} />
            <div className={cn('absolute top-1/2 -translate-y-1/2 h-[3px] rounded-full', line)} style={{ left: `${EDGE / 2}%`, right: `${EDGE / 2}%` }} />
            {/* Ujung panah arah perjalanan */}
            <Arrow
                className={cn('absolute top-1/2 -translate-y-1/2', tone === 'red' ? 'text-d-red' : 'text-d-gold')}
                style={direction === 'right' ? { right: 0 } : { left: 0 }}
                size={20}
                strokeWidth={2.5}
            />
            {STATION_X.map((x, i) => (
                <div key={STATIONS_ORDER_DOWN[i].code} className={cn('absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-d-card border-2', tone === 'red' ? 'border-d-red' : 'border-d-gold')} style={{ left: `${x}%` }} />
            ))}
            {trains.map(train => {
                const x = toX(getTrainProgress(train.lat, STATIONS_ORDER_DOWN));
                const moving = train.speed > 0;
                return (
                    <div key={train.id} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 transition-[left] duration-1000 ease-linear" style={{ left: `${x}%` }}>
                        {moving && <span className="absolute inset-0 -m-2 rounded-full bg-d-green-soft" />}
                        <span className={cn('relative flex items-center justify-center w-7 h-[18px] rounded-full text-white shadow-sm', moving ? 'bg-d-green' : line)}>
                            <Arrow size={14} strokeWidth={3} />
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

function LineLabel({ title, subtitle, tone }: { title: string; subtitle: string; tone: 'red' | 'gold' }) {
    return (
        <div className={cn('rounded-lg px-3 py-1.5', tone === 'red' ? 'bg-d-red-soft' : 'bg-d-gold-soft')}>
            <div className={cn('text-[15px] font-bold leading-tight', tone === 'red' ? 'text-d-red' : 'text-d-gold')}>{title}</div>
            <div className="text-[11px] text-d-muted whitespace-nowrap">{subtitle}</div>
        </div>
    );
}

export function TrainPositions({ trains, status }: { trains: ActiveTrain[]; status: ConnectionStatus }) {
    const line1 = trains.filter(t => t.direction === 'down');
    const line2 = trains.filter(t => t.direction === 'up');
    const moving = trains.filter(t => t.speed > 0).length;

    return (
        <Card className="min-h-[360px] flex-1">
            <CardHeader
                title="Posisi kereta"
                right={
                    <>
                        {status === 'DISCONNECTED' && <Pill tone="red">Offline · menyambung ulang</Pill>}
                        {status === 'CONNECTING' && <Pill>Menghubungkan…</Pill>}
                        <Pill>{trains.length} kereta di lintasan</Pill>
                        <Pill tone="green">{moving} bergerak</Pill>
                        <Pill>{trains.length - moving} berhenti</Pill>
                    </>
                }
            />
            <div className="flex-1 flex flex-col justify-center overflow-x-auto">
                <div className="grid grid-cols-[150px_minmax(560px,1fr)] gap-x-3 items-center">
                    {/* Callout Jalur 1 */}
                    <div />
                    <CalloutRow trains={line1} placement="above" />

                    <LineLabel title="Jalur 1" subtitle="ke Velodrome" tone="red" />
                    <Track trains={line1} tone="red" direction="right" />

                    {/* Label stasiun bersama untuk kedua jalur */}
                    <div />
                    <div className="relative h-[64px]">
                        {STATION_X.map((x, i) => {
                            const s = STATIONS_ORDER_DOWN[i];
                            return (
                                <div key={s.code} className="absolute inset-y-0 -translate-x-1/2 flex flex-col items-center" style={{ left: `${x}%` }}>
                                    <div className="flex-1 border-l border-dashed border-d-line" />
                                    <div className="rounded-lg bg-d-track px-3 py-1 text-center">
                                        <div className="text-sm font-bold text-d-text leading-tight">{s.code}</div>
                                        <div className="text-[10px] text-d-muted whitespace-nowrap">{s.name}</div>
                                    </div>
                                    <div className="flex-1 border-l border-dashed border-d-line" />
                                </div>
                            );
                        })}
                    </div>

                    <LineLabel title="Jalur 2" subtitle="ke Pegangsaan Dua" tone="gold" />
                    <Track trains={line2} tone="gold" direction="left" />

                    {/* Callout Jalur 2 */}
                    <div />
                    <CalloutRow trains={line2} placement="below" />
                </div>
                {trains.length === 0 && (
                    <p className="text-center text-xs text-d-muted mt-1">
                        {status === 'CONNECTED' ? 'Belum ada posisi kereta yang diterima.' : 'Menunggu koneksi ke server posisi kereta…'}
                    </p>
                )}
            </div>
        </Card>
    );
}
