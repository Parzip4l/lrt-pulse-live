/**
 * Status sumber data sebuah kartu, ditampilkan lewat <StatusBadge />.
 * - live: data terbaru berhasil diambil
 * - stale: pengambilan terakhir gagal, menampilkan data terakhir yang berhasil
 * - offline: gagal dan belum pernah ada data
 * - static: angka statis di kode (bukan dari API)
 * - soon: fitur belum tersedia
 */
export type DataStatus = 'loading' | 'live' | 'stale' | 'offline' | 'static' | 'soon';

export const deriveStatus = (isLoading: boolean, error: string | null, lastUpdated: number | null): DataStatus => {
    if (error) return lastUpdated ? 'stale' : 'offline';
    if (lastUpdated) return 'live';
    return isLoading ? 'loading' : 'offline';
};

export const hasData = (status: DataStatus) => status === 'live' || status === 'stale' || status === 'static';
