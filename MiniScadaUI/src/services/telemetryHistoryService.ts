import type { IBackendHistoryResponseDTO, ITelemetryPoint } from '../types/monitoring.ts';

function getHistoryBaseUrl(): string {
    const envUrl =
        typeof import.meta !== 'undefined' &&
        (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_HISTORY_URL;
    if (envUrl) {
        return envUrl.replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
        return `${window.location.origin}/api/telemetry/history`;
    }
    return 'http://localhost:5001/api/telemetry/history';
}

/**
 * Запрашивает ретроспективный срез истории телеметрии канала с бэкенда
 * и нормализует его в плоский список точек ITelemetryPoint.
 *
 * @param deviceId Идентификатор устройства Modbus
 * @param channelId Идентификатор опрашиваемого канала
 * @param windowMinutes Глубина среза в минутах (например: 15, 30, 60, 180)
 * @param limit Максимальное число точек выборки (по умолчанию 2000)
 */
export async function fetchChannelHistory(
    deviceId: string,
    channelId: string,
    windowMinutes: number,
    limit: number = 2000,
): Promise<readonly ITelemetryPoint[]> {
    if (!deviceId || !channelId) {
        return [];
    }

    const toTime = new Date();
    const fromTime = new Date(toTime.getTime() - windowMinutes * 60 * 1000);

    const params = new URLSearchParams({
        device_id: deviceId,
        channel_id: channelId,
        from_time: fromTime.toISOString(),
        to_time: toTime.toISOString(),
        limit: String(limit),
    });

    try {
        const res = await fetch(`${getHistoryBaseUrl()}?${params.toString()}`);
        if (!res.ok) {
            console.warn(
                `[telemetryHistoryService] Ошибка запроса истории (${res.status}) для ${deviceId}:${channelId}`,
            );
            return [];
        }

        const data = (await res.json()) as Partial<IBackendHistoryResponseDTO>;
        const rawPoints = Array.isArray(data?.points) ? data.points : [];

        // Преобразование DTO бэкенда в абстрактный ITelemetryPoint
        return rawPoints.map((p) => {
            const rawVal =
                p.eng_value !== undefined && p.eng_value !== null ? p.eng_value : p.raw_value;
            const numVal = typeof rawVal === 'number' ? rawVal : Number(rawVal ?? 0);

            return {
                timestamp: p.recorded_at,
                value: Number.isNaN(numVal) ? 0 : numVal,
                quality: p.quality ?? 'GOOD',
            };
        });
    } catch (err) {
        console.warn(
            `[telemetryHistoryService] Сетевая ошибка при получении истории ${deviceId}:${channelId}:`,
            err,
        );
        return [];
    }
}
