import { STATION_NAMES } from '@/lib/traffic';
import { fmtNumber, fmtPercent } from '@/lib/format';
import type { StationSummary } from '@/hooks/useTrafficData';
import type { DataStatus } from '@/lib/dataStatus';
import { Card, CardHeader, CenterMessage, StatusTag } from './primitives';

const STATION_FULL_NAMES: Record<string, string> = {
    PGD: 'Pegangsaan Dua', BU: 'Boulevard Utara', BS: 'Boulevard Selatan',
    PLA: 'Pulomas', EQS: 'Equestrian', VLD: 'Velodrome',
};

export function StationRanking({ summary, status, lastUpdated }: { summary: StationSummary; status: DataStatus; lastUpdated: number | null }) {
    // Gabungkan kode gate yang merujuk ke stasiun yang sama (mis. PEG & PGD).
    const merged: Record<string, number> = {};
    Object.entries(summary).forEach(([code, { total }]) => {
        const name = STATION_NAMES[code] ?? code;
        merged[name] = (merged[name] ?? 0) + total;
    });
    const stations = Object.entries(merged).map(([code, total]) => ({ code, total })).sort((a, b) => b.total - a.total);
    const total = stations.reduce((s, x) => s + x.total, 0);
    const top3Share = total > 0 ? (stations.slice(0, 3).reduce((s, x) => s + x.total, 0) / total) * 100 : 0;
    const max = stations[0]?.total ?? 0;

    return (
        <Card className="min-h-[360px]">
            <CardHeader title="Penumpang per stasiun" right={<><StatusTag status={status} lastUpdated={lastUpdated} /><span className="text-[11px] text-d-muted">hari ini</span></>} />
            {stations.length === 0 ? (
                <CenterMessage loading={status === 'loading'}>{status === 'offline' ? 'Data stasiun gagal dimuat.' : 'Belum ada transaksi hari ini.'}</CenterMessage>
            ) : (
                <>
                    <div className="flex items-baseline justify-between gap-2">
                        <span className="text-2xl xl:text-3xl font-extrabold text-d-text tabular-nums">{fmtNumber(total)}</span>
                        <span className="text-[11px] text-d-muted"><b className="text-d-red">{fmtPercent(top3Share, 0)}</b> di 3 stasiun teratas</span>
                    </div>
                    {/* Komposisi: tiap segmen = porsi stasiun, makin pudar makin kecil peringkatnya */}
                    <div className="flex h-2.5 rounded-full overflow-hidden gap-[2px] mt-2 mb-3" role="img" aria-label="Komposisi penumpang per stasiun">
                        {stations.map((s, i) => (
                            <div key={s.code} className="h-full bg-d-red" style={{ width: `${(s.total / total) * 100}%`, opacity: Math.max(0.25, 1 - i * 0.15) }} />
                        ))}
                    </div>
                    <ol className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                        {stations.map((s, i) => {
                            const share = (s.total / total) * 100;
                            return (
                                <li key={s.code} className="relative h-8 rounded-lg bg-d-track overflow-hidden" title={STATION_FULL_NAMES[s.code] ?? s.code}>
                                    <div
                                        className={i === 0 ? 'absolute inset-y-0 left-0 bg-d-red-tint' : 'absolute inset-y-0 left-0 bg-d-red-soft'}
                                        style={{ width: `${max > 0 ? (s.total / max) * 100 : 0}%` }}
                                    />
                                    <div className="relative h-full flex items-center gap-3 px-2.5 text-sm">
                                        <span className="w-3 text-[11px] text-d-faint tabular-nums">{i + 1}</span>
                                        <span className="font-bold text-d-text flex-1 truncate">{s.code}</span>
                                        <span className="font-bold text-d-text tabular-nums">{fmtNumber(s.total)}</span>
                                        <span className={`w-8 text-right text-[11px] tabular-nums ${i === 0 ? 'text-d-red font-semibold' : 'text-d-faint'}`}>{fmtPercent(share, 0)}</span>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                </>
            )}
        </Card>
    );
}
