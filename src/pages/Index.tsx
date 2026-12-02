import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { DAY_MS } from '@/lib/date';
import { TRAFFIC_REFRESH_MS } from '@/lib/traffic';
import { hasData, type DataStatus } from '@/lib/dataStatus';
import { fmtNumber, fmtPercent, fmtSignedPercent } from '@/lib/format';
import { backtestAccuracy, forecastDays, projectEndOfDay, projectHourly, seasonalEstimate } from '@/lib/forecast';
import { useTrafficData } from '@/hooks/useTrafficData';
import { useDailyTrend } from '@/hooks/useDailyTrend';
import { usePerformanceData, useSurveyData } from '@/hooks/useSupabaseData';
import { useTrainPositions } from '@/hooks/useTrainPositions';
import { useTrainSensors } from '@/hooks/useTrainSensors';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { KpiCard } from '@/components/dashboard/KpiRow';
import { StationRanking } from '@/components/dashboard/StationRanking';
import { TrainPositions } from '@/components/dashboard/TrainPositions';
import { IssueResolution } from '@/components/dashboard/IssueResolution';
import { SpmAndUpcoming } from '@/components/dashboard/SpmAndUpcoming';
import { HourlyChart } from '@/components/dashboard/HourlyChart';
import { TrendForecastChart } from '@/components/dashboard/TrendForecastChart';
import { QuarterlyAchievement, SatisfactionIndexChart } from '@/components/dashboard/SatisfactionCharts';

const THEME_KEY = 'lrtj-dashboard-theme';
const EXCLUDES = 'tanpa KLG & QR';

const useTheme = () => {
    const [isDark, setIsDark] = useState(() => {
        try { return localStorage.getItem(THEME_KEY) === 'dark'; } catch { return false; }
    });
    useEffect(() => {
        try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch { /* storage tidak tersedia */ }
    }, [isDark]);
    return { isDark, toggle: () => setIsDark(v => !v) };
};

