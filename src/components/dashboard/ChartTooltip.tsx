import type { TooltipProps } from 'recharts';
import { fmtNumber } from '@/lib/format';

type Props = TooltipProps<number | number[], string> & {
    labelFormatter?: (label: string) => string;
    valueFormatter?: (value: number) => string;
};

/** Tooltip bertema dashboard; nilai rentang [min, max] ditampilkan "a–b". */
export function ChartTooltip({ active, payload, label, labelFormatter, valueFormatter = fmtNumber }: Props) {
    if (!active || !payload?.length) return null;
    const rows = payload.filter(p => p.value !== null && p.value !== undefined);
    if (!rows.length) return null;
    return (
        <div className="rounded-lg bg-d-card border border-d-line shadow-lg px-3 py-2 text-xs">
            <div className="font-semibold text-d-text mb-1">{labelFormatter ? labelFormatter(String(label)) : label}</div>
            {rows.map(p => {
                const v = p.value as number | number[];
                return (
                    <div key={String(p.dataKey)} className="flex items-center justify-between gap-4 text-d-muted">
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-sm" style={{ background: (p.color ?? p.stroke) as string }} />{p.name}
                        </span>
                        <span className="font-semibold text-d-text tabular-nums">
                            {Array.isArray(v) ? `${valueFormatter(v[0])}–${valueFormatter(v[1])}` : valueFormatter(v)}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}
