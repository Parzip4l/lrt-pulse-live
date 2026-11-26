import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DataStatus } from '@/lib/dataStatus';

const STATUS_PILL: Record<'live' | 'stale' | 'offline' | 'loading', { label: string; className: string; dot: string }> = {
    live: { label: 'Data langsung', className: 'bg-d-green-soft text-d-green', dot: 'bg-d-green animate-pulse' },
    stale: { label: 'Data tertunda', className: 'bg-d-amber-soft text-d-amber', dot: 'bg-d-amber' },
    offline: { label: 'Koneksi terputus', className: 'bg-d-red-soft text-d-red', dot: 'bg-d-red animate-pulse' },
    loading: { label: 'Menghubungkan…', className: 'bg-d-track text-d-muted', dot: 'bg-d-faint' },
};

// Jam dipisah ke komponen sendiri agar tick per detik tidak me-render ulang seluruh dashboard.
function Clock() {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);
    return (
        <div className="text-right">
            <div className="text-2xl font-bold text-d-text leading-none tabular-nums">
                {now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
            </div>
            <div className="text-[11px] text-d-muted mt-1">
                {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </div>
        </div>
    );
}

export function DashboardHeader({ status, isDark, onToggleTheme }: { status: DataStatus; isDark: boolean; onToggleTheme: () => void }) {
    const pill = STATUS_PILL[status === 'stale' || status === 'offline' || status === 'loading' ? status : 'live'];
    return (
        <header className="relative overflow-hidden rounded-2xl bg-d-card px-4 xl:px-5 py-3 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-4 min-w-0">
                <img src={isDark ? '/logo-lrtj-putih.png' : '/logo-lrtj.png'} alt="LRT Jakarta" className="h-9 w-auto" />
                <div className="hidden sm:block h-9 w-px bg-d-line" />
                <div className="min-w-0">
                    <h1 className="text-base font-bold text-d-text leading-tight">Dashboard operasional</h1>
                    <p className="text-xs text-d-muted">Lintas Pegangsaan Dua – Velodrome</p>
                </div>
            </div>
            <div className="ml-auto flex items-center gap-4">
                <span className={cn('inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full', pill.className)}>
                    <span className={cn('w-1.5 h-1.5 rounded-full', pill.dot)} />{pill.label}
                </span>
                <Clock />
                <button
                    type="button"
                    onClick={onToggleTheme}
                    aria-label={isDark ? 'Gunakan tema terang' : 'Gunakan tema gelap'}
                    className="h-10 w-10 rounded-xl bg-d-track text-d-text flex items-center justify-center hover:opacity-80 transition-opacity"
                >
                    {isDark ? <Sun size={18} /> : <Moon size={18} />}
                </button>
            </div>
            <div className="absolute left-0 right-0 bottom-0 h-[3px] bg-[linear-gradient(90deg,var(--d-red)_0%,var(--d-red)_60%,var(--d-gold)_62%,var(--d-gold)_92%,#f2c230_100%)]" />
        </header>
    );
}
