/** Tanggal lokal (WIB) format YYYY-MM-DD. Jangan pakai toISOString(): itu UTC. */
export const formatDate = (date: Date): string => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

export const formatTime = (timestamp: number): string =>
    new Date(timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

export const formatHourRange = (hour: number | null): string => {
    if (hour === null || hour < 0 || hour > 23) return 'N/A';
    const start = String(hour).padStart(2, '0');
    const end = String((hour + 1) % 24).padStart(2, '0');
    return `${start}:00 - ${end}:00`;
};

export const isSameLocalDay = (a: Date, b: Date): boolean =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;
