import { useChannelTelemetry, useIsConnected } from '../store/useTelemetryStore';
import type { IChannel, IChannelTelemetry, TelemetryQuality } from '../types';
import { isAnalogChannel } from '../types';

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
 * Внутренний хук получения сырого среза телеметрии и статуса связи для канала
 * через штатные селекторы хранилища.
 */
function useChannelRuntimeSlice(resolvedId: string) {
    const isConnected = useIsConnected();
    const telemetry: IChannelTelemetry | undefined = useChannelTelemetry(resolvedId);

    const isCommFailure = !isConnected || telemetry?.quality === 'COMM_FAILURE';
    const quality: DisplayQuality = !isConnected ? 'DISCONNECTED' : telemetry?.quality || 'GOOD';

    return { isConnected, telemetry, isCommFailure, quality };
}

/**
 * Хук подготовки данных для отображения аналогового канала (AI).
 * Инкапсулирует подписку на стор, приоритет источников значения (telemetry -> simulation -> '—')
 * и форматирование единиц измерения и всплывающей подсказки.
 */
export function useAnalogChannelDisplayData({
    channel,
    channelId: explicitChannelId,
    label,
    unit: explicitUnit,
}: IChannelQueryOptions): IAnalogChannelDisplayData {
    const resolvedId = explicitChannelId || channel?.channel_id || '';
    const channelAlias = channel?.alias?.trim();
    const displayLabel = label || channelAlias || resolvedId;

    const { telemetry, isCommFailure, quality } = useChannelRuntimeSlice(resolvedId);

    const configUnit =
        channel?.unit !== undefined && channel?.unit !== null
            ? channel.unit
            : channel && isAnalogChannel(channel)
              ? channel.physical_range?.unit
              : undefined;
    const resolvedUnit = explicitUnit ?? configUnit ?? telemetry?.unit ?? '';
    const unitSuffix = resolvedUnit ? ` ${resolvedUnit}` : '';

    let valueText = '—';
    const runtimeVal =
        telemetry?.engineering_value !== undefined ? telemetry.engineering_value : telemetry?.value;

    if (!isCommFailure && runtimeVal !== null && runtimeVal !== undefined) {
        if (typeof runtimeVal === 'number') {
            valueText = `${runtimeVal.toFixed(2)}${unitSuffix}`;
        } else {
            valueText = `${runtimeVal}${unitSuffix}`;
        }
    } else if (!isCommFailure && channel?.simulation?.initial_value !== undefined) {
        const initVal = Number(channel.simulation.initial_value);
        valueText = `${
            Number.isNaN(initVal) ? channel.simulation.initial_value : initVal.toFixed(2)
        }${unitSuffix}`;
    }

    const rangeInfo =
        channel && isAnalogChannel(channel) && channel.physical_range
            ? ` (${channel.physical_range.min_val}..${channel.physical_range.max_val}${unitSuffix})`
            : '';
    const qualitySuffix = quality !== 'GOOD' ? ` [${quality}]` : '';
    const baseTitle = channel?.name || displayLabel;
    const tooltip = `${baseTitle}${rangeInfo}${qualitySuffix}`;

    return {
        channelId: resolvedId,
        displayLabel,
        valueText,
        quality,
        isCommFailure,
        tooltip,
    };
}

/**
 * Хук подготовки данных для отображения дискретного канала (DI / DO).
 * Инкапсулирует подписку на стор, вычисление булевого состояния и текста подсказок.
 */
export function useDigitalChannelDisplayData({
    channel,
    channelId: explicitChannelId,
    label,
}: IChannelQueryOptions): IDigitalChannelDisplayData {
    const resolvedId = explicitChannelId || channel?.channel_id || '';
    const channelAlias = channel?.alias?.trim();
    const displayLabel = label || channelAlias || resolvedId;

    const { telemetry, isCommFailure, quality } = useChannelRuntimeSlice(resolvedId);

    const runtimeVal =
        telemetry?.value !== undefined ? telemetry.value : telemetry?.engineering_value;

    let isOn = false;
    if (!isCommFailure && runtimeVal !== undefined && runtimeVal !== null) {
        isOn = Boolean(runtimeVal);
    } else if (!isCommFailure && channel?.simulation?.initial_value !== undefined) {
        isOn = Boolean(channel.simulation.initial_value);
    }

    const unitSuffix = channel?.unit ? ` [${channel.unit}]` : '';
    const qualitySuffix = quality !== 'GOOD' ? ` [${quality}]` : '';
    const statusLabel = isCommFailure ? 'НЕТ СВЯЗИ' : isOn ? 'ON' : 'OFF';
    const baseTitle = channel?.name || displayLabel;
    const tooltip = `${baseTitle} (${statusLabel})${unitSuffix}${qualitySuffix}`;
    const ariaLabel = `${displayLabel} ${
        isCommFailure ? 'нет связи' : isOn ? 'включен' : 'выключен'
    }`;

    return {
        channelId: resolvedId,
        displayLabel,
        isOn,
        quality,
        isCommFailure,
        statusLabel,
        tooltip,
        ariaLabel,
    };
}
