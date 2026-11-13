import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchChannelHistory } from '../services/telemetryHistoryService.ts';
import { useChannelTelemetry } from '../../../store/useTelemetryStore.ts';
import type { DashboardMode, IChartConfig, ITelemetryPoint } from '../../../types/monitoring.ts';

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
 * - В режиме 'history' выполняет кэшированный запрос истории через TanStack Query.
 */
export function useChartData(
    chart: IChartConfig,
    mode: DashboardMode,
    historyWindowMinutes: number,
): IUseChartDataResult {
    const [realtimeBuffer, setRealtimeBuffer] = useState<readonly ITelemetryPoint[]>([]);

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

        const numVal =
            chart.channel_type === 'DI'
                ? liveTelemetry.value === true || liveTelemetry.value === 1
                    ? 1
                    : 0
                : typeof liveTelemetry.value === 'number' && !Number.isNaN(liveTelemetry.value)
                  ? liveTelemetry.value
                  : 0;

        const newPoint: ITelemetryPoint = {
            timestamp: ts,
            value: numVal,
            quality: liveTelemetry.quality ?? 'GOOD',
        };

        setRealtimeBuffer((prev) => {
            const next = [...prev, newPoint];
            return next.length > MAX_REALTIME_POINTS
                ? next.slice(next.length - MAX_REALTIME_POINTS)
                : next;
        });
    }, [liveTelemetry, mode, chart.channel_id, chart.channel_type]);

    // Декларативная загрузка истории через TanStack Query
    const {
        data: historyPoints = [],
        isLoading,
        error: queryError,
    } = useQuery({
        queryKey: ['channelHistory', chart.device_id, chart.channel_id, historyWindowMinutes],
        queryFn: () => fetchChannelHistory(chart.device_id, chart.channel_id, historyWindowMinutes),
        enabled: mode === 'history',
        staleTime: 30_000,
    });

    const activePoints = mode === 'realtime' ? realtimeBuffer : historyPoints;
    const latestPoint = activePoints.length > 0 ? activePoints[activePoints.length - 1] : null;

    return {
        points: activePoints,
        isLoading: mode === 'history' && isLoading,
        error: queryError instanceof Error ? queryError.message : null,
        latestPoint,
    };
}
