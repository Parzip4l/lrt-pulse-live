import { AlertCircle, Thermometer, Droplets, Wifi } from 'lucide-react';
import { cn } from '@/lib/utils';
import { fmtPercent } from '@/lib/format';
import type { DataStatus } from '@/lib/dataStatus';
import type { PerformancePoint } from '@/hooks/useSupabaseData';
import { TRAIN_LABELS, type TrainSensorSummary } from '@/hooks/useTrainSensors';
import { Card, StatusTag } from './primitives';

const UPCOMING = ['Perjalanan selesai', 'Sentimen media sosial', 'Pertumbuhan media sosial', 'Berita terkini', 'Isu terakhir'];

function SpmBlock({ data, status, lastUpdated }: { data: PerformancePoint[]; status: DataStatus; lastUpdated: number | null }) {
    const latest = data[data.length - 1];
    if (!latest) {
        const message = status === 'loading' ? 'Memuat data SPM…' : status === 'offline' ? 'Data SPM gagal dimuat.' : 'Belum ada data untuk periode ini.';
        return (
            <div className="rounded-xl bg-d-amber-soft px-3 py-2.5 flex gap-2.5">
                <AlertCircle className="h-4 w-4 text-d-amber shrink-0 mt-0.5" />
                <div>
                    <div className="text-sm font-bold text-d-text">Capaian SPM</div>
                    <div className="text-xs text-d-muted">{message}</div>
                </div>
            </div>
        );
    }
    const met = latest.value >= latest.target;
    return (
        <div className="rounded-xl bg-d-track px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-d-text">Capaian SPM · {latest.month} {latest.year}</span>
                <StatusTag status={status} lastUpdated={lastUpdated} />
            </div>
            <div className="flex items-baseline gap-2 mt-1">
                <span className={cn('text-2xl font-extrabold tabular-nums', met ? 'text-d-green' : 'text-d-amber')}>{fmtPercent(latest.value, 2)}</span>
                <span className="text-[11px] text-d-muted">target {fmtPercent(latest.target, 2)}</span>
            </div>
            {/* Tren bulanan tahun berjalan */}
            <div className="flex items-end gap-1 h-8 mt-1.5" role="img" aria-label="Capaian SPM per bulan">
                {data.map(d => (
                    <div key={`${d.year}-${d.monthIndex}`} className="flex-1 rounded-sm bg-d-gold" title={`${d.month}: ${fmtPercent(d.value, 2)}`}
                        style={{ height: `${Math.max(8, ((d.value - 80) / 20) * 100)}%`, opacity: d === latest ? 1 : 0.45 }} />
                ))}
            </div>
        </div>
    );
}

function SensorBlock({ sensors, status, lastUpdated }: { sensors: TrainSensorSummary[]; status: DataStatus; lastUpdated: number | null }) {
    return (
        <div>
            <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-d-text">Sensor kereta</span>
                <StatusTag status={status} lastUpdated={lastUpdated} />
            </div>
            {sensors.length === 0 ? (
                <p className="text-[11px] text-d-muted">{status === 'loading' ? 'Memuat…' : 'Data sensor tidak tersedia.'}</p>
            ) : (
                <div className="space-y-1">
                    {sensors.map(({ train_id, summary }) => (
                        <div key={train_id} className="flex items-center gap-3 text-[11px] text-d-muted">
                            <span className="font-bold text-d-text w-12">{TRAIN_LABELS[train_id] ?? `TS-${train_id}`}</span>
                            <span className="flex items-center gap-1"><Thermometer size={12} />{summary.temperature}°C</span>
                            <span className="flex items-center gap-1"><Droplets size={12} />{summary.humidity}%</span>
                            <span className={cn('flex items-center gap-1', summary.connectivity < 50 ? 'text-d-red' : summary.connectivity < 80 ? 'text-d-amber' : '')}><Wifi size={12} />{summary.connectivity}%</span>
                            {summary.alerts > 0 && <span className="ml-auto font-semibold text-d-red">{summary.alerts} alert</span>}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export function SpmAndUpcoming(props: {
    spm: { data: PerformancePoint[]; status: DataStatus; lastUpdated: number | null };
    sensors: { sensors: TrainSensorSummary[]; status: DataStatus; lastUpdated: number | null };
}) {
    return (
        <Card className="gap-2.5 flex-1">
            <SpmBlock {...props.spm} />
            <div>
                <div className="text-[11px] text-d-faint mb-1.5">Segera hadir</div>
                <div className="flex flex-wrap gap-1.5">
                    {UPCOMING.map(item => (
                        <span key={item} className="text-[11px] text-d-muted bg-d-track rounded-md px-2 py-1">{item}</span>
                    ))}
                </div>
            </div>
            <div className="mt-auto pt-2 border-t border-d-line">
                <SensorBlock {...props.sensors} />
            </div>
        </Card>
    );
}
