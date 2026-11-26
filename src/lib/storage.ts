// localStorage bisa tidak tersedia (mode privat, kuota penuh); semua akses dibungkus try/catch.
export function readCache<T>(key: string): T | null {
    try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as T) : null;
    } catch {
        try { localStorage.removeItem(key); } catch { /* storage tidak tersedia */ }
        return null;
    }
}

export function writeCache(key: string, value: unknown): void {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage penuh/tidak tersedia */ }
}
