import { useEffect, useState } from 'react';

const WS_URL = 'wss://websocket.lrtjakarta.co.id/';
const STALE_AFTER_MS = 60_000;
const STOPPED_DELTA_DEG = 0.00001; // ~1,1 m
const DIRECTION_DELTA_DEG = 0.000005;

export type ConnectionStatus = 'CONNECTING' | 'CONNECTED' | 'DISCONNECTED';

/** Posisi kereta realtime. Nama masinis sengaja tidak disimpan (data pribadi). */
export interface ActiveTrain {
    id: number;
    lat: number;
    lng: number;
    noKa: string;
    speed: number;
    lastUpdate: number;
    /** 'down' = PGD → VLD (Jalur 1), 'up' = VLD → PGD (Jalur 2) */
    direction: 'down' | 'up';
}

export const useTrainPositions = () => {
    const [trains, setTrains] = useState<Record<number, ActiveTrain>>({});
    const [status, setStatus] = useState<ConnectionStatus>('CONNECTING');

    useEffect(() => {
        let disposed = false;
        let ws: WebSocket | null = null;
        let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

        const connect = () => {
            if (disposed) return;
            ws = new WebSocket(WS_URL);
            ws.onopen = () => { if (!disposed) setStatus('CONNECTED'); };
            ws.onclose = () => {
                if (disposed) return; // jangan reconnect setelah unmount
                setStatus('DISCONNECTED');
                reconnectTimer = setTimeout(connect, 5000);
            };
            ws.onerror = () => ws?.close();
            ws.onmessage = (event) => {
                if (disposed) return;
                let data;
                try { data = JSON.parse(event.data); } catch { return; }
                if (data?.type !== 'chat' || !data.message?.lrv || !data.message?.table) return;
                const id = Number(data.message.lrv.id);
                const lat = Number(data.message.lrv.lat);
                const lng = Number(data.message.lrv.lng);
                if (!Number.isFinite(id) || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
                const rawSpeed = parseFloat(data.message.table.kecepatan ?? '0');
                const noKa = String(data.message.table.no_ka ?? '');

                setTrains(prev => {
                    const existing = prev[id];
                    let direction: ActiveTrain['direction'] = existing?.direction ?? (lat < -6.18 ? 'up' : 'down');
                    let speed = Number.isFinite(rawSpeed) ? rawSpeed : 0;
                    if (existing) {
                        const dLat = lat - existing.lat;
                        if (Math.abs(dLat) < STOPPED_DELTA_DEG && Math.abs(lng - existing.lng) < STOPPED_DELTA_DEG) speed = 0;
                        if (dLat < -DIRECTION_DELTA_DEG) direction = 'down';
                        else if (dLat > DIRECTION_DELTA_DEG) direction = 'up';
                    }
                    return { ...prev, [id]: { id, lat, lng, noKa, speed, lastUpdate: Date.now(), direction } };
                });
            };
        };

        connect();
        const cleanup = setInterval(() => {
            const now = Date.now();
            setTrains(prev => {
                const fresh = Object.fromEntries(Object.entries(prev).filter(([, t]) => now - t.lastUpdate <= STALE_AFTER_MS));
                return Object.keys(fresh).length === Object.keys(prev).length ? prev : fresh;
            });
        }, 5000);

        return () => {
            disposed = true;
            clearTimeout(reconnectTimer);
            clearInterval(cleanup);
            ws?.close();
        };
    }, []);

    return { trains: Object.values(trains), status };
};
