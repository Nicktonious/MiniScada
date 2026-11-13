import type { IChannel } from '../../../types/config';
import type { IDTDLTelemetry } from '../../../types/digitalTwin';
import { getChannelModbusMeta } from '../../devices/utils/deviceAdapter';

/**
 * Возвращает нормализованный Modbus-адрес регистра канала.
 */
export function getChannelAddress(channel: IChannel): number {
    return getChannelModbusMeta(channel).address;
}

/**
 * Возвращает человекочитаемое наименование канала с приоритетом: alias -> name -> channel_id -> fallbackId.
 */
export function getChannelDisplayName(channel?: IChannel | null, fallbackId?: string): string {
    if (!channel) {
        return fallbackId || '';
    }
    return channel.alias?.trim() || channel.name || channel.channel_id || fallbackId || '';
}

/**
 * Возвращает отображаемое имя потока телеметрии цифрового двойника.
 * Приоритет: telemetry.label -> channelConfig.alias -> channelConfig.name -> telemetry.name.
 */
export function getTwinBindingDisplayName(
    telemetry: IDTDLTelemetry,
    channelConfig?: IChannel | null,
): string {
    return (
        telemetry.label?.trim() ||
        channelConfig?.alias?.trim() ||
        channelConfig?.name ||
        telemetry.name
    );
}
