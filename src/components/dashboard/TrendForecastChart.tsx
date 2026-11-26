import { ArrowDown, ArrowUp } from 'lucide-react';
import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtCompact, fmtNumber, fmtPercent, fmtShortDate } from '@/lib/format';
import type { DataStatus } from '@/lib/dataStatus';
import type { DayValue, Estimate } from '@/lib/forecast';
import { Card, CardHeader, CenterMessage, LegendItem, Stat, StatusTag } from './primitives';
import { ChartTooltip } from './ChartTooltip';

const TODAY_LABEL = 'Hari ini';

export function TrendForecastChart({ history, today, nextDays, accuracy, status, lastUpdated }: {
    history: DayValue[];
    /** Prakiraan total akhir hari ini */
    today: Estimate | null;
    nextDays: (Estimate & { date: Date })[];
    accuracy: number | null;
    status: DataStatus;
    lastUpdated: number | null;
}) {
    const last = history[history.length - 1];
    const data = [
        ...history.map(d => ({
            label: fmtShortDate(d.date),
            actual: d.value,
            // Titik terakhir data aktual ikut di garis prakiraan agar garisnya tersambung.
            forecast: d === last ? d.value : null,
            band: d === last ? [d.value, d.value] : null,
        })),
        ...(today ? [{ label: TODAY_LABEL, actual: null, forecast: Math.round(today.value), band: [Math.round(today.low), Math.round(today.high)] }] : []),
        ...nextDays.map(d => ({ label: fmtShortDate(d.date), actual: null, forecast: Math.round(d.value), band: [Math.round(d.low), Math.round(d.high)] })),
    ];

    const last7 = history.slice(-7).reduce((s, d) => s + d.value, 0);
    const next7 = nextDays.reduce((s, d) => s + d.value, 0);
    const change = last7 > 0 && nextDays.length === 7 ? ((next7 - last7) / last7) * 100 : null;
    // Tick tiap 3 hari dihitung mundur dari "Hari ini" agar label tidak bertabrakan.
    const anchorIdx = today ? history.length : history.length - 1;
    const ticks = data.filter((_, i) => i <= anchorIdx && (anchorIdx - i) % 3 === 0).map(d => d.label);

    return (
        <Card className="min-h-[320px]">
            <CardHeader
                title="Tren & prakiraan penumpang"
                right={<>
                    <StatusTag status={status} lastUpdated={lastUpdated} />
                    <LegendItem color="var(--d-red)" label="Aktual" />
                    <LegendItem color="var(--d-gold)" label="Prakiraan" />
                    <LegendItem color="var(--d-gold-soft)" label="Rentang" />
                </>}
            />
            <div className="grid grid-cols-3 gap-3 mb-2">
                <Stat label="7 hari terakhir" value={history.length ? fmtNumber(last7) : '—'} />
                <Stat
                    label="Prakiraan 7 hari ke depan"
                    tone="gold"
                    value={nextDays.length ? fmtNumber(next7) : '—'}
                    extra={change !== null && (
                        <span className={`text-xs font-semibold flex items-center ${change >= 0 ? 'text-d-green' : 'text-d-red'}`}>
                            {change >= 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}{fmtPercent(Math.abs(change))}
                        </span>
                    )}
                />
                <Stat label="Akurasi uji balik 7 hari" value={accuracy !== null ? fmtPercent(accuracy) : '—'} />
            </div>
            {history.length === 0 ? (
                <CenterMessage loading={status === 'loading'}>{status === 'offline' ? 'Data tren gagal dimuat.' : 'Belum ada data tren.'}</CenterMessage>
            ) : (
                <div className="flex-1 min-h-[180px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={data} margin={{ top: 6, right: 8, left: -6, bottom: 0 }}>
                            <CartesianGrid vertical={false} stroke="var(--d-line)" />
                            {today && <ReferenceArea x1={TODAY_LABEL} x2={data[data.length - 1].label} fill="var(--d-gold-soft)" fillOpacity={0.7} />}
                            <XAxis dataKey="label" ticks={ticks} tickLine={false} axisLine={false}
                                tick={({ x, y, payload }) => (
                                    <text x={x} y={y + 12} textAnchor="middle" fontSize={11} fill={payload.value === TODAY_LABEL ? 'var(--d-text)' : 'var(--d-muted)'} fontWeight={payload.value === TODAY_LABEL ? 700 : 400}>{payload.value}</text>
                                )} />
                            <YAxis tickFormatter={fmtCompact} tickLine={false} axisLine={false} width={44} tick={{ fill: 'var(--d-muted)', fontSize: 11 }} />
                            <Tooltip content={<ChartTooltip />} />
                            <Area dataKey="band" name="Rentang" stroke="none" fill="var(--d-gold)" fillOpacity={0.18} isAnimationActive={false} connectNulls={false} />
                            <Area dataKey="actual" name="Aktual" type="monotone" stroke="var(--d-red)" strokeWidth={2} fill="var(--d-red-soft)" fillOpacity={1} isAnimationActive={false} dot={false} />
                            <Line dataKey="forecast" name="Prakiraan" type="monotone" stroke="var(--d-gold)" strokeWidth={2} strokeDasharray="5 4" isAnimationActive={false}
                                dot={{ r: 3, fill: 'var(--d-card)', stroke: 'var(--d-gold)', strokeWidth: 2 }} />
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>
            )}
        </Card>
    );
}
