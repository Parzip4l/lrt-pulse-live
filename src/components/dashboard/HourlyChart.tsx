import { Bar, BarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtHour } from '@/lib/format';
import type { DataStatus } from '@/lib/dataStatus';
import { Card, CardHeader, CenterMessage, LegendItem, Stat, StatusTag } from './primitives';
import { ChartTooltip } from './ChartTooltip';

const FIRST_HOUR = 5;
const LAST_HOUR = 23;

const argMax = (values: { hour: number; value: number }[]) =>
    values.reduce<{ hour: number; value: number } | null>((best, v) => (v.value > 0 && (!best || v.value > best.value) ? v : best), null);

export function HourlyChart({ hourlyToday, hourlyForecast, status, lastUpdated }: {
    hourlyToday: number[];
    hourlyForecast: number[];
    status: DataStatus;
    lastUpdated: number | null;
}) {
    const nowHour = new Date().getHours();
    const data = Array.from({ length: LAST_HOUR - FIRST_HOUR + 1 }, (_, i) => {
        const hour = FIRST_HOUR + i;
        return {
            hour,
            label: String(hour).padStart(2, '0'),
            actual: hour <= nowHour ? hourlyToday[hour] : null,
            forecast: hourlyForecast[hour] || null,
        };
    });
    const hasAny = data.some(d => d.actual || d.forecast);

    const morningPeak = argMax(data.filter(d => d.hour < 12).map(d => ({ hour: d.hour, value: d.actual ?? 0 })));
    // Puncak sore: jam yang sudah lewat pakai aktual, sisanya pakai prakiraan.
    const eveningPeak = argMax(data.filter(d => d.hour >= 15).map(d => ({ hour: d.hour, value: d.hour <= nowHour ? d.actual ?? 0 : d.forecast ?? 0 })));
    const eveningIsForecast = eveningPeak ? eveningPeak.hour > nowHour : false;

    return (
        <Card className="min-h-[320px]">
            <CardHeader
                title="Per jam hari ini"
                right={<><StatusTag status={status} lastUpdated={lastUpdated} /><LegendItem color="var(--d-red)" label="Aktual" /><LegendItem color="var(--d-gold)" label="Prakiraan" variant="dashed" /></>}
            />
            <div className="grid grid-cols-2 gap-3 mb-2">
                <Stat label="Puncak pagi" value={morningPeak ? fmtHour(morningPeak.hour) : '—'} tone="red" />
                <Stat label={eveningIsForecast ? 'Prakiraan puncak sore' : 'Puncak sore'} value={eveningPeak ? fmtHour(eveningPeak.hour) : '—'} tone="gold" />
            </div>
            {!hasAny ? (
                <CenterMessage loading={status === 'loading'}>{status === 'offline' ? 'Data per jam gagal dimuat.' : 'Belum ada data per jam.'}</CenterMessage>
            ) : (
                <div className="flex-1 min-h-[180px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data} margin={{ top: 18, right: 4, left: 4, bottom: 0 }} barCategoryGap="22%">
                            {/* Dua sumbu X yang identik agar batang aktual menumpuk di atas batang prakiraan */}
                            <XAxis xAxisId="f" dataKey="label" hide />
                            <XAxis xAxisId="a" dataKey="label" tickLine={false} axisLine={false} interval={2} tick={{ fill: 'var(--d-muted)', fontSize: 11 }} />
                            <YAxis hide />
                            <Tooltip cursor={{ fill: 'var(--d-track)' }} content={<ChartTooltip labelFormatter={l => `Pukul ${l}.00`} />} />
                            <Bar xAxisId="f" dataKey="forecast" name="Prakiraan" fill="var(--d-gold-soft)" stroke="var(--d-gold)" strokeDasharray="3 2" strokeWidth={1} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                            <Bar xAxisId="a" dataKey="actual" name="Aktual" fill="var(--d-red)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                            <ReferenceLine xAxisId="a" x={String(nowHour).padStart(2, '0')} stroke="var(--d-muted)" strokeDasharray="2 3"
                                label={{ value: 'sekarang', position: 'top', fill: 'var(--d-muted)', fontSize: 11 }} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}
        </Card>
    );
}

