import type { ChannelType } from './config.ts';
import type { TelemetryQuality } from './telemetry.ts';

/**
 * Режим отображения дашборда:
 * - realtime: потоковый вывод последних точек из шины SSE
 * - history: ретроспективный срез из базы данных с зумированием
 */
export type DashboardMode = 'realtime' | 'history';

/**
 * Типы каналов, поддерживаемые для построения графиков мониторинга (Аналоговые и Дискретные).
 * Использует Extract из единого базового ChannelType для избежания дублирования DTO.
 */
export type ChartChannelType = Extract<ChannelType, 'AI' | 'DI'>;

/**
 * Конфигурация отдельного виджета графика на панели мониторинга.
 */
export interface IChartConfig {
    /** Уникальный ID виджета (UUID) */
    readonly id: string;
    /** Идентификатор Modbus устройства */
    readonly device_id: string;
    /** Идентификатор технологического сигнала/канала */
    readonly channel_id: string;
    /** Тип канала (AI - плавный график, DI - ступенчатый 0/1) */
    readonly channel_type: ChartChannelType;
    /** Пользовательское отображаемое имя виджета */
    readonly custom_title?: string;
    /** Единица измерения величины */
    readonly unit?: string;
}

/**
 * Конфигурация дашборда мониторинга, сериализуемая в состав Workspace.
 */
export interface IDashboardConfig {
    readonly mode: DashboardMode;
    readonly history_window_minutes: number; // 15, 30, 60, 180
    readonly charts: readonly IChartConfig[];
}

/**
 * Унифицированная точка временного ряда для визуализации в ECharts
 * как в реальном времени, так и в истории.
 */
export interface ITelemetryPoint {
    readonly timestamp: string; // ISO 8601
    readonly value: number | null; // eng_value для AI (или 0.0/1.0 для DI), null при отсутствии данных/ошибке связи
    readonly quality?: TelemetryQuality | string;
}

/**
 * DTO единичной записи истории телеметрии из ответа бэкенда (GET /api/telemetry/history).
 */
export interface IBackendHistoryPointDTO {
    readonly recorded_at: string;
    readonly device_id: string;
    readonly channel_id: string;
    readonly channel_type: string;
    readonly raw_value?: number | null;
    readonly eng_value?: number | null;
    readonly quality?: string;
    readonly unit?: string | null;
}

/**
 * DTO ответа API истории телеметрии (GET /api/telemetry/history).
 */
export interface IBackendHistoryResponseDTO {
    readonly count: number;
    readonly device_id?: string | null;
    readonly channel_id?: string | null;
    readonly points: readonly IBackendHistoryPointDTO[];
}

/**
 * Интерфейсы для обратной совместимости с группами мониторинга
 */
export interface IMonitoringChannelRef {
    readonly device_id: string;
    readonly channel_id: string;
    readonly alias: string;
    readonly unit?: string;
}

export interface IMonitoringGroup {
    readonly id: string;
    readonly name: string;
    readonly channels: readonly IMonitoringChannelRef[];
}

export interface IMonitoringProfile {
    readonly id: string;
    readonly name: string;
    readonly groups: readonly IMonitoringGroup[];
    readonly created_at?: string;
    readonly updated_at?: string;
}
