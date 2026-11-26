/**
 * Prakiraan sederhana dan transparan, tanpa model eksternal:
 * - Harian: rata-rata hari yang sama 1 & 2 minggu sebelumnya (seasonal naive mingguan).
 *   Rentang = nilai minimum-maksimum dari referensi tersebut.
 * - Akhir hari: total kemarin × (hari ini s.d. sekarang ÷ kemarin s.d. jam yang sama).
 * - Per jam: profil per jam kemarin, diskalakan ke prakiraan akhir hari.
 */
import { DAY_MS, isSameLocalDay } from './date';

export interface DayValue { date: Date; value: number; }
export interface Estimate { value: number; low: number; high: number; }

const findDay = (history: DayValue[], date: Date) => history.find(h => isSameLocalDay(h.date, date));

export function seasonalEstimate(history: DayValue[], target: Date): Estimate | null {
    const refs = [7, 14]
        .map(k => findDay(history, new Date(target.getTime() - k * DAY_MS)))
        .filter((d): d is DayValue => !!d && d.value > 0)
        .map(d => d.value);
    if (refs.length === 0) return null;
    const value = refs.reduce((a, b) => a + b, 0) / refs.length;
    return { value, low: Math.min(...refs), high: Math.max(...refs) };
}

export function forecastDays(history: DayValue[], from: Date, count: number): (Estimate & { date: Date })[] {
    return Array.from({ length: count }, (_, i) => {
        const date = new Date(from);
        date.setHours(0, 0, 0, 0);
        date.setDate(date.getDate() + i);
        const est = seasonalEstimate(history, date);
        return est ? { ...est, date } : null;
    }).filter((d): d is Estimate & { date: Date } => d !== null);
}

/** Akurasi uji balik (100% − MAPE) metode "sama dengan minggu lalu" pada 7 hari terakhir. */
export function backtestAccuracy(history: DayValue[]): number | null {
    const errors = history.slice(-7).flatMap(day => {
        const ref = findDay(history, new Date(day.date.getTime() - 7 * DAY_MS));
        return ref && day.value > 0 && ref.value > 0 ? [Math.abs(day.value - ref.value) / day.value] : [];
    });
    if (errors.length === 0) return null;
    return Math.max(0, 1 - errors.reduce((a, b) => a + b, 0) / errors.length) * 100;
}

export function projectEndOfDay(params: {
    todaySoFar: number;
    yesterdayUntilNow: number;
    yesterdayTotal: number;
    seasonal: Estimate | null;
}): Estimate | null {
    const { todaySoFar, yesterdayUntilNow, yesterdayTotal, seasonal } = params;
    const candidates: number[] = [];
    if (yesterdayUntilNow > 0 && yesterdayTotal > 0) candidates.push(yesterdayTotal * (todaySoFar / yesterdayUntilNow));
    if (seasonal) candidates.push(seasonal.value);
    if (candidates.length === 0) return null;
    // Tidak mungkin lebih kecil dari yang sudah tercatat.
    const bounded = candidates.map(v => Math.max(v, todaySoFar));
    return { value: bounded[0], low: Math.min(...bounded), high: Math.max(...bounded) };
}

export function projectHourly(hourlyYesterday: number[], yesterdayTotal: number, projectedTotal: number | null): number[] {
    if (!projectedTotal || yesterdayTotal <= 0) return hourlyYesterday.map(() => 0);
    const scale = projectedTotal / yesterdayTotal;
    return hourlyYesterday.map(v => Math.round(v * scale));
}
