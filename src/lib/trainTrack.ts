export interface TrackStation { code: string; lat: number; name: string; }

// Koordinat stasiun, urut PGD -> VLD (arah selatan).
export const STATIONS_ORDER_DOWN: TrackStation[] = [
    { code: 'PGD', lat: -6.156952069555118, name: 'Pegangsaan Dua' },
    { code: 'BU', lat: -6.159079450966208, name: 'Boulevard Utara' },
    { code: 'BS', lat: -6.168944754902876, name: 'Boulevard Selatan' },
    { code: 'PLA', lat: -6.177093050483244, name: 'Pulomas' },
    { code: 'EQS', lat: -6.183657907397494, name: 'Equestrian' },
    { code: 'VLD', lat: -6.192364124448333, name: 'Velodrome' },
];

// VLD -> PGD (arah utara).
export const STATIONS_ORDER_UP: TrackStation[] = [...STATIONS_ORDER_DOWN].reverse();

/** Posisi kereta (0-100%) di track visual; tiap segmen antar stasiun mendapat lebar sama. */
export const getTrainProgress = (currentLat: number, stations: TrackStation[]): number => {
    const buffer = 0.002; // toleransi ujung track (depot/overrun)
    const startLat = stations[0].lat;
    const endLat = stations[stations.length - 1].lat;
    const isMovingSouth = startLat > endLat;

    if (isMovingSouth) {
        if (currentLat > startLat + buffer) return 0;
        if (currentLat < endLat - buffer) return 100;
    } else {
        if (currentLat < startLat - buffer) return 0;
        if (currentLat > endLat + buffer) return 100;
    }

    const segmentSize = 100 / (stations.length - 1);
    for (let i = 0; i < stations.length - 1; i++) {
        const segStart = stations[i];
        const segEnd = stations[i + 1];
        const inSegment = isMovingSouth
            ? currentLat <= segStart.lat && currentLat >= segEnd.lat
            : currentLat >= segStart.lat && currentLat <= segEnd.lat;
        if (inSegment) {
            const segProgress = Math.abs(currentLat - segStart.lat) / Math.abs(segEnd.lat - segStart.lat);
            return i * segmentSize + segProgress * segmentSize;
        }
    }
    // Di luar segmen tapi dalam buffer: tempelkan ke ujung terdekat.
    return Math.abs(currentLat - startLat) < Math.abs(currentLat - endLat) ? 0 : 100;
};