const Dashboard = () => {
    const { isDark, toggle } = useTheme();

    const today = useTrafficData({ range: 'today', refreshInterval: TRAFFIC_REFRESH_MS });
    const month = useTrafficData({ range: 'month', refreshInterval: TRAFFIC_REFRESH_MS });
    const prevMonth = useTrafficData({ range: 'previous-month', refreshInterval: TRAFFIC_REFRESH_MS });
    const trend = useDailyTrend();
    const otp = usePerformanceData('OTP');
    const spm = usePerformanceData('SPM');
    const survey = useSurveyData();
    const positions = useTrainPositions();
    const sensors = useTrainSensors();

    const snap = today.today;

    // --- Prakiraan (lihat src/lib/forecast.ts untuk metodenya) ---
    const forecast = useMemo(() => {
        const now = new Date();
        const tomorrow = new Date(now.getTime() + DAY_MS);
        const endOfDay = hasData(today.status)
            ? projectEndOfDay({
                todaySoFar: snap.totalTransactions,
                yesterdayUntilNow: snap.yesterdayUntilNow,
                yesterdayTotal: snap.yesterdayTotal,
                seasonal: seasonalEstimate(trend.days, now),
            })
            : null;
        return {
            endOfDay,
            hourly: projectHourly(snap.hourlyYesterday, snap.yesterdayTotal, endOfDay?.value ?? null),
            nextDays: forecastDays(trend.days, tomorrow, 7),
            accuracy: backtestAccuracy(trend.days),
        };
    }, [today.status, snap, trend.days]);

    // --- KPI ketepatan waktu: bulan lalu (lintas tahun saat Januari) ---
    const prevMonthDate = new Date(new Date().getFullYear(), new Date().getMonth(), 0);
    const prevOtp = otp.allData.find(d => d.year === prevMonthDate.getFullYear() && d.monthIndex === prevMonthDate.getMonth() + 1);
    const prevMonthName = prevMonthDate.toLocaleDateString('id-ID', { month: 'long' });

    const todayHasData = hasData(today.status);
    const headerStatus: DataStatus = today.status;

    return (
        <div className={cn('dash min-h-screen bg-d-bg text-d-text p-3 xl:p-4 flex flex-col gap-3', isDark && 'dark',
            '[@media(min-width:1280px)_and_(min-height:900px)]:h-screen [@media(min-width:1280px)_and_(min-height:900px)]:overflow-hidden')}>
            <DashboardHeader status={headerStatus} isDark={isDark} onToggleTheme={toggle} />

            {/* --- KPI --- */}
            <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-[minmax(0,20fr)_minmax(0,17fr)_minmax(0,15fr)_minmax(0,15fr)_minmax(0,15fr)_minmax(0,15fr)] gap-3" aria-label="Ringkasan">
                <KpiCard
                    label="Penumpang hari ini" accent="red" status={today.status} lastUpdated={today.lastUpdated}
                    value={todayHasData ? fmtNumber(snap.totalTransactions) : null}
                    progress={forecast.endOfDay ? (snap.totalTransactions / forecast.endOfDay.value) * 100 : null}
                    sub={forecast.endOfDay
                        ? <><b className="text-d-text">{fmtPercent((snap.totalTransactions / forecast.endOfDay.value) * 100, 0)}</b> dari prakiraan, {EXCLUDES}</>
                        : EXCLUDES}
                />
                <KpiCard
                    label="Prakiraan akhir hari" accent="gold" status={today.status} lastUpdated={today.lastUpdated}
                    value={forecast.endOfDay ? fmtNumber(forecast.endOfDay.value) : null}
                    emptyText="Menunggu data pembanding"
                    sub={forecast.endOfDay && <>
                        {forecast.endOfDay.high - forecast.endOfDay.low >= 1 && <>Rentang {fmtNumber(forecast.endOfDay.low)}–{fmtNumber(forecast.endOfDay.high)}, </>}
                        {snap.yesterdayTotal > 0 && <><b className="text-d-text">{fmtSignedPercent(((forecast.endOfDay.value - snap.yesterdayTotal) / snap.yesterdayTotal) * 100)}</b> vs kemarin</>}
                    </>}
                />
                <KpiCard
                    label="Penumpang kemarin" status={today.status} lastUpdated={today.lastUpdated}
                    value={todayHasData ? fmtNumber(snap.yesterdayTotal) : null}
                    sub="Total harian"
                />
                <KpiCard
                    label="Bulan ini" status={month.status} lastUpdated={month.lastUpdated}
                    value={hasData(month.status) ? fmtNumber(month.total) : null}
                    emptyText="Menunggu rekap bulanan" sub={`Kumulatif, ${EXCLUDES}`}
                />
                <KpiCard
                    label="Bulan lalu" status={prevMonth.status} lastUpdated={prevMonth.lastUpdated}
                    value={hasData(prevMonth.status) ? fmtNumber(prevMonth.total) : null}
                    emptyText="Menunggu rekap bulanan" sub={`Total ${prevMonthName}, ${EXCLUDES}`}
                />
                <KpiCard
                    label="Ketepatan waktu" status={otp.status} lastUpdated={otp.lastUpdated}
                    value={prevOtp ? fmtPercent(prevOtp.value, 2) : null}
                    emptyText={`Belum ada data ${prevMonthName}`}
                    sub={prevOtp && (prevOtp.target
                        ? <>Target {fmtPercent(prevOtp.target, 2)} · <span className={prevOtp.value >= prevOtp.target ? 'text-d-green font-semibold' : 'text-d-amber font-semibold'}>{prevOtp.value >= prevOtp.target ? 'tercapai' : 'di bawah target'}</span> · {prevMonthName}</>
                        : 'Target belum ditetapkan')}
                />
            </section>

            {/* --- Operasional --- */}
            <section className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-[minmax(0,17fr)_minmax(0,62fr)_minmax(0,19fr)] gap-3 xl:flex-[1.4] xl:min-h-0">
                <StationRanking summary={snap.stationSummary} status={today.status} lastUpdated={today.lastUpdated} />
                <div className="lg:col-span-2 xl:col-span-1 lg:order-first xl:order-none min-w-0 flex">
                    <TrainPositions trains={positions.trains} status={positions.status} />
                </div>
                <div className="flex flex-col gap-3 min-h-0 xl:overflow-y-auto">
                    <IssueResolution />
                    <SpmAndUpcoming
                        spm={{ data: spm.data, status: spm.status, lastUpdated: spm.lastUpdated }}
                        sensors={sensors}
                    />
                </div>
            </section>

            {/* --- Analitik --- */}
            <section className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-[minmax(0,17fr)_minmax(0,34fr)_minmax(0,24fr)_minmax(0,22fr)] gap-3 xl:flex-1 xl:min-h-0">
                <HourlyChart hourlyToday={snap.hourlyToday} hourlyForecast={forecast.hourly} status={today.status} lastUpdated={today.lastUpdated} />
                <TrendForecastChart
                    history={trend.days} today={forecast.endOfDay} nextDays={forecast.nextDays} accuracy={forecast.accuracy}
                    status={trend.status} lastUpdated={trend.lastUpdated}
                />
                <SatisfactionIndexChart data={survey.data} status={survey.status} lastUpdated={survey.lastUpdated} />
                <QuarterlyAchievement data={survey.data} status={survey.status} lastUpdated={survey.lastUpdated} />
            </section>
        </div>
    );
};

export default Dashboard;
