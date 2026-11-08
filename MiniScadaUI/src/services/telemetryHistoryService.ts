import { apiClient } from '../api/apiClient.ts';
import type { IBackendHistoryResponseDTO, ITelemetryPoint } from '../types/monitoring.ts';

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

    const data = await apiClient.get<IBackendHistoryResponseDTO>(
        `/telemetry/history?${params.toString()}`,
    );
    const rawPoints = Array.isArray(data?.points) ? data.points : [];

    // Преобразование DTO бэкенда в абстрактный ITelemetryPoint строго по контракту eng_value
    return rawPoints.map((p) => {
        let val: number | null = null;
        if (typeof p.eng_value === 'number') {
            val = Number.isNaN(p.eng_value) ? null : p.eng_value;
        } else if (p.eng_value !== null && p.eng_value !== undefined) {
            const parsed = Number(p.eng_value);
            val = Number.isNaN(parsed) ? null : parsed;
        }

        return {
            timestamp: p.recorded_at,
            value: val,
            quality: p.quality ?? 'GOOD',
        };
    });
}
