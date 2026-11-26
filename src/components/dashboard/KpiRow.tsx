import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { DataStatus } from '@/lib/dataStatus';
import { formatTime } from '@/lib/date';

type Accent = 'red' | 'gold' | 'none';

interface KpiCardProps {
    label: string;
    value: string | null;
    sub: ReactNode;
    accent?: Accent;
    status: DataStatus;
    lastUpdated?: number | null;
    /** 0-100, progress bar di bawah angka */
    progress?: number | null;
    /** Pesan saat belum ada data (bukan error). */
    emptyText?: string;
}

const ACCENTS: Record<Accent, { card: string; value: string }> = {
    red: { card: 'bg-d-red-soft', value: 'text-d-red' },
    gold: { card: 'bg-d-gold-soft', value: 'text-d-gold' },
    none: { card: 'bg-d-card', value: 'text-d-text' },
};

export function KpiCard({ label, value, sub, accent = 'none', status, lastUpdated, progress, emptyText = 'Belum ada data' }: KpiCardProps) {
    const style = ACCENTS[accent];
    const isEmpty = value === null;
    const isLoading = status === 'loading' && isEmpty;

    let subContent: ReactNode = sub;
    if (isLoading) subContent = 'Memuat…';
    else if (status === 'offline') subContent = <span className="text-d-red">Gagal memuat · mencoba lagi</span>;
    else if (isEmpty) subContent = emptyText;
    else if (status === 'stale' && lastUpdated) subContent = <><span className="text-d-amber font-semibold">Data pukul {formatTime(lastUpdated)}</span> · {sub}</>;

    return (
        <div className={cn('rounded-2xl p-4 xl:px-5 flex flex-col min-w-0', style.card)}>
            <div className="text-[13px] text-d-muted truncate">{label}</div>
            {isEmpty ? (
                <div className={cn('my-3 h-[3px] w-8 rounded-full bg-d-line', isLoading && 'animate-pulse')} aria-label="tidak ada data" />
            ) : (
                <div className={cn('text-3xl xl:text-[40px] font-extrabold leading-none mt-2 tabular-nums tracking-tight', style.value)}>{value}</div>
            )}
            {progress != null && !isEmpty && (
                <div className="mt-2 h-1 rounded-full bg-d-card/70 overflow-hidden">
                    <div className="h-full rounded-full bg-d-red transition-all duration-700" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
                </div>
            )}
            <div className="text-[11px] text-d-muted mt-auto pt-2 leading-snug">{subContent}</div>
        </div>
    );
}
