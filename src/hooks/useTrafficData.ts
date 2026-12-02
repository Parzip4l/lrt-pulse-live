import { useEffect, useMemo, useState } from 'react';
import { TRAFFIC_REFRESH_MS, requestTrafficData, requestTrafficTotal, type TrafficRow } from '@/lib/traffic';
import { DAY_MS, formatDate } from '@/lib/date';
import { deriveStatus } from '@/lib/dataStatus';
import { readCache, writeCache } from '@/lib/storage';
import { useLocalDayKey } from './useLocalDayKey';

export type TrafficRange = 'today' | 'month' | 'previous-month';

export interface StationSummary { [stationCode: string]: { total: number; change?: number }; }

export interface TodaySnapshot {
    stationSummary: StationSummary;
    totalTransactions: number;
    /** Perubahan vs kemarin sampai jam yang sama (%). */
    percentageChange: number | null;
    yesterdayTotal: number;
    /** Jumlah transaksi kemarin sampai jam yang sama dengan sekarang. */
    yesterdayUntilNow: number;
    hourlyToday: number[];
    hourlyYesterday: number[];
}

const TODAY_CACHE_TTL = TRAFFIC_REFRESH_MS;
const todayKey = (date: Date) => `traffic-data-today-v2-${formatDate(date)}`;
const monthKey = (start: Date) => `traffic-data-${formatDate(start).substring(0, 7)}`;

const rangeDates = (range: TrafficRange): [Date, Date] => {
    const start = new Date();
    const end = new Date();
    if (range === 'month') start.setDate(1);
    else if (range === 'previous-month') {
        start.setDate(1); start.setMonth(start.getMonth() - 1);
        end.setDate(1); end.setDate(end.getDate() - 1);
    }
    return [start, end];
};

export const countByStation = (rows: TrafficRow[]): StationSummary => {
    const summary: StationSummary = {};
    rows.forEach(row => {
        const station = row.station_code_var;
        summary[station] = { total: (summary[station]?.total ?? 0) + 1 };
    });
    return summary;
};

const countByHour = (rows: TrafficRow[]): number[] => {
    const hourly = Array(24).fill(0);
    rows.forEach(row => {
        const hour = new Date(row.gate_out_on_dtm).getHours();
        if (!Number.isNaN(hour)) hourly[hour]++;
    });
    return hourly;
};

const percentChange = (current: number, previous: number) =>
    previous > 0 ? ((current - previous) / previous) * 100 : current > 0 ? 100 : 0;

const EMPTY_TODAY: TodaySnapshot = {
    stationSummary: {}, totalTransactions: 0, percentageChange: null,
    yesterdayTotal: 0, yesterdayUntilNow: 0, hourlyToday: Array(24).fill(0), hourlyYesterday: Array(24).fill(0),
};

/**
 * Data penumpang untuk satu rentang. Hasil disimpan di localStorage agar reload tidak
 * langsung memukul API; hari ini/bulan berjalan di-cache 10 menit, bulan lalu permanen.
 */
export const useTrafficData = ({ range, refreshInterval = TRAFFIC_REFRESH_MS }: { range: TrafficRange; refreshInterval?: number }) => {
    const dayKey = useLocalDayKey();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const [startDate, endDate] = useMemo(() => rangeDates(range), [range, dayKey]);

    const initial = useMemo(() => {
        if (range === 'today') {
            const cached = readCache<{ data: TodaySnapshot; timestamp: number }>(todayKey(new Date()));
            if (cached && Date.now() - cached.timestamp < TODAY_CACHE_TTL) return { today: cached.data, timestamp: cached.timestamp };
        } else {
            const cached = readCache<{ total: number; timestamp: number }>(monthKey(startDate));
            if (cached) return { total: cached.total, timestamp: cached.timestamp };
        }
        return null;
        // Hanya untuk state awal saat mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const [isLoading, setIsLoading] = useState(!initial);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<number | null>(initial?.timestamp ?? null);
    const [today, setToday] = useState<TodaySnapshot>(initial?.today ?? EMPTY_TODAY);
    const [total, setTotal] = useState<number>(initial?.today?.totalTransactions ?? initial?.total ?? 0);

    useEffect(() => {
        let isMounted = true;
        let pending = false;

        const loadData = async () => {
            if (range === 'today') {
                const cached = readCache<{ data: TodaySnapshot; timestamp: number }>(todayKey(startDate));
                if (cached && Date.now() - cached.timestamp < TODAY_CACHE_TTL) {
                    setToday(cached.data);
                    setTotal(cached.data.totalTransactions);
                    setLastUpdated(cached.timestamp);
                    setError(null);
                    setIsLoading(false);
                    return;
                }
            } else {
                const cached = readCache<{ total: number; timestamp: number }>(monthKey(startDate));
                const ttl = range === 'month' ? TRAFFIC_REFRESH_MS : Infinity;
                if (cached && Date.now() - cached.timestamp < ttl) {
                    setTotal(cached.total);
                    setLastUpdated(cached.timestamp);
                    setError(null);
                    setIsLoading(false);
                    return;
                }
            }

            try {
                const start = formatDate(startDate);
                const end = formatDate(endDate);
                const yesterday = formatDate(new Date(Date.now() - DAY_MS));
                const timestamp = Date.now();

                if (range === 'today') {
                    const [main, yesterdayData] = await Promise.all([
                        requestTrafficData(start, end),
                        requestTrafficData(yesterday, yesterday),
                    ]);
                    if (!isMounted) return;
                    const rows = main.rows || [];
                    // Bandingkan dengan kemarin sampai jam yang sama, bukan kemarin sehari penuh.
                    const sameTimeYesterday = new Date(timestamp - DAY_MS);
                    const yAll = yesterdayData.rows || [];
                    const yRows = yAll.filter(r => new Date(r.gate_out_on_dtm) <= sameTimeYesterday);
                    const summary = countByStation(rows);
                    const ySummary = countByStation(yRows);
                    Object.keys(summary).forEach(code => {
                        summary[code].change = percentChange(summary[code].total, ySummary[code]?.total ?? 0);
                    });
                    const snapshot: TodaySnapshot = {
                        stationSummary: summary,
                        totalTransactions: main.total,
                        percentageChange: percentChange(main.total, yRows.length),
                        yesterdayTotal: yesterdayData.total,
                        yesterdayUntilNow: yRows.length,
                        hourlyToday: countByHour(rows),
                        hourlyYesterday: countByHour(yAll),
                    };
                    setToday(snapshot);
                    setTotal(snapshot.totalTransactions);
                    writeCache(todayKey(startDate), { data: snapshot, timestamp });
                } else {
                    // Bulan hanya butuh total: tidak menarik ratusan ribu baris transaksi.
                    const monthTotal = await requestTrafficTotal(start, end);
                    if (!isMounted) return;
                    setTotal(monthTotal);
                    writeCache(monthKey(startDate), { total: monthTotal, timestamp });
                }

                setLastUpdated(timestamp);
                setError(null);
            } catch (err) {
                if (isMounted) setError(err instanceof Error ? err.message : 'Gagal mengambil data penumpang.');
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };

        const fetchData = async () => {
            if (!isMounted || pending) return;
            pending = true;
            try { await loadData(); } finally { pending = false; }
        };

        void fetchData();
        const intervalId = refreshInterval ? setInterval(fetchData, refreshInterval) : undefined;
        return () => { isMounted = false; clearInterval(intervalId); };
    }, [startDate, endDate, range, refreshInterval]);

    return { isLoading, error, lastUpdated, status: deriveStatus(isLoading, error, lastUpdated), total, today };
};
