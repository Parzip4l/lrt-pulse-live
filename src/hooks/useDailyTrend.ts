import { useEffect, useMemo, useState } from 'react';
import { requestTrafficData } from '@/lib/traffic';
import { HOUR_MS, formatDate } from '@/lib/date';
import { deriveStatus } from '@/lib/dataStatus';
import { readCache, writeCache } from '@/lib/storage';
import type { DayValue } from '@/lib/forecast';
import { useLocalDayKey } from './useLocalDayKey';

const HISTORY_DAYS = 14;
const cacheKey = (dayKey: string) => `traffic-trend-${dayKey}`;

const addDays = (base: Date, days: number) => {
    const d = new Date(base);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return d;
};

/**
 * Total penumpang harian 14 hari terakhir (tanpa hari ini). Diambil dalam dua request
 * 7 hari agar tetap di bawah batas 100.000 baris per request upstream.
 */
export const useDailyTrend = (refreshMs = 15 * 60_000) => {
    const dayKey = useLocalDayKey();
    const [days, setDays] = useState<DayValue[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<number | null>(null);

    useEffect(() => {
        let isMounted = true;
        const today = new Date();

        const load = async () => {
            const cached = readCache<{ days: { date: string; value: number }[]; timestamp: number }>(cacheKey(dayKey));
            if (cached && Date.now() - cached.timestamp < HOUR_MS) {
                setDays(cached.days.map(d => ({ date: new Date(d.date), value: d.value })));
                setLastUpdated(cached.timestamp);
                setError(null);
                setIsLoading(false);
                return;
            }
            try {
                const chunks: [Date, Date][] = [
                    [addDays(today, -HISTORY_DAYS), addDays(today, -HISTORY_DAYS / 2 - 1)],
                    [addDays(today, -HISTORY_DAYS / 2), addDays(today, -1)],
                ];
                const results = await Promise.all(chunks.map(([s, e]) => requestTrafficData(formatDate(s), formatDate(e))));
                if (!isMounted) return;
                const counts: Record<string, number> = {};
                results.forEach(r => r.rows.forEach(row => {
                    const key = row.gate_out_on_dtm.substring(0, 10);
                    counts[key] = (counts[key] ?? 0) + 1;
                }));
                const series: DayValue[] = Array.from({ length: HISTORY_DAYS }, (_, i) => {
                    const date = addDays(today, -HISTORY_DAYS + i);
                    return { date, value: counts[formatDate(date)] ?? 0 };
                });
                const timestamp = Date.now();
                setDays(series);
                setLastUpdated(timestamp);
                setError(null);
                writeCache(cacheKey(dayKey), { days: series.map(d => ({ date: d.date.getTime(), value: d.value })), timestamp });
            } catch (err) {
                if (isMounted) setError(err instanceof Error ? err.message : 'Gagal memuat tren penumpang.');
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };

        load();
        const timer = setInterval(load, refreshMs);
        return () => { isMounted = false; clearInterval(timer); };
    }, [dayKey, refreshMs]);

    const status = deriveStatus(isLoading, error, lastUpdated);
    return useMemo(() => ({ days, isLoading, error, lastUpdated, status }), [days, isLoading, error, lastUpdated, status]);
};

