import { apiClient } from '../../../api/apiClient.ts';
import type { IBackendHistoryResponseDTO, ITelemetryPoint } from '../../../types/monitoring.ts';

/**
 * Запрашивает ретроспективный срез истории телеметрии канала с бэкенда
 * и нормализует его в плоский список точек ITelemetryPoint в хронологическом порядке (ASC).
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

    const toIso = toTime.toISOString();
    const fromIso = fromTime.toISOString();

    const params = new URLSearchParams({
        device_id: deviceId,
        channel_id: channelId,
        from: fromIso,
        to: toIso,
        limit: String(limit),
    });

    const data = await apiClient.get<IBackendHistoryResponseDTO>(
        `/telemetry/history?${params.toString()}`,
    );
    const rawPoints = Array.isArray(data?.points) ? data.points : [];

    // Преобразование DTO бэкенда в абстрактный ITelemetryPoint строго по контракту eng_value
    const points = rawPoints.map((p) => {
        const rawTs = p.recorded_at;
        const normalizedTs =
            rawTs && !rawTs.endsWith('Z') && !rawTs.includes('+') ? `${rawTs}Z` : rawTs;

        const val =
            typeof p.eng_value === 'number' && !Number.isNaN(p.eng_value) ? p.eng_value : null;

        return {
            timestamp: normalizedTs,
            value: val,
            quality: p.quality ?? 'GOOD',
        };
    });

    // Сортируем точки строго по возрастанию временной метки (ASC) для корректного отображения в ECharts
    return points.sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
    );
}
