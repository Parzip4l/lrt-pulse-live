import { useMemo } from 'react';
import { Area, CartesianGrid, ComposedChart, LabelList, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cn } from '@/lib/utils';
import { fmtPercent } from '@/lib/format';
import type { DataStatus } from '@/lib/dataStatus';
import type { SurveyData } from '@/hooks/useSupabaseData';
import { Card, CardHeader, CenterMessage, LegendItem, StatusTag } from './primitives';
import { ChartTooltip } from './ChartTooltip';

interface Props { data: SurveyData[]; status: DataStatus; lastUpdated: number | null; }

const avg = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Indeks tahunan = rata-rata triwulan. Tahun dengan < 4 triwulan ditandai sementara (*). */
export function SatisfactionIndexChart({ data, status, lastUpdated }: Props) {
    const { points, partialLabel } = useMemo(() => {
        const byYear = new Map<number, SurveyData[]>();
        data.forEach(d => byYear.set(d.year, [...(byYear.get(d.year) ?? []), d]));
        const years = [...byYear.keys()].sort((a, b) => a - b);
        const latest = years[years.length - 1];
        const latestPartial = latest !== undefined && (byYear.get(latest)?.length ?? 0) < 4;
        const rows = years.map((year, i) => {
            const items = byYear.get(year)!;
            const value = round1(avg(items.map(d => d.achievement_value)));
            const isPartial = latestPartial && year === latest;
            const isBeforePartial = latestPartial && i === years.length - 2;
            return {
                label: isPartial ? `${year}*` : String(year),
                capaian: isPartial ? null : value,
                sementara: isPartial || isBeforePartial ? value : null,
                target: round1(avg(items.map(d => d.target_value))),
            };
        });
        return { points: rows, partialLabel: latestPartial ? `${latest}*` : null };
    }, [data]);

    return (
        <Card className="min-h-[320px]">
            <CardHeader title="Indeks kepuasan pelanggan" right={<><StatusTag status={status} lastUpdated={lastUpdated} /><LegendItem color="var(--d-red)" label="Capaian" /><LegendItem color="var(--d-ink)" label="Target" /></>} />
            {points.length === 0 ? (
                <CenterMessage loading={status === 'loading'}>{status === 'offline' ? 'Data survei gagal dimuat.' : 'Belum ada data survei.'}</CenterMessage>
            ) : (
                <>
                    <div className="flex-1 min-h-[200px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={points} margin={{ top: 16, right: 16, left: -14, bottom: 0 }}>
                                <CartesianGrid vertical={false} stroke="var(--d-line)" />
                                {partialLabel && <ReferenceArea x1={partialLabel} x2={partialLabel} fill="var(--d-gold-soft)" fillOpacity={0.8} />}
                                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--d-muted)', fontSize: 11 }} />
                                <YAxis domain={['dataMin - 3', 'dataMax + 2']} allowDecimals={false} tickLine={false} axisLine={false} width={40} tick={{ fill: 'var(--d-muted)', fontSize: 11 }} />
                                <Tooltip content={<ChartTooltip valueFormatter={v => fmtPercent(v)} />} />
                                <Area dataKey="capaian" name="Capaian" type="monotone" stroke="var(--d-red)" strokeWidth={2} fill="var(--d-red-soft)" fillOpacity={1} isAnimationActive={false}
                                    dot={{ r: 3, fill: 'var(--d-card)', stroke: 'var(--d-red)', strokeWidth: 2 }} />
                                <Line dataKey="target" name="Target" type="monotone" stroke="var(--d-ink)" strokeWidth={1.5} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                                <Line dataKey="sementara" name="Sementara" type="monotone" stroke="var(--d-gold)" strokeWidth={2} strokeDasharray="4 3" isAnimationActive={false}
                                    dot={{ r: 4, fill: 'var(--d-card)', stroke: 'var(--d-gold)', strokeWidth: 2 }}>
                                    <LabelList dataKey="sementara" position="top" fontSize={11} fill="var(--d-muted)" formatter={(v: number) => String(v).replace('.', ',')} />
                                </Line>
                            </ComposedChart>
                        </ResponsiveContainer>
                    </div>
                    {partialLabel && <p className="text-[10px] text-d-faint mt-1">* tahun berjalan, belum semua triwulan tersedia</p>}
                </>
            )}
        </Card>
    );
}

export function QuarterlyAchievement({ data, status, lastUpdated }: Props) {
    const latestYear = data.length ? Math.max(...data.map(d => d.year)) : null;
    const quarters = data.filter(d => d.year === latestYear).sort((a, b) => a.quarter - b.quarter);
    const average = quarters.length ? avg(quarters.map(q => q.achievement_value)) : null;

    return (
        <Card className="min-h-[320px]">
            <CardHeader
                title={latestYear ? `Capaian triwulan ${latestYear}` : 'Capaian triwulan'}
                right={<><StatusTag status={status} lastUpdated={lastUpdated} /><span className="inline-flex items-center gap-1.5 text-[11px] text-d-muted"><span className="w-0.5 h-3 bg-d-red" />Target</span></>}
            />
            {quarters.length === 0 ? (
                <CenterMessage loading={status === 'loading'}>{status === 'offline' ? 'Data survei gagal dimuat.' : 'Belum ada data triwulan.'}</CenterMessage>
            ) : (
                <>
                    <div className="flex-1 flex flex-col justify-around gap-3 py-2">
                        {quarters.map(q => {
                            const met = q.achievement_value >= q.target_value;
                            return (
                                <div key={q.quarter} className="flex items-center gap-3" title={`Target ${fmtPercent(q.target_value, 2)} · ${q.respondent_count} responden`}>
                                    <span className="w-9 text-xs text-d-muted">TW-{q.quarter}</span>
                                    <div className="relative flex-1 h-3 rounded-full bg-d-track">
                                        <div className={cn('h-full rounded-full', met ? 'bg-d-ink' : 'bg-d-gold')} style={{ width: `${Math.min(100, q.achievement_value)}%` }} />
                                        <div className="absolute -top-1 -bottom-1 w-0.5 bg-d-red rounded" style={{ left: `${Math.min(100, q.target_value)}%` }} />
                                    </div>
                                    <span className="w-16 text-right text-sm font-bold text-d-text tabular-nums">{fmtPercent(q.achievement_value, 2)}</span>
                                </div>
                            );
                        })}
                    </div>
                    <div className="mt-2 rounded-xl bg-d-red-soft px-3 py-2.5 flex items-center justify-between">
                        <span className="text-xs text-d-text">Rata-rata TW-1 s.d. TW-{quarters[quarters.length - 1].quarter}</span>
                        <span className="text-2xl font-extrabold text-d-red tabular-nums">{average !== null ? fmtPercent(average) : '—'}</span>
                    </div>
                </>
            )}
        </Card>
    );
}
