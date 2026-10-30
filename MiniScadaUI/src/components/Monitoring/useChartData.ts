import { useEffect, useRef, useState } from 'react';
import { fetchChannelHistory } from '../../services/telemetryHistoryService.ts';
import { useChannelTelemetry } from '../../store/useTelemetryStore.js';
import type { DashboardMode, IChartConfig, ITelemetryPoint } from '../../types/monitoring.ts';

const MAX_REALTIME_POINTS = 100;

export interface IUseChartDataResult {
    readonly points: readonly ITelemetryPoint[];
    readonly isLoading: boolean;
    readonly error: string | null;
    readonly latestPoint: ITelemetryPoint | null;
}

/**
 * Кастомный хук для управления потоком данных графика:
 * - В режиме 'realtime' аккумулирует поступающую SSE-телеметрию в кольцевой буфер до 100 точек.
 * - В режиме 'history' выполняет REST-запрос истории в БД за выбранный интервал.
 */
export function useChartData(
    chart: IChartConfig,
    mode: DashboardMode,
    historyWindowMinutes: number,
): IUseChartDataResult {
    const [historyPoints, setHistoryPoints] = useState<readonly ITelemetryPoint[]>([]);
    const [realtimeBuffer, setRealtimeBuffer] = useState<readonly ITelemetryPoint[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Подписка на атомарный селектор телеметрии канала из Zustand store
    const liveTelemetry = useChannelTelemetry(chart.channel_id);
    const lastTimestampRef = useRef<string | null>(null);

    // Накопление точек в режиме Realtime
    useEffect(() => {
        if (mode !== 'realtime' || !liveTelemetry) {
            return;
        }

        const ts = liveTelemetry.timestamp || new Date().toISOString();
        if (ts === lastTimestampRef.current) {
            return;
        }
        lastTimestampRef.current = ts;

        // Нормализация значения: eng_value для AI, 0/1 для DI
        let numVal = 0;
        if (chart.channel_type === 'DI') {
            const raw = liveTelemetry.value ?? liveTelemetry.raw_value;
            numVal = raw === true || raw === 1 || raw === '1' ? 1 : 0;
        } else {
            const rawEng =
                liveTelemetry.engineering_value ?? liveTelemetry.value ?? liveTelemetry.raw_value;
            const parsed = typeof rawEng === 'number' ? rawEng : Number(rawEng ?? 0);
            numVal = Number.isNaN(parsed) ? 0 : parsed;
        }

        const newPoint: ITelemetryPoint = {
            timestamp: ts,
            value: numVal,
            quality: liveTelemetry.quality ?? 'GOOD',
        };

        setRealtimeBuffer((prev) => {
            const next = [...prev, newPoint];
            if (next.length > MAX_REALTIME_POINTS) {
                return next.slice(next.length - MAX_REALTIME_POINTS);
            }
            return next;
        });
    }, [liveTelemetry, mode, chart.channel_id, chart.channel_type]);

    // Загрузка истории в режиме History
    useEffect(() => {
        if (mode !== 'history') {
            return;
        }

        let isCancelled = false;
        setIsLoading(true);
        setError(null);

        fetchChannelHistory(chart.device_id, chart.channel_id, historyWindowMinutes)
            .then((points) => {
                if (!isCancelled) {
                    setHistoryPoints(points);
                    setIsLoading(false);
                }
            })
            .catch((err: unknown) => {
                if (!isCancelled) {
                    const message = err instanceof Error ? err.message : 'Ошибка загрузки истории';
                    setError(message);
                    setIsLoading(false);
                }
            });

        return () => {
            isCancelled = true;
        };
    }, [mode, chart.device_id, chart.channel_id, historyWindowMinutes]);

    const activePoints = mode === 'realtime' ? realtimeBuffer : historyPoints;
    const latestPoint = activePoints.length > 0 ? activePoints[activePoints.length - 1] : null;

    return {
        points: activePoints,
        isLoading: mode === 'history' && isLoading,
        error,
        latestPoint,
    };
}
