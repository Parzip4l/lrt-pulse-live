import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { fmtNumber, fmtPercent } from '@/lib/format';
import { Card, CardHeader, StatusTag } from './primitives';

// Angka statis (belum terhubung ke sistem tiket isu). Diberi label "Data statis" di kartu.
const DIVISIONS = [
    { name: 'Prasarana', issues: 296, closingRate: 83.1, color: 'var(--d-ink)' },
    { name: 'IT', issues: 81, closingRate: 91.4, color: 'var(--d-red)' },
    { name: 'Sarana', issues: 8, closingRate: 100, color: 'var(--d-gold)' },
];

export function IssueResolution() {
    const total = DIVISIONS.reduce((s, d) => s + d.issues, 0);
    // Rata-rata tertimbang jumlah isu: proporsi seluruh isu yang sudah ditutup.
    const closedAvg = DIVISIONS.reduce((s, d) => s + d.issues * d.closingRate, 0) / total;

    return (
        <Card>
            <CardHeader title="Penyelesaian isu per divisi" right={<StatusTag status="static" />} />
            <div className="flex items-center gap-4">
                <div className="relative w-[104px] h-[104px] shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie data={DIVISIONS} dataKey="issues" innerRadius="74%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="none" paddingAngle={1} isAnimationActive={false}>
                                {DIVISIONS.map(d => <Cell key={d.name} fill={d.color} />)}
                            </Pie>
                        </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-2xl font-extrabold text-d-text leading-none">{fmtNumber(total)}</span>
                        <span className="text-[10px] text-d-muted">isu</span>
                    </div>
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                    {DIVISIONS.map(d => (
                        <div key={d.name}>
                            <div className="flex items-baseline justify-between gap-2 text-sm">
                                <span className="flex items-center gap-1.5 min-w-0">
                                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: d.color }} />
                                    <span className="text-d-text truncate">{d.name}</span>
                                    <span className="text-[10px] text-d-faint">{d.issues} isu</span>
                                </span>
                                <span className="font-bold text-d-text tabular-nums">{fmtPercent(d.closingRate)}</span>
                            </div>
                            <div className="h-1 rounded-full bg-d-track mt-1 overflow-hidden">
                                <div className="h-full rounded-full" style={{ width: `${d.closingRate}%`, background: d.color }} />
                            </div>
                        </div>
                    ))}
                    <div className="flex justify-between text-sm pt-1">
                        <span className="text-d-muted">Rata-rata tertutup</span>
                        <span className="font-bold text-d-text tabular-nums">{fmtPercent(closedAvg)}</span>
                    </div>
                </div>
            </div>
        </Card>
    );
}
