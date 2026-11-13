import { useChannelTelemetry, useIsConnected } from '../../../store/useTelemetryStore';
import type { IChannel, TelemetryQuality } from '../../../types';
import { isAnalogChannel } from '../../../types';

export type DisplayQuality = TelemetryQuality | 'DISCONNECTED';

export interface IChannelQueryOptions {
    /** Статическая конфигурация канала (если доступна) */
    readonly channel?: IChannel;
    /** Явный идентификатор канала (используется на кастомных дашбордах, если нет полного объекта channel) */
    readonly channelId?: string;
    /** Переопределенное отображаемое имя (например, alias из профиля мониторинга) */
    readonly label?: string;
    /** Переопределенная единица измерения */
    readonly unit?: string;
}

export interface IAnalogChannelDisplayData {
    readonly channelId: string;
    readonly displayLabel: string;
    readonly valueText: string;
    readonly quality: DisplayQuality;
    readonly isCommFailure: boolean;
    readonly tooltip: string;
}

export interface IDigitalChannelDisplayData {
    readonly channelId: string;
    readonly displayLabel: string;
    readonly isOn: boolean;
    readonly quality: DisplayQuality;
    readonly isCommFailure: boolean;
    readonly statusLabel: 'НЕТ СВЯЗИ' | 'ON' | 'OFF';
    readonly tooltip: string;
    readonly ariaLabel: string;
}

/**
 * Разрешает идентификатор, отображаемое наименование и единицу измерения канала в едином месте.
 */
export function resolveChannelMeta(options: IChannelQueryOptions): {
    readonly channelId: string;
    readonly label: string;
    readonly unit: string;
} {
    const channelId = options.channelId ?? options.channel?.channel_id ?? '';
    const label = options.label ?? options.channel?.name ?? options.channel?.alias ?? channelId;
    const unit = options.unit ?? options.channel?.unit ?? '';
    return { channelId, label, unit };
}

/**
 * Алиас для обратной совместимости.
 */
export function resolveChannelDisplayMeta(options: IChannelQueryOptions): {
    readonly resolvedId: string;
    readonly displayLabel: string;
} {
    const meta = resolveChannelMeta(options);
    return { resolvedId: meta.channelId, displayLabel: meta.label };
}

/**
 * Базовый внутренний хук получения сырого среза телеметрии и базовых отображаемых метаданных.
 */
function useChannelBaseDisplayData(options: IChannelQueryOptions) {
    const { channelId, label, unit } = resolveChannelMeta(options);
    const isConnected = useIsConnected();
    const telemetry = useChannelTelemetry(channelId);

    const isCommFailure = !isConnected || telemetry?.quality === 'COMM_FAILURE';
    const quality: DisplayQuality = !isConnected ? 'DISCONNECTED' : (telemetry?.quality ?? 'GOOD');
    const qualitySuffix = quality !== 'GOOD' ? ` [${quality}]` : '';
    const unitSuffix = unit ? ` ${unit}` : '';

    return {
        channelId,
        label,
        unit,
        unitSuffix,
        qualitySuffix,
        telemetry,
        isCommFailure,
        quality,
    };
}

/**
 * Хук подготовки данных для отображения аналогового канала (AI).
 */
export function useAnalogChannelDisplayData(
    options: IChannelQueryOptions,
): IAnalogChannelDisplayData {
    const { channel } = options;
    const { channelId, label, unitSuffix, qualitySuffix, telemetry, isCommFailure, quality } =
        useChannelBaseDisplayData(options);

    let valueText = '—';
    const runtimeVal = telemetry?.value;

    // TODO: add zod/typebox validation
    if (!isCommFailure && typeof runtimeVal === 'number' && !Number.isNaN(runtimeVal)) {
        valueText = `${runtimeVal.toFixed(2)}${unitSuffix}`;
    }

    const rangeInfo =
        channel && isAnalogChannel(channel) && channel.physical_range
            ? ` (${channel.physical_range.min_val}..${channel.physical_range.max_val}${unitSuffix})`
            : '';
    const tooltip = `${label}${rangeInfo}${qualitySuffix}`;

    return {
        channelId,
        displayLabel: label,
        valueText,
        quality,
        isCommFailure,
        tooltip,
    };
}

/**
 * Хук подготовки данных для отображения дискретного канала (DI / DO).
 */
export function useDigitalChannelDisplayData(
    options: IChannelQueryOptions,
): IDigitalChannelDisplayData {
    const { channelId, label, unitSuffix, qualitySuffix, telemetry, isCommFailure, quality } =
        useChannelBaseDisplayData(options);

    const isOn = !isCommFailure && Boolean(telemetry?.value);
    const statusLabel = isCommFailure ? 'НЕТ СВЯЗИ' : isOn ? 'ON' : 'OFF';
    const tooltip = `${label} (${statusLabel})${unitSuffix}${qualitySuffix}`;
    const ariaLabel = `${label} ${isCommFailure ? 'нет связи' : isOn ? 'включен' : 'выключен'}`;

    return {
        channelId,
        displayLabel: label,
        isOn,
        quality,
        isCommFailure,
        statusLabel,
        tooltip,
        ariaLabel,
    };
}
