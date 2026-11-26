const numberFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

export const fmtNumber = (value: number) => numberFmt.format(Math.round(value));

export const fmtPercent = (value: number, digits = 1) =>
    `${new Intl.NumberFormat('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)}%`;

export const fmtSignedPercent = (value: number, digits = 1) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${fmtPercent(Math.abs(value), digits)}`;

/** 7500 -> "7,5rb" untuk sumbu grafik. */
export const fmtCompact = (value: number) => {
    if (value >= 1000) return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value / 1000)}rb`;
    return String(value);
};

export const fmtHour = (hour: number) => `${String(hour).padStart(2, '0')}.00`;

export const fmtShortDate = (date: Date) => date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
