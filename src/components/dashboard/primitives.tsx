import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DataStatus } from '@/lib/dataStatus';
import { formatTime } from '@/lib/date';

export function Card({ className, children }: { className?: string; children: ReactNode }) {
    return <section className={cn('rounded-2xl bg-d-card p-4 xl:p-5 flex flex-col min-w-0', className)}>{children}</section>;
}

export function CardHeader({ title, right, className }: { title: ReactNode; right?: ReactNode; className?: string }) {
    return (
        <div className={cn('flex items-start justify-between gap-3 mb-3', className)}>
            <h2 className="text-[15px] font-bold text-d-text leading-tight">{title}</h2>
            {right && <div className="flex items-center gap-2 flex-wrap justify-end">{right}</div>}
        </div>
    );
}

/**
 * Label status data. Tidak tampil saat data live (default yang diharapkan);
 * hanya muncul bila ada yang perlu diwaspadai pembaca.
 */
export function StatusTag({ status, lastUpdated }: { status: DataStatus; lastUpdated?: number | null }) {
    if (status === 'live' || status === 'loading') return null;
    const map: Record<Exclude<DataStatus, 'live' | 'loading'>, { label: string; className: string }> = {
        stale: { label: lastUpdated ? `Data pukul ${formatTime(lastUpdated)}` : 'Data tertunda', className: 'bg-d-amber-soft text-d-amber' },
        offline: { label: 'Offline', className: 'bg-d-red-soft text-d-red' },
        static: { label: 'Data statis', className: 'bg-d-track text-d-muted' },
        soon: { label: 'Segera hadir', className: 'bg-d-track text-d-muted' },
    };
    const { label, className } = map[status];
    return <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap', className)}>{label}</span>;
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'green' | 'red' | 'amber' }) {
    const tones = {
        neutral: 'bg-d-track text-d-muted',
        green: 'bg-d-green-soft text-d-green',
        red: 'bg-d-red-soft text-d-red',
        amber: 'bg-d-amber-soft text-d-amber',
    };
    return <span className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap', tones[tone])}>{children}</span>;
}

export function LegendItem({ color, label, variant = 'solid' }: { color: string; label: string; variant?: 'solid' | 'dashed' | 'soft' }) {
    return (
        <span className="inline-flex items-center gap-1.5 text-[11px] text-d-muted whitespace-nowrap">
            <span
                className="inline-block w-3.5 h-2 rounded-sm"
                style={variant === 'dashed'
                    ? { border: `1px dashed ${color}`, background: 'var(--d-gold-soft)' }
                    : variant === 'soft' ? { background: color, opacity: 0.6 } : { background: color }}
            />
            {label}
        </span>
    );
}

export function Stat({ label, value, tone = 'text', extra }: { label: string; value: ReactNode; tone?: 'text' | 'red' | 'gold'; extra?: ReactNode }) {
    const tones = { text: 'text-d-text', red: 'text-d-red', gold: 'text-d-gold' };
    return (
        <div className="min-w-0">
            <div className="text-[11px] text-d-muted truncate">{label}</div>
            <div className={cn('text-lg xl:text-xl font-bold leading-tight flex items-baseline gap-1.5', tones[tone])}>{value}{extra}</div>
        </div>
    );
}

export function CenterMessage({ children, loading }: { children?: ReactNode; loading?: boolean }) {
    return (
        <div className="flex-1 min-h-[120px] flex flex-col items-center justify-center text-center text-xs text-d-muted gap-2">
            {loading ? <Loader2 className="h-5 w-5 animate-spin text-d-faint" /> : children}
        </div>
    );
}
