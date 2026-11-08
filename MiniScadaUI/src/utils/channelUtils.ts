import type { IChannel } from '../types/config';
import type { ITwinChannelBinding } from '../types/digitalTwin';
import { getChannelModbusMeta } from './deviceAdapter';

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
 * Возвращает отображаемое имя привязанного параметра цифрового двойника.
 * Приоритет: binding.label -> channelConfig.alias -> channelConfig.name -> binding.role.
 */
export function getTwinBindingDisplayName(
    binding: ITwinChannelBinding,
    channelConfig?: IChannel | null,
): string {
    return (
        binding.label?.trim() || channelConfig?.alias?.trim() || channelConfig?.name || binding.role
    );
}
