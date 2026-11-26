import { useEffect, useState } from 'react';
import { formatDate } from '@/lib/date';

/** Berubah saat tanggal lokal berganti, agar dashboard yang menyala 24/7 ikut pindah hari. */
export const useLocalDayKey = () => {
    const [dayKey, setDayKey] = useState(() => formatDate(new Date()));
    useEffect(() => {
        const timer = setInterval(() => {
            const current = formatDate(new Date());
            setDayKey(prev => (prev === current ? prev : current));
        }, 60_000);
        return () => clearInterval(timer);
    }, []);
    return dayKey;
};
