import { useEffect, useState } from 'react';
import { deriveStatus } from '@/lib/dataStatus';

export interface TrainSensorSummary {
    train_id: string;
    summary: { temperature: string; humidity: string; noise: string; devices: number; alerts: number; connectivity: number };
}

const TRAIN_IDS = ['22', '19'];
export const TRAIN_LABELS: Record<string, string> = { '22': 'LRV 7', '19': 'LRV 4' };

/** Sensor IoT kereta via proxy Nginx. Saat gagal, data terakhir dipertahankan (tidak diganti data palsu). */
export const useTrainSensors = () => {
    const [sensors, setSensors] = useState<TrainSensorSummary[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<number | null>(null);

    useEffect(() => {
        let isMounted = true;
        const load = async () => {
            try {
                const responses = await Promise.all(TRAIN_IDS.map(async id => {
                    const res = await fetch(`/api-proxy/monitoring/summary?train_id=${id}`);
                    if (!res.ok) throw new Error(`Sensor ${id} gagal (${res.status})`);
                    return res.json();
                }));
                const valid = responses.filter((r): r is TrainSensorSummary => !!r?.summary);
                if (!isMounted) return;
                if (valid.length === 0) throw new Error('Data sensor kosong');
                setSensors(valid);
                setLastUpdated(Date.now());
                setError(null);
            } catch (err) {
                if (isMounted) setError(err instanceof Error ? err.message : 'Gagal memuat sensor');
            } finally {
                if (isMounted) setIsLoading(false);
            }
        };
        load();
        const timer = setInterval(load, 30_000);
        return () => { isMounted = false; clearInterval(timer); };
    }, []);

    return { sensors, status: deriveStatus(isLoading, error, lastUpdated), lastUpdated };
};
