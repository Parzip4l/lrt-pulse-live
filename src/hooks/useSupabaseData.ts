import { useEffect, useMemo, useState } from 'react';
import { deriveStatus } from '@/lib/dataStatus';

const SUPABASE_FUNCTIONS_URL = 'https://ysrnueiftdhawiofuvxz.supabase.co/functions/v1';
// Anon key Supabase memang publik; akses dibatasi oleh RLS / edge function di sisi Supabase.
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inlzcm51ZWlmdGRoYXdpb2Z1dnh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjA2OTIzMDEsImV4cCI6MjA3NjI2ODMwMX0.v8qIGTwvOcJ9cLw1GBzcw0g95nSyGVe-n5ISPc-yCFg';
const REFRESH_MS = 15_000;

/** Polling generik ke edge function Supabase, dengan status live/stale/offline. */
function usePolledJson<T>(url: string, parse: (json: unknown) => T, withAuth: boolean) {
    const [data, setData] = useState<T | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<number | null>(null);

    useEffect(() => {
        let isMounted = true;
        const load = async () => {
            try {
                const response = await fetch(url, withAuth ? { headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}` } } : undefined);
                if (!response.ok) throw new Error(`Permintaan gagal (${response.status})`);
                const parsed = parse(await response.json());
                if (!isMounted) return;
                setData(parsed);
                setLastUpdated(Date.now());
                setError(null);
            } catch (err) {
                if (isMounted) setError(err instanceof Error ? err.message : 'Gagal memuat data');
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };
        load();
        const timer = setInterval(load, REFRESH_MS);
        return () => { isMounted = false; clearInterval(timer); };
        // parse diharapkan stabil (fungsi modul-level).
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url, withAuth]);

    return { data, isLoading, error, lastUpdated, status: deriveStatus(isLoading, error, lastUpdated) };
}

// --- Survei kepuasan pelanggan ---
export interface SurveyData {
    id: number;
    year: number;
    quarter: number;
    target_value: number;
    achievement_value: number;
    respondent_count: number;
}

const parseSurvey = (json: unknown): SurveyData[] => {
    const data = (json as { data?: unknown })?.data;
    if (!Array.isArray(data)) throw new Error('Data survei tidak ditemukan');
    return data as SurveyData[];
};

export const useSurveyData = () => {
    const result = usePolledJson(`${SUPABASE_FUNCTIONS_URL}/surveys-api/api/surveys`, parseSurvey, false);
    return { ...result, data: result.data ?? [] };
};

// --- OTP / SPM ---
export interface PerformancePoint { month: string; value: number; target: number; monthIndex: number; year: number; }

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const parsePerformance = (json: unknown): PerformancePoint[] => {
    const data = (json as { data?: unknown })?.data;
    if (!Array.isArray(data)) throw new Error('Data performa tidak ditemukan');
    return data
        .map((item: { month: number; year: number; achieved_value: number; target_value: number }) => ({
            month: MONTH_NAMES[item.month - 1],
            value: Number(item.achieved_value),
            target: Number(item.target_value),
            monthIndex: Number(item.month),
            year: Number(item.year),
        }))
        .sort((a, b) => a.year - b.year || a.monthIndex - b.monthIndex);
};

export const usePerformanceData = (type: 'OTP' | 'SPM') => {
    const result = usePolledJson(`${SUPABASE_FUNCTIONS_URL}/metrics-api/api/metrics?type=${type}`, parsePerformance, true);
    const allData = useMemo(() => result.data ?? [], [result.data]);
    const currentYear = new Date().getFullYear();
    // Grafik hanya tahun berjalan; allData untuk lookup lintas tahun (mis. Desember saat Januari).
    const data = useMemo(() => allData.filter(d => d.year === currentYear), [allData, currentYear]);
    return { ...result, data, allData };
};
